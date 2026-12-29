import type { Plant, Stock } from '../village/plant'
import { seeded } from '../village/noise'
import type { Home, Root } from '../village/plots'
import { onSlope, outOf, slopesOf } from './houses'
import { paintId, type PaintName } from './paints'
import type { Solid } from './solid'

export const STROKE = 16
export const PLOT = 48

type Chunk = { x: number; y: number; z: number; from: number; count: number; own: boolean }
export type Foliage = { strokes: Float32Array<ArrayBuffer>; chunks: Chunk[] }

const petal = ([r, g, b]: readonly number[]): PaintName | undefined => r + g + b === 0 ? undefined : b > r ? 'azure' : g > 0.8 ? 'may' : g > 0.4 ? 'gold' : r < 0.6 ? 'heath' : 'red'

export const createFoliage = () => {
  const bins = new Map<string, Array<{ rank: number; data: number[] }>>()
  let root: Readonly<Root> = [0, 0, 0, 0]
  const lay = (rank: number, x: number, y: number, z: number, size: number, normal: [number, number, number], seed: number, paint: PaintName, stretch: number, lean: number, sway: number) => {
    const key = `${Math.floor(x / PLOT)},${Math.floor(z / PLOT)}${root[3] ? ',own' : ''}`
    const bin = bins.get(key) ?? []
    if (!bin.length) bins.set(key, bin)
    bin.push({ rank, data: [x, y, z, size, ...normal, seed, paintId[paint], stretch, lean, sway, ...root] })
  }
  const clump = (roll: () => number, at: [number, number, number], reach: [number, number], stroke: number, count: number, paint: PaintName, stretch: number, sway: number, base = 0) => {
    lay(base * 0.5, at[0], at[1], at[2], reach[0] * 1.25, [0, -0.2, 0], roll(), paint, reach[1] / reach[0], 0, sway)
    for (let i = 0; i < count; i += 1) {
      const up = 1 - ((i + 0.5) / count) * 1.65
      const round = Math.sqrt(Math.max(0, 1 - up * up))
      const turn = i * 2.399 + roll() * 0.8
      const n: [number, number, number] = [Math.cos(turn) * round, up, Math.sin(turn) * round]
      const k = 0.78 + roll() * 0.24
      lay(base + ((i * 0.618) % 1) * (1 - base), at[0] + n[0] * reach[0] * k, at[1] + n[1] * reach[1] * k, at[2] + n[2] * reach[0] * k, stroke * (0.72 + roll() * 0.6), n, roll(), paint, stretch * (0.8 + roll() * 0.5), (roll() - 0.5) * 1.1, sway * (0.7 + 0.3 * n[1]))
    }
  }
  const blooms = (roll: () => number, at: [number, number, number], reach: [number, number, number, number], count: number, paint: PaintName, size: number) => {
    const [half, high, deep, yaw] = reach
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)]
    for (let i = 0; i < count; i += 1) {
      const turn = roll() * Math.PI * 2
      const up = roll() ** 0.7
      const round = Math.sqrt(1 - up * up * 0.8)
      const [lx, lz] = [Math.cos(turn) * round, Math.sin(turn) * round]
      const n: [number, number, number] = [lx * c + lz * s, up, -lx * s + lz * c]
      lay(0.1 + roll() * 0.9, at[0] + (lx * half * c + lz * deep * s) * 1.06, at[1] + up * high, at[2] + (-lx * half * s + lz * deep * c) * 1.06, size * (0.65 + roll() * 0.8), n, roll(), paint, 1, roll() * 3, 0.3)
    }
  }
  const tree = (s: Solid, { x, y, z, size, tint }: Plant) => {
    const roll = seeded(`tree/${x.toFixed(2)}/${z.toFixed(2)}`)
    const high = 7.4 * size * (0.85 + roll() * 0.4)
    const girth = high * (0.27 + roll() * 0.07)
    s.at(x, y, z, tint * 9)
    s.drum(0, -0.5, 0, high * 0.034, high * 0.5, 'trunk', 'trunk', 6, 0.6)
    for (let i = 0; i < 3; i += 1) { const a = i * 2.1 + tint * 6; s.beam([0, high * 0.3, 0], [Math.cos(a) * girth * 0.6, high * 0.56, Math.sin(a) * girth * 0.6], high * 0.024, 'trunk') }
    const clumps = 6 + Math.floor(roll() * 3)
    for (let i = 0; i < clumps; i += 1) {
      const t = i / (clumps - 1)
      const turn = i * 2.4 + tint * 7
      const out = girth * (0.78 * Math.sin(Math.PI * (0.22 + t * 0.7)))
      const r = girth * (0.62 - t * 0.16) * (0.86 + roll() * 0.3)
      clump(roll, [x + Math.cos(turn) * out * (i ? 1 : 0.2), y + high * (0.46 + t * 0.42), z + Math.sin(turn) * out * (i ? 1 : 0.2)], [r, r * 0.86], r * 0.66, 17, 'leaf', 1.1, high * 0.012, i % 2 ? 0.12 : 0)
    }
  }
  const pine = (s: Solid, { x, y, z, size }: Plant) => {
    const roll = seeded(`pine/${x.toFixed(2)}/${z.toFixed(2)}`)
    const high = 11.5 * size * (0.8 + roll() * 0.45)
    const wide = high * (0.17 + roll() * 0.05)
    if (roll() < 0.5) { s.at(x, y, z); s.drum(0, -0.5, 0, high * 0.022, high * 0.3, 'trunk', 'trunk', 5, 0.8) }
    lay(0, x, y + high * 0.5, z, wide * 1.5, [0, 0, 0], roll(), 'pine', high * 0.42 / (wide * 1.5), 0, high * 0.005)
    const many = 92
    for (let i = 0; i < many; i += 1) {
      const t = i / (many - 1)
      const turn = i * 2.399 + roll()
      const r = wide * (1.06 - t) * (0.75 + roll() * 0.4)
      const n: [number, number, number] = [Math.cos(turn) * 0.86, 0.35, Math.sin(turn) * 0.86]
      lay(((i * 0.618) % 1), x + n[0] * r, y + high * (0.17 + t * 0.74), z + n[2] * r, wide * (0.5 - t * 0.24) * (0.8 + roll() * 0.45), n, roll(), 'pine', 1.75, n[0] * 0.5 + (roll() - 0.5) * 0.5, high * 0.012 * t)
    }
  }
  const shrub = ({ x, y, z, size, bloom, tint }: Plant) => {
    const roll = seeded(`bush/${x.toFixed(2)}/${z.toFixed(2)}`)
    const r = 1.15 * size
    clump(roll, [x, y + r * 0.42, z], [r * 0.84, r * 0.76], Math.min(0.62, r * 0.5), 14 + Math.round(r * 9), 'leaf', 1.2, 0.03)
    const paint = petal(bloom)
    if (paint) blooms(roll, [x, y + r * 0.3, z], [r * 0.95, r * 0.9, r * 0.95, tint * 6], root[3] ? 62 : 13, paint, (root[3] ? 0.17 : 0.11) + r * 0.07)
  }
  const hedge = (s: Solid, plant: Plant) => {
    const { x, y, z, yaw, size, bloom, hedge: side } = plant
    const roll = seeded(`hedge/${x.toFixed(2)}/${z.toFixed(2)}`)
    const [c, d] = [Math.cos(yaw), Math.sin(yaw)]
    const out = side > 20 ? 1 : -1
    const at = (along: number, over: number): [number, number] => [x + d * along - c * over * out, z + c * along + d * over * out]
    s.at(x, y, z, yaw)
    root = plant.root ?? [0, 0, 0, 0]
    for (let i = 0; i < 4; i += 1) s.lump(out * (0.16 + roll() * 0.1), -0.25, (i - 1.5) * 0.44, 0.46, 0.6 + roll() * 0.34, 0.5, 'stone', roll() * 3, 0.17, 5)
    for (const along of [-0.45, 0.45]) {
      const [px, pz] = at(along, 0.55)
      clump(roll, [px, y + 0.82 * size, pz], [0.76, 0.66 * size], 0.42, 24, 'leaf', 1.25, 0.03)
    }
    const [px, pz] = at(0, 0.5)
    const paint = petal(bloom)
    if (paint) blooms(roll, [px, y + 0.62 * size, pz], [1.0, 0.95 * size, 0.82, yaw + Math.PI / 2], 74, paint, 0.24)
    root = [0, 0, 0, 0]
  }
  const climber = ({ x, y, z, yaw, bloom }: Plant) => {
    const roll = seeded(`climb/${x.toFixed(2)}/${z.toFixed(2)}`)
    const [c, d] = [Math.cos(yaw), Math.sin(yaw)]
    const n: [number, number, number] = [d, 0.2, c]
    const side = roll() < 0.5 ? 1 : -1
    for (let i = 0; i < 34; i += 1) {
      const t = roll()
      const along = side * (1.05 + (1 - t) * 0.5 + roll() * 0.5 - t * t * 1.6 + (roll() - 0.5) * 0.4)
      const high = 0.2 + t * 3
      const [px, pz] = [x + c * along + d * 0.16, z - d * along + c * 0.16]
      lay(roll(), px, y + high, pz, 0.26 + roll() * 0.2, n, roll(), 'leaf', 1.1, roll() - 0.5, 0.01)
      const paint = petal(bloom)
      if (paint && roll() < 0.62) lay(roll(), px + d * 0.12, y + high + (roll() - 0.5) * 0.3, pz + c * 0.12, 0.13 + roll() * 0.09, n, roll(), paint, 1, roll() * 3, 0.01)
    }
  }
  const straw = (home: Home) => {
    const roll = seeded(`straw/${home.seed}`)
    const [c, d] = [Math.cos(home.yaw), Math.sin(home.yaw)]
    root = home.root
    for (const slope of slopesOf(home)) {
      const n = outOf(slope)
      const normal: [number, number, number] = [n[0] * c + n[2] * d, n[1], -n[0] * d + n[2] * c]
      const put = (u: number, v: number, out: number, drop: number, size: number, lean: number, stretch: number) => {
        const p = onSlope(slope, u, v)
        const [lx, ly, lz] = [p[0] + n[0] * out, p[1] + n[1] * out - drop, p[2] + n[2] * out]
        lay(roll(), home.x + lx * c + lz * d, home.y + ly, home.z - lx * d + lz * c, size, normal, roll(), 'thatch', stretch, lean, 0)
      }
      const [a, b] = slope.eave
      const wide = Math.hypot(a[0] - b[0], a[2] - b[2])
      const high = Math.hypot(slope.top[0][0] - a[0], slope.top[0][1] - a[1], slope.top[0][2] - a[2])
      const narrow = Math.hypot(slope.top[0][0] - slope.top[1][0], slope.top[0][2] - slope.top[1][2]) / wide
      for (let u = 0; u < 1; u += 0.085 / wide) put(u, 1, 0.02, 0.2 + roll() * 0.18, 0.085 + roll() * 0.05, (roll() - 0.5) * 0.5, 4.4)
      slope.open.forEach((open, end) => { if (open) for (let v = 0.03; v < 1; v += 0.09 / high) put(end, v, 0.02, 0.1 + roll() * 0.14, 0.09 + roll() * 0.06, (roll() - 0.5) * 1.5, 3.6) })
      for (let i = 0; i < wide * high * 1.6; i += 1) { const v = 0.04 + Math.sqrt(roll()) * 0.92; const lap = narrow + (1 - narrow) * v; put(0.5 + (roll() - 0.5), v, 0.14 * lap + 0.02, 0, 0.09 + roll() * 0.07, (roll() - 0.5) * 0.7, 5) }
      for (let u = 0; u < narrow; u += 0.12 / wide) put(u / (narrow || 1), 0, 0.06, 0, 0.1 + roll() * 0.05, 1.3 + (roll() - 0.5), 3.4)
    }
    root = [0, 0, 0, 0]
  }
  return {
    clump: (seed: number, at: [number, number, number], reach: [number, number], stroke: number, count: number, paint: PaintName) => clump(seeded(`cast/${seed}`), at, reach, stroke, count, paint, 1.1, 0),
    grow: (s: Solid, stock: Stock, homes: Home[]) => {
      homes.forEach(straw)
      stock.trees.forEach((plant) => tree(s, plant))
      stock.pines.forEach((plant) => pine(s, plant))
      stock.shrubs.forEach((plant) => { root = plant.root ?? [0, 0, 0, 0]; shrub(plant); root = [0, 0, 0, 0] })
      stock.hedges.forEach((plant) => hedge(s, plant))
      stock.climbers.forEach(climber)
      for (const pot of stock.props.get('pots') ?? []) {
        const roll = seeded(`pot/${pot.x}`)
        for (const [off, r] of [[-0.35, 0.4], [0.45, 0.55]]) {
          const at: [number, number, number] = [pot.x + Math.cos(pot.yaw) * off, pot.y + r * 1.9, pot.z - Math.sin(pot.yaw) * off]
          clump(roll, at, [r, r], r * 0.7, 9, 'leaf', 1.3, 0.02)
          const paint = petal(pot.tint ?? [0, 0, 0])
          if (paint) blooms(roll, at, [r, r, r, 0], 7, paint, 0.14)
        }
      }
    },
    finish: (): Foliage => {
      const total = [...bins.values()].reduce((sum, bin) => sum + bin.length, 0)
      const strokes = new Float32Array(total * STROKE)
      const chunks: Chunk[] = []
      let from = 0
      for (const bin of bins.values()) {
        bin.sort((a, b) => a.rank - b.rank)
        let [x, y, z] = [0, 0, 0]
        bin.forEach(({ data }, i) => { strokes.set(data, (from + i) * STROKE); x += data[0]; y += data[1]; z += data[2] })
        chunks.push({ x: x / bin.length, y: y / bin.length, z: z / bin.length, from, count: bin.length, own: bin[0].data[15] > 0 })
        from += bin.length
      }
      return { strokes, chunks }
    },
  }
}
