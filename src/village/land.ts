import type { Board, HexTile, Terrain } from '../game/types'

export const METRES = 72
export const SEA = 0
export const PLATEAU = 21
const APOTHEM = Math.sqrt(3) / 2

const hash2 = (x: number, y: number) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

export const noise2 = (x: number, y: number) => {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const u = x - ix
  const v = y - iy
  const su = u * u * (3 - 2 * u)
  const sv = v * v * (3 - 2 * v)
  return (hash2(ix, iy) * (1 - su) + hash2(ix + 1, iy) * su) * (1 - sv) + (hash2(ix, iy + 1) * (1 - su) + hash2(ix + 1, iy + 1) * su) * sv
}

export const fbm2 = (x: number, y: number, octaves = 4) => {
  let sum = 0
  let amplitude = 0.5
  let total = 0
  for (let octave = 0; octave < octaves; octave += 1) {
    sum += noise2(x, y) * amplitude
    total += amplitude
    amplitude *= 0.5
    x = x * 2.03 + 17.1
    y = y * 2.03 + 9.7
  }
  return sum / total
}

const ridged = (x: number, y: number, octaves: number) => {
  let sum = 0
  let amplitude = 0.5
  let total = 0
  for (let octave = 0; octave < octaves; octave += 1) {
    const n = 1 - Math.abs(noise2(x, y) * 2 - 1)
    sum += n * n * amplitude
    total += amplitude
    amplitude *= 0.52
    x = x * 2.1 + 5.2
    y = y * 2.1 + 1.3
  }
  return sum / total
}

