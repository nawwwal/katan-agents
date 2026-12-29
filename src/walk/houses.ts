import type { Home } from '../village/plots'
import { noise2 } from '../village/noise'
import type { PaintName } from './paints'
import type { P3, Solid } from './solid'

type Wall = (u: number, v: number, out: number) => P3
const front = (z: number, x = 0): Wall => (u, v, out) => [x + u, v, z + out]
const back = (z: number): Wall => (u, v, out) => [-u, v, z - out]
const right = (x: number, z = 0): Wall => (u, v, out) => [x + out, v, z - u]
const left = (x: number, z = 0): Wall => (u, v, out) => [x - out, v, z + u]

const pane = (s: Solid, at: Wall, u: number, v: number, wide: number, high: number, bars: [number, number], arch = 0, glass: PaintName = 'lattice') => {
  const frame: PaintName = 'cream'
  const edge = 0.14
  const flat = (u0: number, v0: number, u1: number, v1: number, out: number, paint: PaintName) => s.quad(at(u0, v0, out), at(u1, v0, out), at(u1, v1, out), at(u0, v1, out), paint)
  const [l, r, b, t] = [u - wide / 2, u + wide / 2, v, v + high]
  flat(l, b, r, t, 0.02, glass)
  const bar = (u0: number, v0: number, u1: number, v1: number, deep = 0.09) => {
    flat(u0, v0, u1, v1, deep, frame)
    s.quad(at(u0, v1, deep), at(u1, v1, deep), at(u1, v1, 0), at(u0, v1, 0), frame)
    s.quad(at(u0, v0, 0), at(u1, v0, 0), at(u1, v0, deep), at(u0, v0, deep), frame)
    s.quad(at(u1, v0, deep), at(u1, v0, 0), at(u1, v1, 0), at(u1, v1, deep), frame)
    s.quad(at(u0, v0, 0), at(u0, v0, deep), at(u0, v1, deep), at(u0, v1, 0), frame)
  }
  bar(l - edge, b - edge, r + edge, b, 0.18)
  bar(l - edge, b, l, t)
  bar(r, b, r + edge, t)
  if (arch) {
    const bow = (k: number, i: number): [number, number] => { const a = Math.PI * (1 - i / 6); return [u + Math.cos(a) * (wide / 2 + k), t + Math.sin(a) * (arch + k)] }
    for (let i = 0; i < 6; i += 1) {
      const [p, q, m, n] = [bow(0, i), bow(0, i + 1), bow(edge, i + 1), bow(edge, i)]
      s.tri(at(u, t, 0.02), at(q[0], q[1], 0.02), at(p[0], p[1], 0.02), glass)
      s.quad(at(p[0], p[1], 0.09), at(q[0], q[1], 0.09), at(m[0], m[1], 0.09), at(n[0], n[1], 0.09), frame)
    }
  } else bar(l - edge, t, r + edge, t + edge)
  for (let i = 1; i < bars[0]; i += 1) { const x = l + (wide * i) / bars[0]; bar(x - 0.03, b, x + 0.03, t, 0.06) }
  for (let i = 1; i < bars[1]; i += 1) { const y = b + (high * i) / bars[1]; bar(l, y - 0.03, r, y + 0.03, 0.05) }
}

export type Slope = { eave: [P3, P3]; top: [P3, P3]; open: [boolean, boolean] }
const cut = (from: P3, to: P3, t: number): P3 => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t]
export const onSlope = ({ eave, top }: Slope, u: number, v: number): P3 => cut(cut(top[0], top[1], u), cut(eave[0], eave[1], u), v)
export const outOf = ({ eave: [a, b], top: [d, c] }: Slope): P3 => {
  const [p, q] = [[c[0] - a[0], c[1] - a[1], c[2] - a[2]], [d[0] - b[0], d[1] - b[1], d[2] - b[2]]]
  const n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]
  const long = Math.hypot(n[0], n[1], n[2]) || 1
  return [n[0] / long, n[1] / long, n[2] / long]
}

