import type { GameDisplayState, Terrain } from '../game/types'
import { FOOTPRINT, type HeightAt, type Home, type HomeKind } from './homes'
import { numberAt } from './ink'
import { edgePoints, lanePoint, METRES, seeded, vertexPoint, type Land, type Plot } from './land'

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

const FIELD: Record<Terrain, number> = { grain: 3, wool: 2.7, ore: 2, lumber: 1.7, desert: 0.4, brick: 0 }
const BACK = 21
const SUN = [-0.935, -0.356]

export type Landing = { vertexId: string; edgeId: string; forward: boolean; near: { x: number; z: number }; eye: { x: number; z: number }; yaw: number; score: number; plot?: Plot }

const kept = new Map<string, string>()

export const landing = (land: Land, heightAt: HeightAt, game: Pick<GameDisplayState, 'roadOwners' | 'buildings'>, vertexId: string): Landing => {
  const board = land.board
  const lives = game.buildings[vertexId]?.playerId
  const pivot = vertexPoint(board, vertexId)
  const choices = board.vertices[vertexId].edges.map((edgeId): Landing => {
    const start = vertexPoint(board, board.edges[edgeId].vertices[0])
    const forward = Math.hypot(start.x - pivot.x, start.z - pivot.z) < 1
    const near = lanePoint(board, edgeId, forward ? 7 / 72 : 1 - 7 / 72)
    const far = lanePoint(board, edgeId, forward ? 23 / 72 : 1 - 23 / 72)
    const yaw = Math.atan2(far.x - near.x, far.z - near.z)
    const plot = land.plots.find((item) => Math.hypot(item.x - pivot.x + Math.sin(yaw) * METRES, item.z - pivot.z + Math.cos(yaw) * METRES) < METRES * 0.5)
    const owner = game.roadOwners[edgeId]
    const field = plot ? FIELD[plot.terrain] + (plot.tile.number ? 0 : -1) : -2
    const facing = Math.cos(yaw)
    const climb = Math.max(0, Math.abs(heightAt(near.x, near.z) - heightAt(far.x, far.z)) - 2.5)
    return { vertexId, edgeId, forward, near, eye: { x: near.x + Math.sin(yaw) * (BACK - 7), z: near.z + Math.cos(yaw) * (BACK - 7) }, yaw, plot, score: field + Math.sin(yaw) * SUN[0] + Math.cos(yaw) * SUN[1] + facing * (facing > 0 ? 2 : 3) + (!owner ? 0 : owner === lives ? 3 : 1.6) - climb * 0.8 }
  }).sort((left, right) => right.score - left.score)
  const key = `${land.seed}/${vertexId}/${lives}`
  const held = choices.find((choice) => choice.edgeId === kept.get(key))
  if (held && game.roadOwners[held.edgeId]) return held
  kept.set(key, choices[0].edgeId)
  return choices[0]
}

export const before = (view: Pick<Landing, 'eye' | 'yaw'>, x: number, z: number) => {
  const dx = x - view.eye.x
  const dz = z - view.eye.z
  return { ahead: -dx * Math.sin(view.yaw) - dz * Math.cos(view.yaw), across: dx * Math.cos(view.yaw) - dz * Math.sin(view.yaw) }
}

export const inView = (view: Pick<Landing, 'eye' | 'yaw'>, x: number, z: number, open = 0.3, far = 90, pad = 0) => {
  const { ahead, across } = before(view, x, z)
  return ahead > 3 && ahead < far && Math.abs(across) < ahead * open + pad
}

