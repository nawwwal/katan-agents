import type { Board, HexTile, Terrain } from '../game/types'
import { BLOCKS } from './blocks'
import type { Place } from './blocks/kit'
import { fbm2, ridged, seeded, smooth } from './noise'

export { fbm2, noise2, seeded, smooth } from './noise'

export const METRES = 72
export const SEA = 0
export const PLATEAU = 38
export const RIM = 7
const APOTHEM = Math.sqrt(3) / 2

export type Plot = {
  tile: HexTile
  x: number
  z: number
  terrain: Terrain
  variant: number
  sx: number
  sz: number
}

export type Cove = { edgeId: string; x: number; z: number; ox: number; oz: number; resource?: string; ratio: number; quay: boolean; hand: 1 | -1 }

export const BAY = { along: 42, reach: 25, wall: 26, thick: 3.6, top: 4.2, from: -0.75, to: 2.3 }

export const TERRAINS: Terrain[] = ['wool', 'grain', 'lumber', 'brick', 'ore', 'desert']

export type Land = ReturnType<typeof createLand>

export const createLand = (board: Board) => {
  const seed = `${board.generation?.seed ?? 'first'}`
  const roll = seeded(`${seed}/variants`)
  const turns = new Map(TERRAINS.map((terrain) => [terrain, Math.floor(roll() * BLOCKS[terrain].variants.length)]))
  const plots: Plot[] = board.hexes.map((tile) => {
    const random = seeded(`${seed}/field/${tile.id}`)
    const turn = turns.get(tile.terrain)!
    turns.set(tile.terrain, turn + 1)
    return { tile, x: tile.x * METRES, z: tile.z * METRES, terrain: tile.terrain, variant: turn % BLOCKS[tile.terrain].variants.length, sx: random() * 90 + 10, sz: random() * 90 + 10 }
  })
  const byId = new Map(plots.map((plot) => [plot.tile.id, plot]))
  const inradius = APOTHEM * METRES

  const coves: Cove[] = board.harbors.map((harbor) => {
    const edge = board.edges[harbor.edgeId]
    const [a, b] = edge.vertices.map((id) => board.vertices[id])
    const hex = byId.get(edge.hexes[0])!
    const x = ((a.x + b.x) / 2) * METRES
    const z = ((a.z + b.z) / 2) * METRES
    const length = Math.hypot(x - hex.x, z - hex.z) || 1
    return { edgeId: harbor.edgeId, x, z, ox: (x - hex.x) / length, oz: (z - hex.z) / length, resource: harbor.resource, ratio: harbor.ratio, quay: false, hand: 1 as 1 | -1 }
  })
  const front = [...coves].sort((left, right) => right.z + right.x * 0.25 - left.z - left.x * 0.25)[0]
  if (front) Object.assign(front, { quay: true, hand: front.ox >= 0 ? -1 : 1 })

  const inside = (plot: Plot, x: number, z: number) => {
    const dx = Math.abs(x - plot.x)
    const dz = Math.abs(z - plot.z)
    return inradius - Math.max(dx, dx * 0.5 + dz * APOTHEM)
  }

  const nearest = (x: number, z: number) => {
    let best = plots[0]
    let bestInside = -Infinity
    for (const plot of plots) {
      const depth = inside(plot, x, z)
      if (depth > bestInside) { bestInside = depth; best = plot }
    }
    return { plot: best, depth: bestInside }
  }

  const relief = (plot: Plot, x: number, z: number, depth: number) => {
    const place: Place = { x, z, u: (x - plot.x) / METRES, v: (z - plot.z) / METRES, depth, sx: plot.sx, sz: plot.sz }
    return BLOCKS[plot.terrain].shape(place, plot.variant) * smooth(RIM, RIM + (BLOCKS[plot.terrain].bank ?? 32), depth)
  }

  const coveAt = (x: number, z: number) => {
    let along = 0
    let strength = 0
    let across = 0
    let at: Cove | undefined
    for (const cove of coves) {
      const dx = x - cove.x
      const dz = z - cove.z
      const out = dx * cove.ox + dz * cove.oz
      const over = -dx * cove.oz + dz * cove.ox
      const side = Math.abs(over)
      if (out < -18 || out > 78 || side > 46) continue
      const s = 1 - smooth(14, 36, side)
      if (s > strength) { strength = s; along = out; across = over; at = cove }
    }
    return { strength, along, across, at }
  }

  const drift = seeded(`${seed}/shore`)() * 60
  const margin = (x: number, z: number) => 24 + (fbm2(x * 0.012 + 3 + drift, z * 0.012 + 8, 2) - 0.5) * 34 + Math.abs(fbm2(x * 0.034 + drift, z * 0.034 + 3, 2) - 0.5) * 62 - 8 + Math.abs(fbm2(x * 0.085 + drift, z * 0.085 + 8, 2) - 0.5) * 26 - 3

  const shore = seeded(`${seed}/stacks`)
  const stacks = Array.from({ length: 9 }, (_, slot) => {
    const angle = (slot / 9) * Math.PI * 2 + shore() * 0.5
    const wide = 3.6 + shore() * 4.4
    const tall = 14 + shore() * 22
    for (let far = 260; far < 460; far += 3) {
      const x = Math.cos(angle) * far
      const z = Math.sin(angle) * far
      const outside = -nearest(x, z).depth
      if (outside < 6 || outside < margin(x, z) + 13 + shore() * 4) continue
      return coveAt(x, z).strength > 0 || outside > 70 ? undefined : { x, z, wide, tall }
    }
    return undefined
  }).filter((stack) => stack !== undefined)

  const height = (x: number, z: number) => {
    const { plot, depth } = nearest(x, z)
    const middle = 1 - Math.min(1, Math.hypot(x, z) / (METRES * 4.6))
    const ground = PLATEAU + middle * 7 + (fbm2(x * 0.008 + 60, z * 0.008 + 60, 3) - 0.5) * 7
    const outside = -depth
    let y = ground + (depth > 0 ? relief(plot, x, z, depth) : 0)
    const cove = coveAt(x, z)
    if (cove.strength > 0) {
      const down = smooth(-16, 11, cove.along)
      const off = Math.hypot(cove.along - BAY.along, cove.across)
      const valley = ground * (1 - down) + Math.min(3, Math.max(-7, (off - BAY.reach) * 0.19)) * down
      y = y * (1 - cove.strength) + Math.min(y, valley) * cove.strength
    }
    if (outside > -4) {
      const edge = margin(x, z)
      const fall = Math.min(1, Math.max(0, (outside - edge) / (8 + cove.strength * 20)))
      const ledge = fall * 3 + (fbm2(x * 0.05, z * 0.05, 2) - 0.5) * 0.9
      const drop = smooth(0, 1, fall + (smooth(0.35, 0.75, ledge - Math.floor(ledge)) - (ledge - Math.floor(ledge))) * 0.15 * (1 - cove.strength) * smooth(0, 0.2, fall) * smooth(1, 0.8, fall))
      const floor = -7 - Math.min(22, Math.max(0, outside - edge) * 0.14)
      const shelf = floor + 6 * (1 - smooth(edge + 6, edge + 26, outside))
      const boulder = Math.max(0, ridged(x * 0.09 + drift, z * 0.09, 2) - 0.52) * 34 * (1 - cove.strength) * smooth(edge + 24, edge + 9, outside)
      y = y * (1 - drop) + (shelf + boulder * smooth(0.6, 1, drop)) * drop
      for (const stack of stacks) {
        const away = Math.hypot(x - stack.x, z - stack.z)
        if (away > stack.wide + 9) continue
        const rough = (fbm2(x * 0.16, z * 0.16, 2) - 0.5) * 3
        y = Math.max(y, -8 + (stack.tall + 8) * smooth(stack.wide + 2.6 + rough, stack.wide - 1.6 + rough, away) + 3 * smooth(stack.wide + 8, stack.wide, away))
      }
    }
    if (cove.at?.quay && cove.along > 0) {
      const off = Math.hypot(cove.along - BAY.along, cove.across)
      const turn = Math.atan2(cove.across * cove.at.hand, cove.along - BAY.along)
      if (turn > BAY.from && turn < BAY.to) y = Math.max(y, -7 + (7 + BAY.top) * smooth(BAY.thick + 1.6, BAY.thick, Math.abs(off - BAY.wall)))
    }
    return y
  }

  const normal = (x: number, z: number, step = 1.2): [number, number, number] => {
    const dx = height(x + step, z) - height(x - step, z)
    const dz = height(x, z + step) - height(x, z - step)
    const length = Math.hypot(dx, 2 * step, dz)
    return [-dx / length, (2 * step) / length, -dz / length]
  }

  return { board, seed, plots, byId, coves, inradius, inside, nearest, height, normal, coveAt, margin }
}