const COTTAGE: Slope[] = [
  { eave: [[-6.45, 3.45, 3.65], [3.0, 3.45, 3.65]], top: [[-6.45, 8.05, 0], [3.0, 8.05, 0]], open: [true, true] },
  { eave: [[3.0, 3.45, -3.65], [-6.45, 3.45, -3.65]], top: [[3.0, 8.05, 0], [-6.45, 8.05, 0]], open: [true, true] },
  { eave: [[6.3, 3.0, 1.65], [6.3, 3.0, -3.0]], top: [[2.45, 4.4, 1.65], [2.45, 4.4, -3.0]], open: [true, true] },
]
const LODGE: Slope[] = [
  { eave: [[-4.2, 3.35, 3.7], [4.2, 3.35, 3.7]], top: [[-0.95, 7.5, 0], [0.95, 7.5, 0]], open: [false, false] },
  { eave: [[4.2, 3.35, 3.7], [4.2, 3.35, -3.7]], top: [[0.95, 7.5, 0], [0.95, 7.5, 0]], open: [false, false] },
  { eave: [[4.2, 3.35, -3.7], [-4.2, 3.35, -3.7]], top: [[0.95, 7.5, 0], [-0.95, 7.5, 0]], open: [false, false] },
  { eave: [[-4.2, 3.35, -3.7], [-4.2, 3.35, 3.7]], top: [[-0.95, 7.5, 0], [-0.95, 7.5, 0]], open: [false, false] },
]
export const slopesOf = ({ kind }: Home) => kind === 'cottage' ? COTTAGE : kind === 'lodge' ? LODGE : []
export const fluesOf = ({ kind }: Home): P3[] => kind === 'cottage' ? [[-1.64, 10.9, 0.4]] : kind === 'lodge' ? [[-0.6, 9.5, 0.5]] : []

const thatch = (s: Solid, slope: Slope, seed: number, thick = 0.46) => {
  const [across, down] = [12, 6]
  const n = outOf(slope)
  const at = (i: number, j: number): P3 => {
    const [u, v] = [i / across, j / down]
    const p = onSlope(slope, u, v * (1 + (noise2(i * 1.3 + seed * 90, 3) - 0.5) * 0.06 * v))
    const inner = slope.open[0] ? 1 : Math.sin(Math.PI * Math.min(1, Math.max(0, u)))
    const puff = (Math.sin(v * Math.PI) * 0.12 + (noise2(i * 0.5 + seed * 50, j * 0.6) - 0.5) * 0.26 * v) * inner
    const dip = slope.open[0] ? -0.14 * Math.sin(u * Math.PI) * (1 - v) : 0
    return [p[0] + n[0] * puff, p[1] + n[1] * puff + dip, p[2] + n[2] * puff]
  }
  const under = (p: P3): P3 => [p[0] - n[0] * thick * 0.5, p[1] - thick, p[2] - n[2] * thick * 0.5]
  for (let i = 0; i < across; i += 1) {
    for (let j = 0; j < down; j += 1) s.quad(at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), at(i, j), 'thatch', true)
    const [a, b] = [at(i, down), at(i + 1, down)]
    s.quad(under(a), under(b), b, a, 'thatch', true)
    for (let j = 0; j < down; j += 1) s.quad(under(at(i, j)), under(at(i + 1, j)), under(at(i + 1, j + 1)), under(at(i, j + 1)), 'dark')
  }
  for (let j = 0; j < down; j += 1) {
    if (slope.open[0]) s.quad(at(0, j), under(at(0, j)), under(at(0, j + 1)), at(0, j + 1), 'thatch', true)
    if (slope.open[1]) s.quad(at(across, j + 1), under(at(across, j + 1)), under(at(across, j)), at(across, j), 'thatch', true)
  }
}

