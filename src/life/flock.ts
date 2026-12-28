import type { Point } from '../painted/frame'
import { nearness } from '../painted/frame'
import type { Put } from './sprites'

export type Hill = { index: number; at: number[]; wide: number; tall: number }
type Mode = 'graze' | 'look' | 'walk' | 'turn'
type Sheep = { hill: Hill; x: number; y: number; face: number; wide: number; mode: Mode; left: number; head: number; from: Point; to: Point; gone: number; seed: number }

export const BEAT = 1 / 12
const STRIDE = 74
const PLANTED = 0.68
const SIZE = 0.142
const roll = (from: number, to: number) => from + Math.random() * (to - from)
const mix = (a: number, b: number, u: number) => a + (b - a) * u
const soft = (u: number) => { const v = Math.max(0, Math.min(1, u)); return v * v * (3 - 2 * v) }

export const createFlock = (groundAt: (at: Point) => number | undefined) => {
  let flock: Sheep[] = []
  let count = 0
  let pointer: Point | undefined
  const room = (hill: Hill, at: Point, self?: Sheep) => {
    const near = nearness(at.y)
    const clear = [[-24, 5], [24, 5], [-20, -30], [20, -30], [0, 8]].every(([x, y]) => groundAt({ x: at.x + x * near, y: at.y + y * near }) === hill.index)
    const number = [0, 0.33, 0.66].some((back) => { const [x, y] = self ? [mix(at.x, self.x, back), mix(at.y, self.y, back)] : [at.x, at.y]; return Math.hypot((x - hill.at[0]) / 66, (y - 15 * near - hill.at[1]) / 44) < near })
    return clear && !number && !flock.some((other) => other !== self && other.hill === hill && Math.hypot(other.to.x - at.x, (other.to.y - at.y) * 1.8) < 44 * near)
  }
  const settle = (hills: Hill[]) => {
    flock = []
    hills.forEach((hill) => {
      for (let tries = 0, placed = 0; tries < 260 && placed < 4; tries += 1) {
        const at = { x: hill.at[0] + roll(-0.42, 0.42) * hill.wide, y: hill.at[1] + roll(-0.3, 0.5) * hill.tall }
        if (!room(hill, at)) continue
        const face = Math.random() < 0.5 ? 1 : -1
        flock.push({ hill, ...at, from: at, to: at, face, wide: face, mode: 'graze', left: roll(5, 90), head: 0, gone: 0, seed: Math.random() * 100 })
        placed += 1
      }
    })
  }
  const next = (sheep: Sheep) => {
    if (sheep.mode === 'turn') { sheep.mode = 'walk'; sheep.gone = 0; return }
    if (sheep.mode === 'graze' && Math.random() < 0.45) { sheep.mode = 'look'; sheep.left = roll(14, 38); return }
    if (sheep.mode !== 'walk') for (let tries = 0; tries < 14; tries += 1) {
      const way = tries < 8 ? -sheep.face : sheep.face
      const near = nearness(sheep.y)
      const to = { x: sheep.x + way * roll(16, 62) * near, y: sheep.y + roll(-11, 11) * near }
      if (!room(sheep.hill, to, sheep)) continue
      sheep.from = { x: sheep.x, y: sheep.y }
      sheep.to = to
      sheep.gone = 0
      const face = to.x < sheep.x ? 1 : -1
      sheep.mode = face === sheep.face ? 'walk' : 'turn'
      sheep.face = face
      return
    }
    sheep.mode = 'graze'
    sheep.left = roll(34, 120)
  }
  const beat = () => {
    count += 1
    flock.forEach((sheep) => {
      const near = nearness(sheep.y)
      const met = pointer && Math.hypot(pointer.x - sheep.x, pointer.y - sheep.y + 16) < 46 * near
      if (met && sheep.mode === 'graze') { sheep.mode = 'look'; sheep.left = 26 }
      const want = sheep.mode === 'graze' ? 0 : sheep.mode === 'look' ? 1 : 0.74
      sheep.head += (want - sheep.head) * 0.3
      if (sheep.mode === 'walk') {
        const far = Math.hypot(sheep.to.x - sheep.from.x, sheep.to.y - sheep.from.y)
        const unit = SIZE * near
        sheep.gone = Math.min(far, sheep.gone + unit * 7.4 * Math.max(0.35, Math.min(1, soft((sheep.gone + 1) / 5), soft((far - sheep.gone + 1) / 5))))
        const part = far ? sheep.gone / far : 1
        sheep.x = mix(sheep.from.x, sheep.to.x, part)
        sheep.y = mix(sheep.from.y, sheep.to.y, part)
        if (part >= 1) { sheep.from = sheep.to; sheep.mode = 'graze'; sheep.left = roll(34, 130) }
      } else if (sheep.mode === 'turn') {
        sheep.wide += sheep.face * 0.42
        if (sheep.wide * sheep.face >= 1) { sheep.wide = sheep.face; next(sheep) }
      } else if ((sheep.left -= 1) <= 0) next(sheep)
    })
  }

  const draw = (put: Put) => {
    [...flock].sort((a, b) => a.y - b.y).forEach((sheep) => {
      const near = nearness(sheep.y)
      const size = SIZE * near
      const dim = soft(((sheep.x - sheep.hill.at[0]) / sheep.hill.wide - 0.08) / 0.3)
      const tint = [mix(1, 0.7, dim), mix(0.98, 0.6, dim), mix(0.96, 0.92, dim)]
      const far = Math.hypot(sheep.to.x - sheep.from.x, sheep.to.y - sheep.from.y) || 1
      const [ahead, climb] = [Math.abs(sheep.to.x - sheep.from.x) / far, (sheep.to.y - sheep.from.y) / far]
      const gone = sheep.gone / size
      const pace = sheep.mode === 'walk' ? Math.min(1, gone / 26, (far / size - gone) / 26) : 0
      const broad = Math.max(0.55, Math.abs(sheep.wide)) * (Math.sign(sheep.wide) || 1)
      const part = (name: string, [px, py]: number[], [u, v]: number[], turn = 0, long = 1, shade = 1) => {
        const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
        const [a, b, c, d] = [size * broad * cos, size * sin, -size * broad * sin * long, size * cos * long]
        put(name, [a, b, c, d], [sheep.x + size * broad * u - a * px - c * py, sheep.y + size * v - b * px - d * py], [tint[0] * shade, tint[1] * shade, tint[2] * shade, 1])
      }
      const leg = (name: string, pivot: number[], hip: number[], phase: number, shade: number) => {
        const at = gone / STRIDE + phase
        const turn = at - Math.floor(at)
        const swing = turn < PLANTED ? 0 : (turn - PLANTED) / (1 - PLANTED)
        const reach = (soft(swing) - turn + PLANTED / 2) * STRIDE * pace
        const foot = [hip[0] - reach * ahead, reach * climb * 0.6 - Math.sin(swing * Math.PI) * 15 * pace]
        const [dx, dy] = [foot[0] - hip[0], foot[1] - hip[1]]
        part(name, pivot, hip, Math.atan2(-dx, dy), Math.hypot(dx, dy) / 94, shade)
      }
      const bob = Math.sin((gone / STRIDE) * Math.PI * 4) * 2.4 * pace
      const breath = Math.sin(count * 0.16 + sheep.seed) * 0.9
      put('body', [size * sheep.wide * 1.06, 0, size * 0.35, size * 0.2], [sheep.x - size * sheep.wide * 125 + size * 24, sheep.y - size * 15], [0.17, 0.08, 0.4, 0.42], 1, true)
      leg('fore', [18, 7], [-44, -98], 0.75, 0.62)
      leg('hind', [24, 9], [80, -100], 0.5, 0.62)
      part('tail', [6, 14], [108, -172 + bob], Math.sin(count * 1.5) * 0.24 * Number((count + sheep.seed * 9) % 90 < 12))
      leg('fore', [18, 7], [-66, -92], 0.25, 1)
      leg('hind', [24, 9], [62, -94], 0, 1)
      part('body', [118, 82], [0, -146 + bob - breath], bob * 0.004)
      const chew = sheep.mode === 'graze' && sheep.head < 0.2 ? Math.sin(count * 1.25 + sheep.seed) * 0.05 + (Math.sin(count * 0.21 + sheep.seed) > 0.5 ? Math.sin(count * 2.1) * 0.06 : 0) : 0
      part('head', [80, 58], [mix(-98, -92, sheep.head), mix(-74, -192, sheep.head) + bob * 1.4], mix(-0.92, 0.04, sheep.head) + chew + Math.sin((gone / STRIDE) * Math.PI * 2) * 0.05 * pace)
    })
  }
  return { settle, beat, draw, look: (at?: Point) => { pointer = at } }
}
