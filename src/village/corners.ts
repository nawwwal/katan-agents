import type { GameDisplayState } from '../game/types'
import { FOOTPRINT, type HeightAt, type Home, type HomeKind } from './homes'
import { numberAt } from './ink'
import { edgePoints, lanePoint, seeded, vertexPoint, type Land } from './land'

export const LAYOUTS = ['green', 'crossroads', 'row'] as const
export type Layout = (typeof LAYOUTS)[number]

export const layoutAt = (land: Land, vertexId: string): Layout => LAYOUTS[Math.floor(seeded(`${land.seed}/corner/${vertexId}`)() * LAYOUTS.length)]

const facing = (dx: number, dz: number) => Math.atan2(dx, dz)

const reachOf = (home: Pick<Home, 'x' | 'z' | 'yaw' | 'kind'>, x: number, z: number) => {
  const dx = x - home.x
  const dz = z - home.z
  const c = Math.cos(home.yaw)
  const s = Math.sin(home.yaw)
  const lx = Math.abs(dx * c - dz * s) - FOOTPRINT[home.kind].length / 2
  const lz = Math.abs(dx * s + dz * c) - FOOTPRINT[home.kind].width / 2
  return Math.hypot(Math.max(lx, 0), Math.max(lz, 0)) + Math.min(Math.max(lx, lz), 0)
}

export const clearance = (homes: Home[], x: number, z: number) => {
  let least = 1e9
  for (const home of homes) {
    if (Math.abs(home.x - x) > 40 || Math.abs(home.z - z) > 40) continue
    least = Math.min(least, reachOf(home, x, z))
  }
  return least
}