const walls = (s: Solid, x0: number, x1: number, z0: number, z1: number, low: number, high: number, paint: PaintName) => {
  s.quad([x0, low, z1], [x1, low, z1], [x1, high, z1], [x0, high, z1], paint, true)
  s.quad([x1, low, z0], [x0, low, z0], [x0, high, z0], [x1, high, z0], paint, true)
  s.quad([x1, low, z1], [x1, low, z0], [x1, high, z0], [x1, high, z1], paint, true)
  s.quad([x0, low, z0], [x0, low, z1], [x0, high, z1], [x0, high, z0], paint, true)
}
const peak = (s: Solid, x: number, side: 1 | -1, z: number, low: number, high: number, paint: PaintName) => s.tri([x, low, side * z], [x, low, -side * z], [x, high, 0], paint, true)

const flag = (s: Solid, x: number, z: number, from: number, to: number, paint: PaintName, long: number, high: number, pennant: boolean) => {
  s.beam([x, from, z], [x, to, z], 0.14, 'timber')
  s.box(x, to, z, 0.26, 0.26, 0.26, 'gold')
  const [dx, dz] = [0.81, -0.58]
  const fold = (t: number, y: number): P3 => { const bend = Math.sin(t * 5) * 0.14; return [x + dx * t * long + dz * bend, to - 0.2 + y + Math.sin(t * 4) * 0.1, z + dz * t * long - dx * bend] }
  for (let i = 0; i < 4; i += 1) {
    const [t, u] = [i / 4, (i + 1) / 4]
    const edge = (k: number): [number, number] => pennant ? [-high * (0.5 + 0.5 * (1 - k)), -high * 0.5 * k] : [-high, 0]
    const [a, b, c, d] = [fold(t, edge(t)[0]), fold(u, edge(u)[0]), fold(u, edge(u)[1]), fold(t, edge(t)[1])]
    s.quad(a, b, c, d, paint)
    s.quad(b, a, d, c, paint)
  }
}

