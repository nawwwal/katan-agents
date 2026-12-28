import { LANE, unproject, type Vec } from './space'

export type Mesh = { points: Float32Array; order: Uint32Array; source?: Float32Array }

export const LANDING: Vec = [0, 1.3, 0]

export const sheet = (across: number, along: number, at: (u: number, v: number) => Vec): Mesh => {
  const points = new Float32Array((across + 1) * (along + 1) * 3)
  const order = new Uint32Array(across * along * 6)
  for (let j = 0; j <= along; j += 1) for (let i = 0; i <= across; i += 1) points.set(at(i / across, j / along), (j * (across + 1) + i) * 3)
  for (let j = 0, k = 0; j < along; j += 1) for (let i = 0; i < across; i += 1, k += 6) {
    const a = j * (across + 1) + i
    order.set([a, a + 1, a + across + 1, a + 1, a + across + 2, a + across + 1], k)
  }
  return { points, order }
}

export const join = (...meshes: Mesh[]): Mesh => {
  const points = new Float32Array(meshes.reduce((sum, mesh) => sum + mesh.points.length, 0))
  const order = new Uint32Array(meshes.reduce((sum, mesh) => sum + mesh.order.length, 0))
  let p = 0
  let o = 0
  for (const mesh of meshes) {
    points.set(mesh.points, p)
    order.set(mesh.order.map((index) => index + p / 3), o)
    p += mesh.points.length
    o += mesh.order.length
  }
  return { points, order }
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const ease = (t: number) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c) }
const read = (table: [number, number][], x: number) => {
  const next = table.findIndex(([at]) => at >= x)
  if (next === 0) return table[0][1]
  if (next < 0) return table[table.length - 1][1]
  const [[a, p], [b, q]] = [table[next - 1], table[next]]
  return mix(p, q, (x - a) / (b - a))
}
const quad = (a: Vec, b: Vec, c: Vec, d: Vec, across = 6, along = 6) => sheet(across, along, (u, v) => [0, 1, 2].map((i) => mix(mix(a[i], b[i], u), mix(d[i], c[i], u), v)) as Vec)
const side = (x: number, from: number, to: number, low: number, high: number) => quad([x, low, from], [x, low, to], [x, high, to], [x, high, from], 24, 10)

const RISE: [number, number][] = [[-40, 3.6], [-23.7, 3.3], [-7, 0.8], [2.2, 0.35], [9.6, 1.9], [23.7, 2.7], [40, 3]]
export const landAt = (x: number, z: number) => read(RISE, x) * ease((z - 12) / 22)

const verge = (z: number) => 1 + (Math.max(-3, z) - 3.3) * 0.16
const flat = (left: number, top: number, right: number, bottom: number, z: number) => {
  const at = (x: number, y: number) => unproject(x, y, z, LANE, LANDING)
  return quad(at(left, bottom), at(right, bottom), at(right, top), at(left, top), 2, 2)
}

export const FIELD = 0.55
export const FIELD_EDGE = -5.5

