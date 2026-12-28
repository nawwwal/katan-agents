import type { Prop } from '../village/blocks/kit'
import type { Solid } from './solid'

type Stand = { x: number; y: number; z: number; yaw: number; size?: number; seed?: number }
type Maker = (s: Solid, seed: number) => void

const plank = (s: Solid, x: number, y: number, z: number, wide: number, high: number, deep: number) => s.box(x, y, z, wide, high, deep, 'timber')

const MAKERS: Partial<Record<Prop, Maker>> = {
  tractor: (s) => {
    s.box(0.9, 0.9, 0, 1.9, 0.95, 0.95, 'green')
    s.box(-0.55, 0.75, 0, 1.3, 0.7, 1.2, 'green')
    s.box(-0.6, 1.45, 0, 1.25, 1.35, 1.25, 'glass')
    s.box(-0.6, 2.8, 0, 1.5, 0.14, 1.5, 'green')
    s.beam([1.2, 1.8, 0.3], [1.2, 2.7, 0.3], 0.1, 'iron')
    for (const z of [-0.85, 0.85]) { s.wheel(-0.7, 0.85, z, 0.86, 0.45, 'iron', 'gold'); s.wheel(1.35, 0.5, z * 0.88, 0.5, 0.3, 'iron', 'gold') }
  },
  digger: (s) => {
    s.box(0, 0.7, 0, 2.2, 0.9, 1.7, 'amber')
    s.box(0.3, 1.6, 0.35, 1.1, 1.3, 0.95, 'glass')
    s.box(0.3, 2.9, 0.35, 1.25, 0.12, 1.1, 'amber')
    for (const z of [-0.85, 0.85]) { s.box(0, 0, z, 2.7, 0.7, 0.5, 'iron') }
    s.beam([0.9, 1.4, -0.35], [2.6, 3.1, -0.35], 0.32, 'amber')
    s.beam([2.6, 3.1, -0.35], [3.9, 1.3, -0.35], 0.26, 'amber')
    s.box(3.95, 0.7, -0.35, 0.7, 0.7, 0.9, 'iron')
  },
  dumper: (s) => {
    s.box(0.4, 0.8, 0, 2.8, 0.9, 1.7, 'amber')
    s.box(-1.4, 0.8, 0, 0.9, 1.5, 1.4, 'amber')
    for (const x of [-1.2, 1.1]) for (const z of [-0.85, 0.85]) s.wheel(x, 0.6, z, 0.6, 0.4, 'iron', 'gold')
  },
  bale: (s) => s.wheel(0, 0.75, 0, 0.75, 1.3, 'wheat', 'thatch', 12),
  logs: (s) => { for (const [x, y] of [[-0.55, 0.3], [0, 0.3], [0.55, 0.3], [-0.28, 0.8], [0.28, 0.8], [0, 1.3]]) s.wheel(x, y, 0, 0.3, 4.6, 'trunk', 'wheat', 8) },
  bench: (s) => {
    for (const z of [-0.18, 0, 0.18]) plank(s, 0, 0.44, z, 1.8, 0.06, 0.15)
    for (const y of [0.62, 0.82]) plank(s, 0, y, -0.3, 1.8, 0.14, 0.05)
    for (const x of [-0.75, 0.75]) { plank(s, x, 0, 0, 0.09, 0.45, 0.5); plank(s, x, 0.45, -0.3, 0.09, 0.55, 0.07) }
  },
  gate: (s) => {
    for (const x of [-1.65, 1.65]) s.box(x, -0.3, 0, 0.24, 1.75, 0.24, 'timber')
    for (const y of [0.25, 0.55, 0.85, 1.12]) s.box(0, y, 0, 3.2, 0.12, 0.07, 'timber')
    s.beam([-1.5, 0.25, 0], [1.5, 1.2, 0], 0.1, 'timber')
  },
  signpost: (s, seed) => {
    s.box(0, -0.4, 0, 0.16, 3.2, 0.16, 'white')
    for (const [y, side] of [[2.35, 1], [1.95, seed > 0.5 ? 1 : -1]] as const) { s.box(side * 0.62, y, 0, 1.2, 0.3, 0.07, 'white'); s.tri([side * 1.22, y, 0], [side * 1.5, y + 0.15, 0], [side * 1.22, y + 0.3, 0], 'white') }
  },
  bus: (s) => {
    for (const x of [-1.5, 1.5]) for (const z of [-0.6, 0.6]) s.box(x, 0, z, 0.12, 2.4, 0.12, 'iron')
    s.box(0, 2.4, 0, 3.6, 0.16, 1.7, 'slate')
    s.box(0, 0.35, -0.6, 2.9, 1.8, 0.05, 'glass')
    s.box(-1.5, 0.35, 0, 0.05, 1.8, 1.1, 'glass')
    s.box(0, 0.45, -0.3, 2.4, 0.08, 0.4, 'timber')
    s.box(2.1, 0, 0.5, 0.08, 2.8, 0.08, 'iron')
    s.box(2.1, 2.3, 0.5, 0.5, 0.5, 0.06, 'red')
  },
  stone: (s) => s.lump(0, -0.2, 0, 1.3, 1.1, 1, 'stone', 0, 0.24),
  lamp: (s) => { s.box(0, -0.2, 0, 0.12, 3.4, 0.12, 'iron'); s.drum(0, 3.2, 0, 0.16, 0.5, 'gold', 'gold', 6, 1.4); s.drum(0, 3.7, 0, 0.32, 0.22, 'iron', 'iron', 6, 0.1) },
  pots: (s) => { for (const [x, r] of [[-0.35, 0.3], [0.45, 0.4]]) s.drum(x, 0, 0, r * 0.72, r * 1.7, 'clay', 'dark', 8, 1.4) },
  terrace: (s) => {
    s.drum(0, 0.72, 0, 0.75, 0.06, 'timber', 'cream', 9)
    s.box(0, 0, 0, 0.09, 2.7, 0.09, 'timber')
    s.drum(0, 2.2, 0, 1.7, 0.65, 'cream', 'cream', 8, 0.03)
    for (let i = 0; i < 4; i += 1) { const a = i * 1.57 + 0.5; const [x, z] = [Math.cos(a) * 1.25, Math.sin(a) * 1.25]; s.box(x, 0.4, z, 0.45, 0.07, 0.45, 'timber'); s.box(x, 0, z, 0.36, 0.4, 0.36, 'iron'); s.box(x + Math.cos(a) * 0.22, 0.46, z + Math.sin(a) * 0.22, 0.4, 0.5, 0.07, 'timber') }
  },
  washing: (s) => {
    for (const x of [-3, 3]) s.box(x, -0.2, 0, 0.1, 2.5, 0.1, 'timber')
    s.beam([-3, 2.2, 0], [3, 2.2, 0], 0.03, 'iron')
    for (const [x, w, h] of [[-2, 1.2, 1.1], [-0.6, 0.9, 1.3], [0.7, 1.3, 1], [2, 0.8, 0.8]]) s.box(x, 2.2 - h, 0, w, h, 0.03, 'white')
  },
  walling: (s, seed) => {
    for (let i = 0; i < 5; i += 1) { const t = (seed * 13 + i * 0.37) % 1; s.lump((i - 2) * 0.01, -0.25, (i - 2) * 0.44, 0.5, 0.75 + t * 0.4, 0.5, 'stone', t * 3, 0.16, 5) }
  },
  rail: (s) => { s.box(0, -0.3, -1, 0.13, 1.4, 0.13, 'timber'); for (const y of [0.4, 0.8]) s.box(0, y, 0, 0.06, 0.13, 2.1, 'timber') },
  turbine: (s, seed) => {
    s.drum(0, -1, 0, 0.55, 24, 'white', 'white', 8, 0.55)
    s.box(0, 22.8, 0.4, 0.8, 0.8, 1.9, 'white')
    for (let i = 0; i < 3; i += 1) { const a = seed * 6 + (i * Math.PI * 2) / 3; s.beam([0, 23.2, 1.5], [Math.cos(a) * 9, 23.2 + Math.sin(a) * 9, 1.5], 0.42, 'white') }
  },
  stack: (s) => { s.drum(0, -1, 0, 1.3, 13, 'clay', 'dark', 9, 0.62) },
  cabin: (s) => {
    s.box(0, -0.6, 0, 5, 3, 3.6, 'timber')
    for (const side of [1, -1] as const) { const q = [[-2.9, 2.2, side * 2.2], [2.9, 2.2, side * 2.2], [2.9, 4.1, 0], [-2.9, 4.1, 0]] as Array<[number, number, number]>; if (side > 0) s.quad(q[0], q[1], q[2], q[3], 'slate', true); else s.quad(q[1], q[0], q[3], q[2], 'slate', true) }
    for (const x of [2.5, -2.5]) { if (x > 0) s.tri([x, 2.4, 1.8], [x, 2.4, -1.8], [x, 4, 0], 'timber'); else s.tri([x, 2.4, -1.8], [x, 2.4, 1.8], [x, 4, 0], 'timber') }
    s.box(0, 0, 1.82, 1.2, 2, 0.08, 'door')
    s.box(1.6, 1, 1.82, 0.9, 0.8, 0.08, 'glass')
  },
  trough: (s) => { s.box(0, 0, 0, 2.2, 0.55, 0.75, 'stone', 'glass') },
  beehive: (s) => { s.box(0, 0.2, 0, 0.6, 0.9, 0.6, 'white'); s.box(0, 1.1, 0, 0.75, 0.12, 0.75, 'slate') },
  pallet: (s) => { s.box(0, 0, 0, 1.2, 0.14, 1.2, 'timber'); s.box(0, 0.14, 0, 1.1, 0.85, 1.1, 'clay') },
  bicycle: (s) => {
    for (const x of [-0.52, 0.52]) s.wheel(x, 0.34, 0, 0.34, 0.05, 'iron', 'glass', 12)
    for (const [a, b] of [[[-0.52, 0.34], [-0.1, 0.36]], [[-0.1, 0.36], [0.36, 0.82]], [[-0.52, 0.34], [-0.2, 0.84]], [[-0.2, 0.84], [0.36, 0.82]], [[0.36, 0.98], [0.52, 0.34]], [[-0.1, 0.36], [-0.22, 0.95]]]) s.beam([a[0], a[1], 0], [b[0], b[1], 0], 0.05, 'red')
    s.box(-0.22, 0.95, 0, 0.26, 0.06, 0.14, 'iron')
    s.box(0.36, 0.98, 0, 0.06, 0.05, 0.5, 'iron')
  },
}