const cottage = (s: Solid, home: Home) => {
  const wall = home.color
  walls(s, -5.9, 2.5, -3, 3, -1.8, 3.9, wall)
  peak(s, 2.5, 1, 3, 3.9, 7.5, wall)
  peak(s, -5.9, -1, 3, 3.9, 7.5, wall)
  COTTAGE.forEach((slope, i) => thatch(s, slope, home.seed + i * 0.17))
  const face = front(3)
  pane(s, face, -4.4, 1.15, 0.86, 1.25, [2, 2])
  pane(s, face, 0.58, 1.15, 0.86, 1.25, [2, 2])
  s.box(-2.08, 0, 3.02, 1.5, 2.84, 0.1, 'slate')
  s.box(-2.08, 0, 3.06, 1.24, 2.7, 0.14, 'door')
  for (const x of [-2.5, -2.08, -1.66]) s.box(x, 0.02, 3.14, 0.04, 2.64, 0.02, 'slate')
  for (const y of [0.5, 2.1]) s.box(-2.08, y, 3.15, 1.1, 0.1, 0.03, 'iron')
  s.box(-1.64, 1.2, 3.18, 0.09, 0.16, 0.08, 'gold')
  s.box(-2.08, -0.4, 3.6, 1.9, 0.48, 1.1, 'stone')
  pane(s, back(-3), -0.8, 1.15, 0.86, 1.25, [2, 2])
  pane(s, back(-3), 4.2, 1.15, 0.86, 1.25, [2, 2])
  pane(s, left(-5.9), 0, 1.2, 0.86, 1.25, [2, 2])
  pane(s, left(-5.9), 0, 4.5, 0.7, 0.9, [2, 2])
  s.box(-1.64, 6.6, 0.4, 1.35, 3.1, 1.35, home.color === 'coral' ? 'coral' : 'cream')
  s.box(-1.64, 9.45, 0.4, 1.5, 0.25, 1.5, 'cream')
  s.box(-1.64, 9.7, 0.4, 0.8, 1.1, 0.8, 'clay', 'dark')
  flag(s, -6.6, -0.1, -1, 9.3, home.color, 1.75, 1.35, false)
  s.quad([5.9, -1.5, 1.3], [5.9, -1.5, -2.7], [5.9, 2.8, -2.7], [5.9, 2.8, 1.3], 'timber', true)
  s.quad([5.9, -1.5, -2.7], [2.5, -1.5, -2.7], [2.5, 3.9, -2.7], [5.9, 2.8, -2.7], 'timber', true)
  s.quad([5.82, -1.5, -2.6], [5.82, -1.5, 1.3], [5.82, 2.7, 1.3], [5.82, 2.7, -2.6], 'dark')
  s.quad([2.5, -1.5, -2.6], [5.9, -1.5, -2.6], [5.9, 2.7, -2.6], [2.5, 3.8, -2.6], 'dark')
  s.quad([2.54, 0.01, 1.3], [5.8, 0.01, 1.3], [5.8, 0.01, -2.6], [2.54, 0.01, -2.6], 'dark')
  for (let i = 0; i < 6; i += 1) s.box(5.93, -1.5, 1.0 - i * 0.68, 0.06, 4.25, 0.08, 'trunk')
  s.box(5.78, -1.5, 1.3, 0.34, 4.3, 0.34, 'timber')
  s.box(2.7, -1.5, 1.3, 0.3, 5.2, 0.3, 'timber')
  s.beam([2.55, 3.72, 1.32], [5.95, 2.62, 1.32], 0.28, 'timber')
  ;[[3.4, 0.36], [4.12, 0.36], [4.84, 0.36], [5.4, 0.36], [3.76, 0.98], [4.48, 0.98], [5.2, 0.98], [3.4, 1.6], [4.12, 1.6], [4.84, 1.6], [3.76, 2.2], [4.48, 2.15]].forEach(([x, y]) => s.wheel(x, y, -0.35 + ((x * 7.1) % 0.4), 0.35, 2.8, 'trunk', 'wheat', 9))
  const [bx, bz] = [2.35, 3.95]
  s.drum(bx, -0.1, bz, 0.5, 0.8, 'timber', 'timber', 10, 1.22)
  s.drum(bx, 0.7, bz, 0.61, 0.8, 'timber', 'dark', 10, 0.82)
  for (const [y, r] of [[0.2, 0.575], [0.62, 0.635], [1.15, 0.58]]) s.drum(bx, y, bz, r, 0.1, 'iron', 'iron', 10, 1)
  s.drum(bx, 0.7, bz, 0.6, 0.78, 'timber', 'dark', 10, 0.84)
  s.box(3.5, 0, 2.3, 1.1, 1.1, 1.1, 'timber')
  for (const y of [0, 0.92]) s.box(3.5, y, 2.3, 1.2, 0.18, 1.2, 'timber')
  for (const [x, z] of [[2.95, 2.85], [4.05, 2.85], [4.05, 1.75]]) s.box(x, 0, z, 0.18, 1.1, 0.18, 'timber')
}

const lodge = (s: Solid, home: Home) => {
  walls(s, -3.6, 3.6, -3.1, 3.1, -1.8, 4, home.color)
  LODGE.forEach((slope, i) => thatch(s, slope, home.seed + i * 0.21))
  const face = front(3.1)
  const side = right(3.6)
  if (home.variant === 1) {
    pane(s, face, -1.5, 0.1, 1.05, 1.75, [1, 1], 0.52, 'door')
    pane(s, face, 1.25, 1.1, 0.8, 1.15, [2, 2])
    pane(s, side, -0.4, 1.1, 0.8, 1.15, [2, 2])
    pane(s, side, 1.7, 1.1, 0.8, 1.15, [2, 2])
  } else {
    pane(s, face, -1.5, 1.1, 0.8, 1.15, [2, 2])
    pane(s, face, 1.35, 1.1, 0.8, 1.15, [2, 2])
    if (home.variant === 0) pane(s, side, 0.4, 0.1, 1.05, 1.75, [1, 1], 0.52, 'door')
    else for (const u of [-1.8, 0, 1.8]) pane(s, side, u, 1.1, 0.8, 1.15, [2, 2])
  }
  pane(s, back(-3.1), 1.4, 1.1, 0.8, 1.15, [2, 2])
  pane(s, back(-3.1), -1.4, 0.1, 1.05, 1.75, [1, 1], 0.52, 'door')
  pane(s, left(-3.6), 0, 1.1, 0.8, 1.15, [2, 2])
  s.box(-0.6, 6, 0.5, 1.15, 3, 1.15, 'cream')
  s.box(-0.6, 9, 0.5, 1.25, 0.32, 1.25, 'clay', 'dark')
}

