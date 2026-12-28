import plan from './road.json'
import { sheet, type Mesh } from '../dive/shapes'
import { FRAME, unproject, type Eye, type Lens, type Vec } from '../dive/space'

export const ROAD: Lens = { focal: 1100, horizon: 690 }
export const REST: Eye = { at: [0, 1.5, 0], yaw: 0, pitch: 0, roll: 0, lens: ROAD }
export const SIGN = 6
export const BACK = -24

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const at = (x: number, y: number, z: number) => unproject(x, y, z, ROAD, REST.at)
const bounce = (d: number, long: number) => long - Math.abs((((d % (2 * long)) + 2 * long) % (2 * long)) - long)

const twin = (across: number, along: number, place: (u: number, v: number) => { point: Vec; source: Vec }): Mesh => {
  const shape = sheet(across, along, (u, v) => place(u, v).point)
  return { ...shape, source: sheet(across, along, (u, v) => place(u, v).source).points }
}
const same = (across: number, along: number, place: (u: number, v: number) => Vec): Mesh => twin(across, along, (u, v) => { const point = place(u, v); return { point, source: point } })
const card = (box: number[], z: number) => same(2, 2, (u, v) => at(box[0] + u * box[4], box[1] + box[5] - v * box[5], z))

const FLANK = { a: -1.974, b: -0.1237 }
export const flank = (x: number) => FLANK.a / ((x - FRAME.wide / 2) / ROAD.focal - FLANK.b)

const NEAR = 5
const LOOP = 9
export const CORNER = 12.9
const dog = plan.dog.frame
const LEFT = { x: -9, z: CORNER, to: [2.4, 19.6], long: Math.hypot(11.4, 6.7) }
const RIGHT = { near: [3.45, 4.94], far: [2.6, 18.6], long: 13.66 }

export const roadShapes = (pieces: Record<string, number[]>) => ({
  far: sheet(1, 1, (u, v) => at(mix(-3000, 4536, u), mix(3400, -2600, v), 900)),
  road: twin(24, 92, (u, v) => {
    const z = mix(BACK, 22, v)
    const edge = z > LEFT.z ? LEFT.x + (z - LEFT.z) * 1.7 : LEFT.x + 2.6 * (1 - Math.exp((z - LEFT.z) / 9))
    const x = mix(edge - 1, 26, u)
    return { point: [x, 0, z], source: [x, 0, z >= NEAR ? z : NEAR + bounce(NEAR - z, LOOP)] }
  }),
  left: twin(120, 14, (u, v) => {
    const d = mix(-44, LEFT.long + 0.6, u)
    const h = mix(-0.8, 9, v)
    const along = (k: number): Vec => [LEFT.x + ((LEFT.to[0] - LEFT.x) * k) / LEFT.long, h, LEFT.z + ((LEFT.to[1] - LEFT.z) * k) / LEFT.long]
    if (d >= 0) return { point: along(d), source: along(d) }
    const run = -d
    return { point: [LEFT.x + 2.6 * (1 - Math.exp(-run / 9)), h * (0.5 + 0.5 * Math.exp(-run / 5)), LEFT.z - run], source: along(bounce(run, LEFT.long * 0.92)) }
  }),
  right: twin(150, 24, (u, v) => {
    const d = mix(-30, RIGHT.long, u)
    const h = mix(-0.8, 6, v)
    const along = (k: number): Vec => [mix(RIGHT.near[0], RIGHT.far[0], k / RIGHT.long) + 0.7 * h, h, mix(RIGHT.near[1], RIGHT.far[1], k / RIGHT.long)]
    const rim = Math.max(0, 0.93 * h + 0.02)
    const point: Vec = d >= 0 ? along(d) : [RIGHT.near[0] - 0.008 * d + 0.7 * h, h, RIGHT.near[1] + d]
    return { point, source: d >= rim ? along(d) : along(rim + bounce(rim - d, 3)) }
  }),
  post: card(pieces.post, SIGN + 0.05),
  upper: card(pieces.upper, SIGN),
  lower: card(pieces.lower, SIGN),
  dog: same(10, 8, (u, v) => { const x = dog[0] + 4 + u * (dog[2] - 8); return at(x, dog[1] + dog[3] - 4 - v * (dog[3] - 8), flank(x)) }),
  truck: same(56, 4, (u, v) => { const x = mix(-90, 412, u); return at(x, 1070 - v * 1070, flank(x)) }),
})
export type RoadName = keyof ReturnType<typeof roadShapes>
