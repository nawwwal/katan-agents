import { createFoliage } from './foliage'
import type { Root } from '../village/plots'
import type { PaintName } from './paints'
import { createSolid, type Solid } from './solid'

type Part = { solid?: (s: Solid) => void; strokes?: (f: ReturnType<typeof createFoliage>) => void }
const cloth = (paint: PaintName, wide: number, high: number): Part => ({ solid: (s) => s.box(0, -high, 0, wide, high, 0.03, paint) })
const hull = (s: Solid) => {
  const ring = (x: number, half: number, y: number): [[number, number, number], [number, number, number]] => [[x, y, half], [x, y, -half]]
  const top = [ring(-2.6, 0.75, 0.75), ring(-0.6, 1.05, 0.65), ring(1.4, 0.8, 0.75), ring(3.1, 0.04, 1.05)]
  const keel = [ring(-2.4, 0.5, -0.3), ring(-0.6, 0.6, -0.35), ring(1.2, 0.4, -0.3), ring(2.6, 0.03, -0.1)]
  for (let i = 0; i < 3; i += 1) {
    s.quad(keel[i][0], keel[i + 1][0], top[i + 1][0], top[i][0], 'timber')
    s.quad(keel[i + 1][1], keel[i][1], top[i][1], top[i + 1][1], 'timber')
    s.quad(top[i][0], top[i + 1][0], top[i + 1][1], top[i][1], 'cream')
  }
  s.quad(keel[0][1], keel[0][0], top[0][0], top[0][1], 'timber')
  s.box(-0.9, 0.7, 0, 1.3, 0.55, 0.9, 'white')
}
const rig = (paint: PaintName): Part => ({
  solid: (s) => {
    hull(s)
    s.beam([0.5, 0.6, 0], [0.5, 7.4, 0], 0.11, 'timber')
    s.beam([0.5, 1.5, 0], [-2.5, 1.6, 0.25], 0.08, 'timber')
    s.quad([0.4, 1.6, 0], [-2.5, 1.7, 0.25], [-1.0, 4.6, 0.42], [0.42, 7.2, 0], paint)
    s.tri([3, 1.2, 0], [0.7, 1.6, 0.12], [0.55, 6.3, 0], paint)
  },
})