export const furnish = (s: Solid, props: Map<Prop, Stand[]>) => {
  for (const [kind, stands] of props) {
    const make = MAKERS[kind]
    if (make) for (const stand of stands) { s.at(stand.x, stand.y, stand.z, stand.yaw, stand.size ?? 1); make(s, stand.seed ?? 0.5) }
  }
}

export const van = (s: Solid) => {
  s.box(-0.5, 0.45, 0, 3.6, 1.75, 1.9, 'white')
  s.box(1.75, 0.45, 0, 0.95, 0.85, 1.85, 'white')
  s.quad([1.3, 1.3, 0.93], [2.2, 1.3, 0.93], [1.3, 2.15, 0.88], [1.3, 2.15, 0.88], 'glass')
  s.quad([2.2, 1.3, -0.93], [1.3, 1.3, -0.93], [1.3, 2.15, -0.88], [1.3, 2.15, -0.88], 'glass')
  s.quad([2.22, 1.3, 0.9], [2.22, 1.3, -0.9], [1.3, 2.18, -0.86], [1.3, 2.18, 0.86], 'glass')
  s.box(-2.32, 1.25, 0, 0.05, 0.7, 1.5, 'glass')
  for (const z of [-0.85, 0.85]) s.box(-2.32, 0.75, z, 0.06, 0.4, 0.16, 'red')
  s.box(-2.33, 0.62, 0, 0.05, 0.16, 0.6, 'gold')
  for (const x of [-1.5, 1.45]) for (const z of [-0.9, 0.9]) s.wheel(x, 0.38, z, 0.38, 0.2, 'iron', 'cream', 12)
}