export const settle = (land: Land, heightAt: HeightAt, game: Pick<GameDisplayState, 'buildings' | 'players' | 'roadOwners'>): Home[] => {
  const homes: Home[] = []
  const numbers = land.plots.filter((plot) => plot.tile.number).map((plot) => numberAt(land, game.buildings, plot))
  const crowds = (x: number, z: number) => numbers.some((spot) => Math.abs(x - spot.x) < spot.wide / 2 + 3 && z - spot.z > -spot.high / 2 - 3 && z - spot.z < spot.high / 2 + 22)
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
    const view = landing(land, heightAt, game, vertexId)
    const slant = Math.cos(view.yaw) * SUN[0] - Math.sin(view.yaw) * SUN[1]
    const dusk: 1 | -1 = slant < -0.35 ? -1 : 1
    const shades = (x: number, z: number) => {
      const { ahead, across } = before(view, x, z)
      return Math.abs(slant) > 0.35 && ahead > -4 && ahead < 34 && across * dusk > 0 && across * dusk < 15.5
    }
    const put = (kind: HomeKind, nearX: number, nearZ: number, yaw: number, variant?: number) => {
      const print = FOOTPRINT[kind]
      const cramped = (back: number) => kind === 'long' && variant === undefined && [-1, -0.5, 0, 0.5, 1].some((along) => {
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
      const sill = Math.min(...[-0.5, 0, 0.5].map((along) => {
        const lx = along * print.length
        const lz = print.width / 2 + 0.8
        return heightAt(x + lx * Math.cos(yaw) + lz * Math.sin(yaw), z - lx * Math.sin(yaw) + lz * Math.cos(yaw))
      }))
      const floor = Math.min(Math.max(low + 0.25, high - 1.2), sill + 0.4)
      if (low < 11 || high - low > 3.4 || high - floor > 2.2) return false
      if (shades(x, z)) return false
      if (spots.some((spot) => inView(view, spot.x, spot.z)) || inView(view, x, z)) return false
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
      homes.push({ kind, vertexId, playerId: building.playerId, color, x, z, y: floor, yaw, scale: 0.96 + random() * 0.12, seed: random(), pivot, variant })
      return true
    }
    const angles = lanes.map((lane) => lane.angle).sort((left, right) => left - right)
    const gaps = angles.map((angle, index) => {
      const next = index + 1 < angles.length ? angles[index + 1] : angles[0] + Math.PI * 2
      return angle + (next - angle) / 2
    })
    const limit = city ? 18 : 11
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
    const ux = -Math.sin(view.yaw)
    const uz = -Math.cos(view.yaw)
    const spot = (ahead: number, across: number) => ({ x: view.eye.x + ux * ahead - uz * across, z: view.eye.z + uz * ahead + ux * across })
    const flank = (kind: HomeKind, side: 1 | -1, variant: number, wall: number, ahead: number[]) => {
      const out = wall + FOOTPRINT[kind].width / 2
      for (const extra of [0, 0.8, 1.6, 2.6]) for (const step of ahead) {
        const at = spot(step, side * (out + extra))
        if (put(kind, at.x, at.z, facing(uz * side, -ux * side), variant)) { count += 1; return true }
      }
      return false
    }
    const show = (kind: HomeKind, side: 1 | -1, variant: number, ahead: number[], open: number[], turn: number) => {
      for (const wide of open) for (const step of ahead) {
        const at = spot(step, side * (step * wide + FOOTPRINT[kind].width / 2 + 1))
        if (put(kind, at.x, at.z, turn, variant)) { count += 1; return true }
      }
      return false
    }
    const gabled = (side: 1 | -1, wall: number, ahead: number[]) => {
      const dx = -ux * 0.6 + uz * side * 0.8
      const dz = -uz * 0.6 - ux * side * 0.8
      for (const extra of [0, 1, 2]) for (const step of ahead) {
        const at = spot(step, side * (wall + extra + FOOTPRINT.small.length / 2))
        if (put('small', at.x, at.z, Math.atan2(-dz, dx), 2)) { count += 1; return true }
      }
      return false
    }
    if (!flank('small', -dusk as 1 | -1, 1, 4.1, [7.4, 8.4, 6.6, 9.6])) flank('small', -dusk as 1 | -1, 0, 4.1, [11, 13])
    if (!gabled(dusk, 12.5, [18.4, 19.6, 21, 17])) gabled(-dusk as 1 | -1, 4.4, [18.4, 19.6, 17.4])
    flank('small', -dusk as 1 | -1, 1, 4.8, [17.2, 18.2, 16.4])
    show('small', 1, 1, [33, 36, 30, 40], [0.36, 0.44], facing(uz - ux * 0.6, -ux - uz * 0.6))
    show('long', -1, 0, [34, 38, 42, 30], [0.36, 0.44], facing(-uz - ux * 0.6, ux - uz * 0.6))
    const steeple = city && [26, 32, 20, 38, 44].some((ahead) => [30, 35, 26, 40].some((out) => [-dusk, dusk].some((side) => {
      const at = spot(ahead, side * out)
      return put('church', at.x, at.z, facing(uz * side, -ux * side))
    })))
    const packed = (kinds: HomeKind[], ahead: number[], outs: number[]) => {
      for (const step of ahead) for (const side of [hand, -hand]) for (const out of outs) {
        const at = spot(step + (random() - 0.5) * 3, side * (out + (random() - 0.5) * 2))
        const turn = random() < 0.5 ? facing(uz * side, -ux * side) : facing(-ux, -uz)
        if (put(kinds[Math.floor(random() * kinds.length)], at.x, at.z, turn + (random() - 0.5) * 0.3, Math.floor(random() * 2))) { count += 1; break }
      }
    }
    packed(['small', 'long', 'small'], city ? [10, 22, 35, 47] : [12, 27, 42], [15, 18, 22, 26])
    if (city) {
      const behind = (kind: HomeKind, sides: number[], outs: number[]) => {
        for (const out of outs) for (const back of [15, 19, 23, 11, 27]) for (const side of sides) {
          const at = spot(-back, side * out)
          if (put(kind, at.x, at.z, facing(uz * side, -ux * side))) return
        }
      }
      behind('hall', [hand, -hand], [10.5, 13])
      if (!steeple) behind('church', [-hand, hand], [8, 10, 13])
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