export const vertexPoint = (board: Board, id: string) => {
  const vertex = board.vertices[id]
  return { x: vertex.x * METRES, z: vertex.z * METRES }
}

export const edgePoints = (board: Board, id: string) => {
  const [a, b] = board.edges[id].vertices.map((vertexId) => vertexPoint(board, vertexId))
  return { a, b, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, length: Math.hypot(b.x - a.x, b.z - a.z), angle: Math.atan2(b.z - a.z, b.x - a.x) }
}

const bends = new WeakMap<Board, Map<string, [number, number]>>()

const bend = (board: Board, id: string) => {
  let known = bends.get(board)
  if (!known) bends.set(board, known = new Map())
  let value = known.get(id)
  if (!value) {
    const random = seeded(`${board.generation?.seed ?? 'first'}/lane/${id}`)
    known.set(id, value = [(random() < 0.5 ? -1 : 1) * (2.6 + random() * 3.6), (random() < 0.5 ? -1 : 1) * (1.2 + random() * 2.6)])
  }
  return value
}

export const lanePoint = (board: Board, id: string, t: number) => {
  const { a, b, length } = edgePoints(board, id)
  const [bow, twist] = bend(board, id)
  const nx = -(b.z - a.z) / length
  const nz = (b.x - a.x) / length
  const sway = Math.sin(t * Math.PI) * bow + Math.sin(t * Math.PI * 2) * twist
  return { x: a.x + (b.x - a.x) * t + nx * sway, z: a.z + (b.z - a.z) * t + nz * sway }
}