export const smooth = (a: number, b: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export const seeded = (text: string) => {
  let h = 2166136261
  for (let index = 0; index < text.length; index += 1) h = Math.imul(h ^ text.charCodeAt(index), 16777619)
  let state = h >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export type Plot = {
  tile: HexTile
  x: number
  z: number
  terrain: Terrain
}

export type Cove = { edgeId: string; x: number; z: number; ox: number; oz: number; resource?: string; ratio: number }

export const TERRAINS: Terrain[] = ['wool', 'grain', 'lumber', 'brick', 'ore', 'desert']

export type Land = ReturnType<typeof createLand>

export const createLand = (board: Board) => {
  const plots: Plot[] = board.hexes.map((tile) => ({ tile, x: tile.x * METRES, z: tile.z * METRES, terrain: tile.terrain }))
  const byId = new Map(plots.map((plot) => [plot.tile.id, plot]))
  const inradius = APOTHEM * METRES

  const coves: Cove[] = board.harbors.map((harbor) => {
    const edge = board.edges[harbor.edgeId]
    const [a, b] = edge.vertices.map((id) => board.vertices[id])
    const hex = byId.get(edge.hexes[0])!
    const x = ((a.x + b.x) / 2) * METRES
    const z = ((a.z + b.z) / 2) * METRES
    const length = Math.hypot(x - hex.x, z - hex.z) || 1
    return { edgeId: harbor.edgeId, x, z, ox: (x - hex.x) / length, oz: (z - hex.z) / length, resource: harbor.resource, ratio: harbor.ratio }
  })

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
    const u = (x - plot.x) / METRES
    const v = (z - plot.z) / METRES
    const seedX = plot.tile.q * 7.3 + 40
    const seedZ = plot.tile.r * 5.9 + 40
    const rise = smooth(9, 50, depth)
    const swell = 1 - Math.min(1, Math.hypot(u * 0.92, v + 0.16) / 0.86)
    const dome = smooth(0, 1, swell)
    if (plot.terrain === 'wool') return rise * (4 + dome * 13) + (fbm2(x * 0.018 + seedX, z * 0.018 + seedZ, 2) - 0.5) * 3 * rise
    if (plot.terrain === 'grain') return rise * (3 + dome * 12) + (fbm2(x * 0.02 + seedX, z * 0.02 + seedZ, 2) - 0.5) * 2 * rise
    if (plot.terrain === 'lumber') return rise * (3 + dome * 9) + (fbm2(x * 0.02 + seedX, z * 0.02 + seedZ, 2) - 0.5) * 3 * rise
    if (plot.terrain === 'brick') {
      const wobble = (fbm2(x * 0.03 + seedX, z * 0.03 + seedZ, 2) - 0.5) * 9
      const pit = smooth(9, 31, depth + wobble)
      const step = pit * 2
      const ledge = (Math.floor(step) + smooth(0.35, 1, step - Math.floor(step))) / 2
      return 1.5 * smooth(4, 10, depth) - ledge * 12
    }
    if (plot.terrain === 'ore') {
      const along = u * 1.02
      const across = v + 0.47 + u * 0.10
      const spine = 1 - Math.min(1, Math.abs(across) / (across > 0 ? 0.42 : 0.5))
      const ends = 1 - smooth(0.42, 0.86, Math.abs(along))
      const peaks = 0.58 + 0.42 * Math.cos((along + 0.16) * 6.4) + 0.16 * Math.sin(along * 15)
      const body = Math.pow(Math.max(0, spine), 0.92) * ends * Math.max(0.3, peaks)
      const crag = ridged(x * 0.045 + seedX, z * 0.045 + seedZ, 4)
      return rise * 3 + smooth(6, 34, depth) * (body * 47 + (crag - 0.45) * 26 * smooth(0.06, 0.34, body)) + rise * dome * 4
    }
    const dune = Math.sin((x * 0.55 + z * 0.84) * 0.085 + fbm2(x * 0.02 + seedX, z * 0.02 + seedZ, 2) * 5)
    return rise * (4 + dome * 9 + dune * 1.1)
  }

  const coveAt = (x: number, z: number) => {
    let along = 0
    let strength = 0
    for (const cove of coves) {
      const dx = x - cove.x
      const dz = z - cove.z
      const out = dx * cove.ox + dz * cove.oz
      const side = Math.abs(-dx * cove.oz + dz * cove.ox)
      if (out < -14 || out > 70 || side > 46) continue
      const s = 1 - smooth(12, 34, side)
      if (s > strength) { strength = s; along = out }
    }
    return { strength, along }
  }

  const margin = (x: number, z: number) => 12 + (fbm2(x * 0.021 + 3, z * 0.021 + 8, 4) - 0.5) * 24

  const height = (x: number, z: number) => {
    const { plot, depth } = nearest(x, z)
    const middle = 1 - Math.min(1, Math.hypot(x, z) / (METRES * 4.6))
    const ground = PLATEAU + middle * 9 + (fbm2(x * 0.008 + 60, z * 0.008 + 60, 3) - 0.5) * 7
    const outside = -depth
    let y = ground + (depth > 0 ? relief(plot, x, z, depth) : 0)
    const cove = coveAt(x, z)
    if (cove.strength > 0) {
      const valley = ground * (1 - smooth(-12, 30, cove.along)) + 1.7 * smooth(-12, 30, cove.along)
      y = y * (1 - cove.strength) + Math.min(y, valley) * cove.strength
    }
    if (outside > -4) {
      const edge = margin(x, z) + cove.strength * 14
      const drop = smooth(edge, edge + 6 + cove.strength * 20, outside)
      const floor = -7 - Math.min(22, Math.max(0, outside - edge) * 0.14)
      const shelf = floor + 6 * (1 - smooth(edge + 6, edge + 26, outside))
      y = y * (1 - drop) + shelf * drop
    }
    return y
  }

  const normal = (x: number, z: number, step = 1.2): [number, number, number] => {
    const dx = height(x + step, z) - height(x - step, z)
    const dz = height(x, z + step) - height(x, z - step)
    const length = Math.hypot(dx, 2 * step, dz)
    return [-dx / length, (2 * step) / length, -dz / length]
  }

  return { board, plots, byId, coves, inradius, inside, nearest, height, normal, coveAt, margin }
}

export const vertexPoint = (board: Board, id: string) => {
  const vertex = board.vertices[id]
  return { x: vertex.x * METRES, z: vertex.z * METRES }
}

export const edgePoints = (board: Board, id: string) => {
  const [a, b] = board.edges[id].vertices.map((vertexId) => vertexPoint(board, vertexId))
  return { a, b, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, length: Math.hypot(b.x - a.x, b.z - a.z), angle: Math.atan2(b.z - a.z, b.x - a.x) }
}

export const lanePoint = (board: Board, id: string, t: number) => {
  const { a, b, length } = edgePoints(board, id)
  const seed = seeded(id)
  const bow = (seed() - 0.5) * 7
  const twist = (seed() - 0.5) * 3
  const nx = -(b.z - a.z) / length
  const nz = (b.x - a.x) / length
  const sway = Math.sin(t * Math.PI) * bow + Math.sin(t * Math.PI * 2) * twist
  return { x: a.x + (b.x - a.x) * t + nx * sway, z: a.z + (b.z - a.z) * t + nz * sway }
}