export const laneShapes = {
  drop: sheet(8, 8, (u, v) => unproject(mix(-2600, 4100, u), mix(1700, -1500, v), 700, LANE, LANDING)),
  farTree: sheet(20, 8, (u, v) => unproject(mix(430, 3000, u), mix(560, 30, v), 172, LANE, LANDING)),
  hill: sheet(60, 24, (u, v) => {
    const z = mix(74, 152, v)
    return unproject(mix(-700, 1300, u), mix(500, 200, Math.sin((v * Math.PI) / 2)), z, LANE, LANDING)
  }),
  nearTree: sheet(80, 16, (u, v) => {
    const x = mix(-90, 90, u)
    const z = mix(33.5, 90, v)
    return [x * mix(1, 1.6, v), mix(read(RISE, x) - 1.2, 1.3 + (z * 365) / 1100, v), z]
  }),
  ground: sheet(90, 90, (u, v) => {
    const x = mix(-60, 60, u ** 1)
    const z = mix(-6, 37, v)
    return [x, landAt(x, z), z]
  }),
  kerb: flat(716, 590, 842, 652, 26),
  stop: flat(868, 520, 1050, 672, 21.4),
  row: side(-5.1, 11.6, 31, 0, 7.5),
  red: side(-4.6, 6, 12.6, 0, 7.2),
  redNear: side(-4.6, -1.5, 6.6, 0, 4.9),
  redBulk: join(
    quad([-10, 0, -1.5], [-4.6, 0, -1.5], [-4.6, 4.9, -1.5], [-10, 4.9, -1.5]),
    quad([-10, 4.9, -1.5], [-4.6, 4.9, -1.5], [-7.3, 7.9, -1.5], [-7.3, 7.9, -1.5]),
    quad([-4.4, 4.75, -1.9], [-4.6, 5.6, 8.2], [-7.3, 8, 8.6], [-7.3, 8, -1.9]),
    quad([-10.2, 4.75, -1.9], [-10, 5.6, 8.2], [-7.3, 8, 8.6], [-7.3, 8, -1.9]),
  ),
  glass: side(5, 6.9, 13, 0, 6),
  corner: side(4.72, 6, 8.2, 0, 6),
  cornerNear: side(4.72, -1.5, 6.78, 0, 4.6),
  cornerBulk: join(
    quad([4.72, 0, -1.5], [10, 0, -1.5], [10, 4.6, -1.5], [4.72, 4.6, -1.5]),
    quad([4.72, 4.6, -1.5], [10, 4.6, -1.5], [7.4, 7.2, -1.5], [7.4, 7.2, -1.5]),
    quad([4.5, 4.45, -1.9], [4.72, 5.6, 7.6], [7.4, 7.4, 7.8], [7.4, 7.4, -1.9]),
    quad([10.2, 4.45, -1.9], [10, 5.6, 7.6], [7.4, 7.4, 7.8], [7.4, 7.4, -1.9]),
  ),
  terrace: sheet(12, 12, (u, v) => [mix(2.6, 5.2, u), mix(0.12, 0.26, u), mix(5, 13, v)]),
  pots: side(4.35, 5.6, 12.6, 0.1, 3.4),
  hedgeR: join(
    sheet(6, 30, (u, v) => { const z = mix(1, 13, v); return [verge(z), mix(0, 0.86, u), z] }),
    sheet(8, 30, (u, v) => { const z = mix(1, 13, v); return [mix(verge(z), 4.4, u), mix(0.86, 0.5, u) + 0.5 * Math.max(0, (z - 7) / 6), z] }),
    side(4.45, 6.5, 13, 0, 1.6),
  ),
  hedgeL: join(
    sheet(6, 40, (u, v) => { const z = mix(1, 15, v); return [-1.35, mix(0, 0.95, u), z] }),
    sheet(10, 40, (u, v) => { const z = mix(1, 15, v); return [mix(-1.35, -4.5, u), mix(0.95, 1.75, u), z] }),
    side(-4.5, 6.5, 15, 0, 3.4),
  ),
  hedgeNear: join(
    sheet(6, 16, (u, v) => { const z = mix(FIELD_EDGE, 1, v); return [-1.35, mix(0, 0.95, u), z] }),
    sheet(8, 16, (u, v) => { const z = mix(FIELD_EDGE, 1, v); return [mix(-1.35, -4.5, u), mix(0.95, 1.4, u), z] }),
    sheet(6, 16, (u, v) => { const z = mix(FIELD_EDGE, 1, v); return [verge(z), mix(0, 0.86, u), z] }),
    sheet(8, 16, (u, v) => { const z = mix(FIELD_EDGE, 1, v); return [mix(verge(z), 4.6, u), mix(0.86, 0.62, u), z] }),
    quad([-30, 0, FIELD_EDGE], [-1.35, 0, FIELD_EDGE], [-1.35, 1.05, FIELD_EDGE], [-30, 1.2, FIELD_EDGE], 20, 4),
    quad([0.1, 0, FIELD_EDGE], [30, 0, FIELD_EDGE], [30, 1.2, FIELD_EDGE], [0.1, 0.95, FIELD_EDGE], 20, 4),
  ),
  gate: flat(1430, 744, 1560, 1040, 4.4),
  wheat: sheet(80, 60, (u, v) => {
    const x = mix(-70, 70, u)
    const z = mix(-75, FIELD_EDGE, v)
    return [x, FIELD + 0.35 * Math.sin(x * 0.11 + 1) * Math.sin(z * 0.13) - 0.25 * ease((z + 14) / 8), z]
  }),
  van: flat(596, 546, 732, 652, 28),
  woman: flat(404, 488, 620, 926, 4.55),
  boy: flat(806, 608, 911, 817, 6.8),
  dog: flat(894, 676, 991, 830, 6.35),
  gardener: flat(1138, 511, 1256, 704, 10.4),
  shade: sheet(8, 16, (u, v) => { const y = mix(985, 690, v); const z = (1.29 * 1100) / (y - 590); return unproject(mix(830, 1025, u), y, z, LANE, LANDING) }),
  smokeRow: flat(330, 40, 560, 262, 16.4),
  smokeFar: flat(1020, 190, 1160, 372, 30),
}
export type LaneName = keyof typeof laneShapes
