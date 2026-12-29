import type { GameDisplayState } from '../game/types'
import { FOOTPRINT, type HeightAt, type Home, type HomeKind, type Root } from './plots'
import { lanePoint, METRES, seeded, vertexPoint, type Land } from './land'

const FRONT = -0.62
const [COS, SIN] = [Math.cos(FRONT), Math.sin(FRONT)]
export const LOOKS = { x: SIN, z: COS }
const turned = (lx: number, lz: number) => ({ x: lx * COS + lz * SIN, z: lz * COS - lx * SIN })

const reachOf = (home: Pick<Home, 'x' | 'z' | 'yaw' | 'kind'>, x: number, z: number) => {
  const [dx, dz] = [x - home.x, z - home.z]
  const [c, s] = [Math.cos(home.yaw), Math.sin(home.yaw)]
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

type Part = { kind: HomeKind; variant: number; art: [number, number]; near: { x: number; z: number } }
export type Sheet = { foot: [number, number]; tall: number; metre: number; high: number }
export const HOUSE_ART: Sheet = { foot: [230, 383], tall: 383, metre: 0.0312, high: 78 }
export const TOWN_ART: Sheet = { foot: [272, 473], tall: 473, metre: 0.0593, high: 108 }

const HOUSE: Part[] = [{ kind: 'cottage', variant: 0, art: [241, 301], near: { x: 7, z: -9 } }]
const TOWN: Part[] = [
  { kind: 'church', variant: 0, art: [295, 271], near: { x: 1.4, z: -13 } },
  { kind: 'lodge', variant: 0, art: [219, 411], near: { x: -3.1, z: 7 } },
  { kind: 'lodge', variant: 1, art: [443, 373], near: { x: 11, z: -1.2 } },
  { kind: 'lodge', variant: 2, art: [74, 306], near: { x: -11.7, z: -6 } },
]

export type Stand = (vertexId: string, sheet: Sheet, art: [number, number], home: { x: number; y: number; z: number }) => Root

export const settle = (land: Land, heightAt: HeightAt, game: Pick<GameDisplayState, 'buildings' | 'players'>, stand: Stand): Home[] => {
  const homes: Home[] = []
  for (const [vertexId, building] of Object.entries(game.buildings)) {
    const color = game.players.find((player) => player.id === building.playerId)?.color ?? 'ivory'
    const pivot = vertexPoint(land.board, vertexId)
    const random = seeded(`${land.seed}/homes/${vertexId}`)
    const city = building.type === 'city'
    const paths = land.board.vertices[vertexId].edges.flatMap((id) => {
      const forward = land.board.edges[id].vertices[0] === vertexId
      return Array.from({ length: 28 }, (_, i) => lanePoint(land.board, id, forward ? i / 56 : 1 - i / 56))
    })
    for (const { kind, variant, art, near } of city ? TOWN : HOUSE) {
      const { length, width } = FOOTPRINT[kind]
      const spots = [-1, -0.5, 0, 0.5, 1].flatMap((sx) => [-1, 0, 1].map((sz) => turned((sx * length) / 2, (sz * width) / 2)))
      let best = { cost: Infinity, x: pivot.x + near.x, z: pivot.z + near.z, y: 0 }
      for (let dx = -26; dx <= 26; dx += 1) for (let dz = -26; dz <= 26; dz += 1) {
        const [x, z] = [pivot.x + dx, pivot.z + dz]
        const away = Math.hypot(dx - near.x, dz - near.z)
        if (away > 26) continue
        const levels = spots.map((spot) => heightAt(x + spot.x, z + spot.z))
        const [low, high] = [Math.min(...levels), Math.max(...levels)]
        const y = heightAt(x, z)
        let cost = away + Math.max(0, high - low - 1.5) * 2.4 + Math.max(0, 14 - low) * 40 + Math.abs(y - heightAt(pivot.x, pivot.z)) * 0.6 + Math.max(0, heightAt(pivot.x, pivot.z) - y - 1.2) * 7
        if (cost >= best.cost) continue
        for (const path of paths) { const gap = reachOf({ x, z, yaw: FRONT, kind }, path.x, path.z); if (gap < 3.9) cost += (3.9 - gap) * 14 }
        for (const spot of spots) { const gap = clearance(homes, x + spot.x, z + spot.z); if (gap < 2.6) cost += (2.6 - gap) * 30 }
        if (cost < best.cost) best = { cost, x, z, y: (low + high) / 2 }
      }
      const at = { x: best.x, y: Math.max(best.y, 12), z: best.z }
      homes.push({ kind, variant, vertexId, playerId: building.playerId, color, ...at, yaw: FRONT, scale: 1, seed: random(), root: stand(vertexId, city ? TOWN_ART : HOUSE_ART, art, at) })
    }
  }
  return homes
}

export const landing = (land: Land, heightAt: HeightAt, game: Pick<GameDisplayState, 'roadOwners' | 'buildings'>, homes: Home[], shut: (x: number, z: number) => boolean, vertexId: string) => {
  const { board } = land
  const pivot = vertexPoint(board, vertexId)
  const mine = homes.filter((home) => home.vertexId === vertexId)
  const lives = game.buildings[vertexId]?.playerId
  const middle = mine.length ? { x: mine.reduce((sum, home) => sum + home.x, 0) / mine.length, z: mine.reduce((sum, home) => sum + home.z, 0) / mine.length } : pivot
  const wanted = mine.length > 1 ? 27 : mine.length ? 19 : 14
  const choices = board.vertices[vertexId].edges.flatMap((edgeId) => (mine.length ? [9, 11, 13, 15, 17, 19, 21, 23, 25] : [14]).map((back) => {
    const forward = board.edges[edgeId].vertices[0] === vertexId
    const eye = lanePoint(board, edgeId, forward ? back / METRES : 1 - back / METRES)
    const lean = mine.length ? 0.72 : 0
    const aim = { x: pivot.x + (middle.x - pivot.x) * lean, z: pivot.z + (middle.z - pivot.z) * lean }
    const [dx, dz] = [aim.x - eye.x, aim.z - eye.z]
    const [hx, hz] = [eye.x - middle.x, eye.z - middle.z]
    const far = Math.hypot(hx, hz) || 1
    const facing = mine.length ? (hx * LOOKS.x + hz * LOOKS.z) / far : -dz / (Math.hypot(dx, dz) || 1)
    const owner = game.roadOwners[edgeId]
    const climb = Math.abs(heightAt(eye.x, eye.z) - heightAt(middle.x, middle.z))
    const yaw = Math.atan2(-dx, -dz)
    let blocked = 0
    for (const turn of [-0.3, -0.15, 0, 0.15, 0.3]) for (let ahead = 1; ahead < Math.min(12, far - 7); ahead += 0.5) if (shut(eye.x - Math.sin(yaw + turn) * ahead, eye.z - Math.cos(yaw + turn) * ahead)) { blocked += (1 - ahead / 12) / 5; break }
    return { x: eye.x, z: eye.z, yaw, score: facing * 2.4 + (!owner ? 0 : owner === lives ? 1.2 : 0.4) - Math.max(0, climb - 2) * 0.6 - blocked * 5 - (mine.length ? Math.abs(far - wanted) * 0.16 : 0) - (shut(eye.x, eye.z) ? 9 : 0) }
  }))
  return choices.reduce((best, next) => next.score > best.score ? next : best)
}