const church = (s: Solid, home: Home) => {
  const wall = home.color
  const roof: PaintName = wall === 'coral' ? 'crimson' : wall === 'blue' ? 'cobalt' : 'thatch'
  const [z0, z1] = [-5.8, 3.4]
  const [eave, ridge] = [5.2, 9.6]
  walls(s, -4.3, 4.3, z0, z1, -1.8, eave, wall)
  s.tri([-4.3, eave, z1], [4.3, eave, z1], [0, ridge, z1], wall, true)
  s.tri([4.3, eave, z0], [-4.3, eave, z0], [0, ridge, z0], wall, true)
  for (const side of [1, -1]) {
    const run = (x: number, up: number): number => ridge + up - Math.abs(x) * ((ridge - eave) / 4.3)
    const deck: P3[] = [[side * 4.8, run(4.8, 0.3), z1 + 0.4], [side * 4.8, run(4.8, 0.3), z0 - 0.4], [0, run(0, 0.3), z0 - 0.4], [0, run(0, 0.3), z1 + 0.4]]
    if (side > 0) s.quad(deck[0], deck[1], deck[2], deck[3], roof, true)
    else s.quad(deck[1], deck[0], deck[3], deck[2], roof, true)
    for (const z of [z1 + 0.4, z0 - 0.4]) s.beam([side * 4.8, run(4.8, 0.1), z], [0, run(0, 0.1), z], 0.3, roof)
    s.beam([side * 4.75, run(4.8, 0.05), z1 + 0.4], [side * 4.75, run(4.8, 0.05), z0 - 0.4], 0.26, 'cream')
    const face = side > 0 ? right(4.3) : left(-4.3)
    for (const z of [-0.6, 3.4]) pane(s, face, side > 0 ? z : -z, 1.5, 0.95, 1.9, [2, 3], 0.55)
  }
  pane(s, back(z0), 0, 2, 1.4, 2.6, [2, 3], 0.8)
  pane(s, front(z1), -3.1, 1.5, 0.7, 1.4, [1, 2], 0.4)
  walls(s, -1.95, 1.95, 1.7, 5.6, -1.8, 13.2, wall)
  s.box(0, 13.0, 3.65, 4.3, 0.36, 4.3, 'cream')
  for (const face of [front(5.6), right(1.95, 3.65), left(-1.95, 3.65), back(1.7)]) pane(s, face, 0, 9.9, 0.85, 1.6, [1, 1], 0.5)
  pane(s, front(5.6), 0, 0.3, 1.5, 2.2, [1, 1], 0.95, 'door')
  s.box(0.45, 1.4, 5.72, 0.12, 0.2, 0.1, 'gold')
  s.box(0, -0.6, 6.2, 2.6, 0.75, 1.2, 'cream')
  s.box(0, -0.6, 6.9, 3.2, 0.5, 1.2, 'cream')
  const top: P3 = [0, 20.2, 3.65]
  const base: P3[] = [[-2.35, 13.35, 6], [2.35, 13.35, 6], [2.35, 13.35, 1.3], [-2.35, 13.35, 1.3]]
  const mid = (p: P3): P3 => [p[0] * 0.62, 15.3, 3.65 + (p[2] - 3.65) * 0.62]
  base.forEach((p, i) => { const q = base[(i + 1) % 4]; s.quad(p, q, mid(q), mid(p), roof, true); s.tri(mid(p), mid(q), top, roof, true) })
  flag(s, 0, 3.65, 19.8, 22.6, home.color, 2, 1.05, true)
}

export const raise = (s: Solid, homes: Home[]) => {
  for (const home of homes) {
    s.at(home.x, home.y, home.z, home.yaw, home.scale)
    s.root(home.root)
    if (home.kind === 'cottage') cottage(s, home)
    else if (home.kind === 'lodge') lodge(s, home)
    else church(s, home)
  }
  s.root()
}