export const settle = (land: Land, heightAt: HeightAt, game: Pick<GameDisplayState, 'buildings' | 'players'>): Home[] => {
  const homes: Home[] = []
  const numbers = land.plots.filter((plot) => plot.tile.number).map((plot) => numberAt(land, game.buildings, plot))
  const crowds = (x: number, z: number) => numbers.some((spot) => Math.abs(x - spot.x) < spot.wide / 2 + 3 && z - spot.z > -spot.high / 2 - 3 && z - spot.z < spot.high / 2 + 16)
  for (const [vertexId, building] of Object.entries(game.buildings)) {
    const color = game.players.find((player) => player.id === building.playerId)?.color ?? 'ivory'
    const pivot = vertexPoint(land.board, vertexId)
    const random = seeded(`${land.seed}/homes/${vertexId}`)
    const layout = layoutAt(land, vertexId)
    const city = building.type === 'city'
    const lanes = land.board.vertices[vertexId].edges.map((edgeId) => {
      const { a, x, z, length } = edgePoints(land.board, edgeId)
      const forward = Math.hypot(a.x - pivot.x, a.z - pivot.z) < 1
      return { edgeId, forward, angle: Math.atan2(((z - pivot.z) * 2) / length, ((x - pivot.x) * 2) / length) }
    })
    const onLane = (x: number, z: number, pad: number) => lanes.some((lane) => {
      for (let along = 0; along <= 40; along += 2) {
        const point = lanePoint(land.board, lane.edgeId, lane.forward ? along / 72 : 1 - along / 72)
        if (Math.hypot(point.x - x, point.z - z) < pad) return true
      }
      return false
    })
    const put = (kind: HomeKind, nearX: number, nearZ: number, yaw: number) => {
      const print = FOOTPRINT[kind]
      const cramped = (back: number) => kind === 'long' && [-1, -0.5, 0, 0.5, 1].some((along) => {
        const lx = (along * print.length) / 2
        const lz = print.width / 2 + 2.2 - back
        return onLane(nearX + lx * Math.cos(yaw) + lz * Math.sin(yaw), nearZ - lx * Math.sin(yaw) + lz * Math.cos(yaw), 3.0)
      })
      const back = [0, 0.7, 1.4, 2.1, 2.8].find((step) => !cramped(step))
      if (back === undefined) return false
      const x = nearX - back * Math.sin(yaw)
      const z = nearZ - back * Math.cos(yaw)
      const spots = [-1, 0, 1].flatMap((sx) => [-1, 1].map((sz) => {
        const lx = (sx * print.length) / 2
        const lz = (sz * print.width) / 2
        return { x: x + lx * Math.cos(yaw) + lz * Math.sin(yaw), z: z - lx * Math.sin(yaw) + lz * Math.cos(yaw) }
      }))
      const levels = spots.map((spot) => heightAt(spot.x, spot.z))
      const low = Math.min(...levels)
      const high = Math.max(...levels)
      if (low < 11 || high - low > 3.4) return false
      if (spots.some((spot) => crowds(pivot.x + (spot.x - pivot.x) * 1.36, pivot.z + (spot.z - pivot.z) * 1.36))) return false
      if (spots.some((spot) => onLane(spot.x, spot.z, 3.1) || clearance(homes, spot.x, spot.z) < 2.2)) return false
      if (homes.some((home) => Math.hypot(home.x - x, home.z - z) < (FOOTPRINT[home.kind].length + print.length) * 0.40)) return false
      const inside = homes.some((home) => {
        const other = FOOTPRINT[home.kind]
        return [-1, 0, 1].some((sx) => [-1, 1].some((sz) => {
          const ox = home.x + (sx * other.length * Math.cos(home.yaw) + sz * other.width * Math.sin(home.yaw)) / 2 - x
          const oz = home.z + (sz * other.width * Math.cos(home.yaw) - sx * other.length * Math.sin(home.yaw)) / 2 - z
          return Math.abs(ox * Math.cos(yaw) - oz * Math.sin(yaw)) < print.length / 2 + 1.4 && Math.abs(ox * Math.sin(yaw) + oz * Math.cos(yaw)) < print.width / 2 + 1.4
        }))
      })
      if (inside) return false
      homes.push({ kind, vertexId, playerId: building.playerId, color, x, z, y: Math.max(low + 0.25, high - 1.2), yaw, scale: 0.96 + random() * 0.12, seed: random(), pivot })
      return true
    }
    const angles = lanes.map((lane) => lane.angle).sort((left, right) => left - right)
    const gaps = angles.map((angle, index) => {
      const next = index + 1 < angles.length ? angles[index + 1] : angles[0] + Math.PI * 2
      return angle + (next - angle) / 2
    })
    const limit = city ? 9 : 6
    let count = 0
    const ring = (radius: number, kinds: HomeKind[], swing = 0) => {
      for (const gap of gaps) {
        if (count >= limit) return
        const angle = gap + (swing || (random() < 0.5 ? -1 : 1) * 0.56)
        if (put(kinds[Math.floor(random() * kinds.length)], pivot.x + Math.cos(angle) * radius, pivot.z + Math.sin(angle) * radius, facing(-Math.cos(angle), -Math.sin(angle)) + (random() - 0.5) * 0.16)) count += 1
      }
    }
    const beside = (along: number, setback: number, kinds: HomeKind[], hand: 1 | -1) => {
      for (const lane of lanes) {
        if (count >= limit) return
        for (const side of [hand, -hand]) {
          const t = (along + (random() - 0.5) * 2) / 72
          const spot = lanePoint(land.board, lane.edgeId, lane.forward ? t : 1 - t)
          const nx = -Math.sin(lane.angle) * side
          const nz = Math.cos(lane.angle) * side
          const kind = kinds[Math.floor(random() * kinds.length)]
          const gable = random() < 0.45
          const back = setback + random() * 1.1 + (gable ? FOOTPRINT[kind].length : FOOTPRINT[kind].width) / 2
          if (!put(kind, spot.x + nx * back, spot.z + nz * back, facing(-nx, -nz) + (gable ? Math.PI / 2 : 0) + (random() - 0.5) * 0.14)) continue
          count += 1
          break
        }
      }
    }
    const line = (along: number, setback: number, kinds: HomeKind[], only?: number) => {
      const order = lanes.flatMap((lane, slot) => (only === undefined || slot === only ? [-1, 1].map((side) => ({ lane, side })) : [])).sort(() => random() - 0.5)
      for (const { lane, side } of order) {
        if (count >= limit) return
        const t = (along + (random() - 0.5) * 3) / 72
        const spot = lanePoint(land.board, lane.edgeId, lane.forward ? t : 1 - t)
        const nx = -Math.sin(lane.angle) * side
        const nz = Math.cos(lane.angle) * side
        const kind = kinds[Math.floor(random() * kinds.length)]
        const gable = random() < 0.38
        const back = setback - 1.5 + (gable ? FOOTPRINT[kind].length : FOOTPRINT[kind].width) / 2 + random() * 2.2
        if (put(kind, spot.x + nx * back, spot.z + nz * back, facing(-nx, -nz) + (gable ? (lane.forward ? side : -side) * -Math.PI / 2 : 0) + (random() - 0.5) * 0.2)) count += 1
      }
    }
    const hand = random() < 0.5 ? -1 : 1
    if (city) {
      const downhill = [...gaps].sort((left, right) => Math.sin(left) - Math.sin(right))
      const stand = (kind: HomeKind, gapsOf: number[], swings: number[], radii: number[]) => {
        for (const swing of swings) for (const radius of radii) for (const gap of gapsOf) {
          const angle = gap + swing
          if (put(kind, pivot.x + Math.cos(angle) * radius, pivot.z + Math.sin(angle) * radius, facing(-Math.cos(angle), -Math.sin(angle)))) return
        }
      }
      stand('hall', downhill, [0.42 * hand, -0.42 * hand, 0], [16.5, 19])
      stand('church', [...downhill].reverse(), [0.56 * hand, -0.56 * hand, 0.4 * hand, -0.4 * hand], [21, 18, 15])
      beside(15, 3.5, ['long', 'small'], hand)
      ring(17, ['long'], 0.52 * hand)
      line(17, 5, ['long', 'small'])
      line(30, 5.2, ['small', 'long', 'barn'])
      line(43, 5, ['small', 'barn'])
    } else if (layout === 'green') {
      beside(14, 3.8, ['long', 'small'], hand)
      ring(15, ['long', 'long', 'small'])
      line(18, 5, ['long', 'small'])
      line(31, 5, ['barn', 'small'])
    } else if (layout === 'row') {
      const best = lanes.map((lane, slot) => ({ slot, south: Math.abs(Math.cos(lane.angle)) })).sort((left, right) => right.south - left.south)[0].slot
      line(12, 4.8, ['long', 'small'], best)
      beside(11, 3.4, ['small', 'long'], hand)
      line(25, 4.8, ['long', 'small'], best)
      line(38, 4.8, ['barn', 'small'], best)
      line(14, 5, ['long', 'small'])
    } else {
      beside(11, 3.4, ['long', 'small'], hand)
      beside(20, 3.5, ['small', 'long'], hand === 1 ? -1 : 1)
      line(26, 5, ['barn', 'small', 'long'])
    }
  }
  return homes
}