const PARTS = {
  fleece: { solid: (s) => { s.lump(0, 0.44, 0, 0.98, 0.56, 0.62, 'white', 0, 0.08, 8) }, strokes: (f) => { f.clump(0.3, [0, 0.74, 0], [0.52, 0.36], 0.3, 26, 'white') } },
  ewe: { solid: (s) => { s.lump(0.2, -0.16, 0, 0.42, 0.3, 0.24, 'dark', 0, 0.05); s.box(0.03, 0.02, 0, 0.07, 0.05, 0.42, 'dark') }, strokes: (f) => { f.clump(0.7, [0.02, 0.1, 0], [0.13, 0.12], 0.14, 6, 'white') } },
  shin: { solid: (s) => s.box(0, -0.46, 0, 0.09, 0.5, 0.09, 'dark') },
  gull: { solid: (s) => { s.beam([-0.34, 0, 0], [0.24, 0.03, 0], 0.16, 'white'); s.beam([0.24, 0.03, 0], [0.42, 0.05, 0], 0.11, 'white'); s.beam([0.42, 0.05, 0], [0.53, 0.02, 0], 0.045, 'gold'); s.tri([-0.3, 0.02, 0.05], [-0.3, 0.02, -0.05], [-0.62, 0.02, 0], 'white') } },
  wing: { solid: (s) => { s.quad([-0.14, 0, 0], [0.16, 0, 0], [0.2, 0.06, 0.55], [-0.06, 0.06, 0.55], 'white'); s.quad([-0.06, 0.06, 0.55], [0.2, 0.06, 0.55], [-0.02, 0, 1.0], [-0.12, 0, 1.0], 'white'); s.tri([-0.12, 0, 1.0], [-0.02, 0, 1.0], [-0.22, -0.02, 1.2], 'dark') } },
  yacht: rig('white'),
  smack: rig('coral'),
  wake: { solid: (s) => { for (const side of [1, -1]) for (let i = 0; i < 4; i += 1) { const [x, z] = [1.6 - i * 2.1, side * (0.7 + i * 0.62)]; s.quad([x, 0.06, z], [x - 1.9, 0.06, z + side * 0.34], [x - 1.7, 0.06, z + side * 0.86], [x - 0.2, 0.06, z + side * 0.4], 'white') } } },
  rotor: { solid: (s) => { for (let i = 0; i < 3; i += 1) { const a = (i * Math.PI * 2) / 3; s.beam([0, 0, 0], [Math.cos(a) * 9, Math.sin(a) * 9, 0], 0.42, 'white') } s.box(0, -0.4, -0.2, 0.8, 0.8, 0.8, 'white') } },
  tracks: { solid: (s) => { for (const z of [-0.85, 0.85]) s.box(0, 0, z, 2.7, 0.7, 0.5, 'iron'); s.box(0, 0.35, 0, 1.4, 0.4, 1.3, 'iron') } },
  cab: { solid: (s) => { s.box(-0.2, 0, 0, 2.2, 0.9, 1.7, 'amber'); s.box(-1.35, 0.1, 0, 0.5, 0.8, 1.6, 'iron'); s.box(-0.7, 0.9, 0.2, 0.8, 0.25, 1, 'iron'); s.box(0.3, 0.9, 0.35, 1.1, 1.3, 0.95, 'glass'); s.box(0.3, 2.2, 0.35, 1.25, 0.12, 1.1, 'amber') } },
  boom: { solid: (s) => { s.beam([0, 0, 0], [1.1, 1.2, 0], 0.34, 'amber'); s.beam([1.1, 1.2, 0], [2.4, 1.3, 0], 0.3, 'amber') } },
  dipper: { solid: (s) => { s.beam([0, 0, 0], [1.9, 0, 0], 0.26, 'amber') } },
  bucket: { solid: (s) => { s.box(0.3, -0.35, 0, 0.7, 0.7, 0.9, 'iron') } },
  tractor: {
    solid: (s) => {
      s.box(0.9, 0.9, 0, 1.9, 0.95, 0.95, 'green')
      s.box(-0.55, 0.75, 0, 1.3, 0.7, 1.2, 'green')
      s.box(-0.6, 1.45, 0, 1.25, 1.35, 1.25, 'glass')
      s.box(-0.6, 2.8, 0, 1.5, 0.14, 1.5, 'green')
      s.beam([1.2, 1.8, 0.3], [1.2, 2.7, 0.3], 0.1, 'iron')
    },
  },
  tyre: { solid: (s) => { s.wheel(0, 0, 0, 0.86, 0.45, 'iron', 'gold', 10); s.box(0, -0.6, 0, 0.16, 1.2, 0.5, 'gold') } },
  puff: { strokes: (f) => { f.clump(0.4, [0, 0, 0], [0.5, 0.42], 0.55, 9, 'white') } },
  sheet: cloth('white', 1.2, 1.1),
  towel: cloth('azure', 0.9, 1.3),
  shirt: cloth('coral', 0.8, 0.85),
} satisfies Record<string, Part>

export type PartName = keyof typeof PARTS | `${'boy' | 'dog' | 'rider' | 'gardener' | 'bike' | 'wheel' | 'crank' | 'pedal'}${number}`
export type Lean = [number, number, number, number]
export type Pose = { part: PartName; at: Float32Array; shade?: boolean; lean?: Lean; rise?: number; root?: Root }

export const buildCast = () => Object.fromEntries(Object.entries(PARTS as Record<string, Part>).map(([name, { solid, strokes }]) => {
  const s = createSolid()
  s.at(0, 0, 0)
  solid?.(s)
  const f = createFoliage()
  strokes?.(f)
  return [name, { solids: s.finish(), strokes: f.finish().strokes }]
})) as Record<string, { solids: Float32Array<ArrayBuffer>; strokes: Float32Array<ArrayBuffer> }>
