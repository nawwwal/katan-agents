import type { Home } from '../village/plots'
import { FOOTPRINT } from '../village/plots'
import { noise2, seeded } from '../village/noise'
import type { PaintName } from './paints'
import type { P3, Solid } from './solid'

const pane = (s: Solid, at: (u: number, v: number, out: number) => P3, u: number, v: number, wide: number, high: number, bars: [number, number], frame: PaintName = 'cream', edge = 0.14) => {
  const flat = (u0: number, v0: number, u1: number, v1: number, out: number, paint: PaintName) => s.quad(at(u0, v0, out), at(u1, v0, out), at(u1, v1, out), at(u0, v1, out), paint)
  const [l, r, b, t] = [u - wide / 2, u + wide / 2, v, v + high]
  const out = 0.09
  flat(l, b, r, t, 0.02, 'glass')
  const bar = (u0: number, v0: number, u1: number, v1: number, deep = out) => {
    flat(u0, v0, u1, v1, deep, frame)
    s.quad(at(u0, v1, deep), at(u1, v1, deep), at(u1, v1, 0), at(u0, v1, 0), frame)
    s.quad(at(u0, v0, 0), at(u1, v0, 0), at(u1, v0, deep), at(u0, v0, deep), frame)
    s.quad(at(u1, v0, deep), at(u1, v0, 0), at(u1, v1, 0), at(u1, v1, deep), frame)
    s.quad(at(u0, v0, 0), at(u0, v0, deep), at(u0, v1, deep), at(u0, v1, 0), frame)
  }
  bar(l - edge, b - edge, r + edge, b, 0.18)
  bar(l - edge, t, r + edge, t + edge)
  bar(l - edge, b, l, t)
  bar(r, b, r + edge, t)
  for (let i = 1; i < bars[0]; i += 1) { const x = l + (wide * i) / bars[0]; bar(x - 0.03, b, x + 0.03, t, 0.06) }
  for (let i = 1; i < bars[1]; i += 1) { const y = b + (high * i) / bars[1]; bar(l, y - 0.03, r, y + 0.03, 0.05) }
}

const front = (z: number, x = 0) => (u: number, v: number, out: number): P3 => [x + u, v, z + out]
const back = (z: number) => (u: number, v: number, out: number): P3 => [-u, v, z - out]
const right = (x: number) => (u: number, v: number, out: number): P3 => [x + out, v, -u]
const left = (x: number) => (u: number, v: number, out: number): P3 => [x - out, v, u]

const chimney = (s: Solid, x: number, z: number, from: number, to: number, seed: number) => {
  s.box(x, from, z, 0.95, to - from, 0.8, 'cream')
  s.box(x, to - 0.32, z, 1.14, 0.22, 0.98, 'cream')
  const pots = seed > 0.5 ? [-0.24, 0.24] : [0]
  for (const off of pots) s.drum(x + off, to, z, 0.17, 0.55, 'clay', 'dark', 7, 0.8)
}

export const roofOf = (kind: Home['kind'], seed: number) => {
  if (kind === 'hall') return { eave: 3.6, ridge: 8.2, over: 0.7, gable: 0.5, thick: 0.5, sag: 0.2 }
  const roll = seeded(`roof/${seed}`)
  return { eave: 2.75 + roll() * 0.45, ridge: 5.7 + roll() * 0.7 - (kind === 'small' ? 0.6 : 0), over: 0.55, gable: 0.45, thick: 0.42, sag: 0.16 }
}

export const chimneyOf = ({ kind, seed }: Home) => ({ x: (seeded(`flue/${seed}`)() < 0.5 ? -1 : 1) * (FOOTPRINT[kind].length / 2 - 0.75), y: roofOf(kind, seed).ridge + 2.3 })

type Roof = { long: number; wide: number; eave: number; ridge: number; over: number; gable: number; thick: number; sag: number; seed: number; paint: PaintName }

const thatch = (s: Solid, { long, wide, eave, ridge, over, gable, thick, sag, seed, paint }: Roof) => {
  const [across, down] = [14, 7]
  const reach = wide / 2 + over
  const fall = (ridge - eave) / (wide / 2)
  const top = (i: number, j: number, side: 1 | -1): P3 => {
    const [u, v] = [(i / across) * 2 - 1, j / down]
    const x = u * (long / 2 + gable)
    const bend = (noise2(i * 0.45 + seed * 50, j * 0.5 + side * 7) - 0.5) * 0.3
    const lip = (noise2(i * 1.3 + seed * 90, side * 3) - 0.5) * 0.3
    const z = v * (reach + lip * v * v)
    const drop = z * fall
    const swell = Math.sin(v * Math.PI) * 0.16
    return [x, ridge + thick - drop - sag * (1 - u * u) * (1 - v) + swell + bend * v * (1 - v) * 2, side * z]
  }
  for (const side of [1, -1] as const) for (let i = 0; i < across; i += 1) {
    for (let j = 0; j < down; j += 1) {
      const [a, b, c, d] = [top(i, j + 1, side), top(i + 1, j + 1, side), top(i + 1, j, side), top(i, j, side)]
      if (side > 0) s.quad(a, b, c, d, paint, true)
      else s.quad(b, a, d, c, paint, true)
    }
    const [a, b] = [top(i, down, side), top(i + 1, down, side)]
    const under = (p: P3): P3 => [p[0], p[1] - thick * 0.95, p[2] - side * 0.12]
    if (side > 0) s.quad(under(a), under(b), b, a, paint, true)
    else s.quad(under(b), under(a), a, b, paint, true)
    const inner = (p: P3): P3 => [p[0], eave - 0.05, side * (wide / 2 - 0.05)]
    if (side > 0) s.quad(inner(a), inner(b), under(b), under(a), 'dark')
    else s.quad(inner(b), inner(a), under(a), under(b), 'dark')
  }
  for (const end of [0, across]) for (const side of [1, -1] as const) for (let j = 0; j < down; j += 1) {
    const [a, b] = [top(end, j, side), top(end, j + 1, side)]
    const low = (p: P3): P3 => [p[0], p[1] - thick * 1.05, p[2]]
    if ((end === 0) === (side > 0)) s.quad(low(a), low(b), b, a, paint)
    else s.quad(low(b), low(a), a, b, paint)
    const wall = (p: P3): P3 => [Math.sign(p[0]) * long / 2, p[1] - thick * 1.05, p[2]]
    if ((end === 0) === (side > 0)) s.quad(wall(a), wall(b), low(b), low(a), 'dark')
    else s.quad(wall(b), wall(a), low(a), low(b), 'dark')
  }
  const cap = (u: number, side: number): P3 => { const p = top(((u + 1) / 2) * across, 0, 1); return [p[0], p[1] + 0.12 - Math.abs(side) * 0.55 * fall, side * 0.55] }
  for (let i = 0; i < across; i += 1) {
    const [u, w] = [(i / across) * 2 - 1, ((i + 1) / across) * 2 - 1]
    s.quad(cap(u, 1), cap(w, 1), cap(w, 0), cap(u, 0), paint)
    s.quad(cap(w, -1), cap(u, -1), cap(u, 0), cap(w, 0), paint)
  }
}

const shell = (s: Solid, long: number, wide: number, eave: number, ridge: number, deep: number, wall: PaintName) => {
  const [x, z] = [long / 2, wide / 2]
  s.quad([-x, -deep, z], [x, -deep, z], [x, eave, z], [-x, eave, z], wall, true)
  s.quad([x, -deep, -z], [-x, -deep, -z], [-x, eave, -z], [x, eave, -z], wall, true)
  for (const side of [1, -1]) {
    const e = side * x
    s.quad([e, -deep, side * z], [e, -deep, -side * z], [e, eave, -side * z], [e, eave, side * z], wall, true)
    s.tri([e, eave, side * z], [e, eave, -side * z], [e, ridge, 0], wall, true)
  }
}

const doorway = (s: Solid, x: number, z: number, canopy: boolean) => {
  s.box(x, 0, z + 0.03, 1.34, 2.24, 0.16, 'cream')
  s.box(x, 0.06, z + 0.09, 1.0, 2.02, 0.12, 'door')
  s.box(x + 0.34, 1.0, z + 0.17, 0.08, 0.14, 0.06, 'gold')
  s.box(x, -0.5, z + 0.5, 1.6, 0.56, 0.8, 'stone')
  if (!canopy) return
  s.quad([x - 1, 2.35, z + 0.95], [x + 1, 2.35, z + 0.95], [x + 1, 2.95, z], [x - 1, 2.95, z], 'thatch', true)
  s.quad([x - 1, 2.2, z + 0.95], [x + 1, 2.2, z + 0.95], [x + 1, 2.35, z + 0.95], [x - 1, 2.35, z + 0.95], 'thatch')
}

const cottage = (s: Solid, home: Home, small: boolean) => {
  const roll = seeded(`house/${home.seed}`)
  const { length: long, width: wide } = FOOTPRINT[home.kind]
  const roof = roofOf(home.kind, home.seed)
  const { eave, ridge } = roof
  const wall = home.color
  shell(s, long, wide, eave, ridge, 1.8, wall)
  s.box(0, -1.8, 0, long + 0.16, 2.05, wide + 0.16, 'stone')
  thatch(s, { long, wide, ...roof, seed: home.seed, paint: 'thatch' })
  const at = front(wide / 2)
  const door = (roll() - 0.5) * long * 0.24
  doorway(s, door, wide / 2, roll() < 0.6)
  const slots = small ? [-0.32, 0.32] : [-0.38, -0.19, 0.19, 0.38]
  for (const slot of slots) if (Math.abs(slot * long - door) > 1.5) pane(s, at, slot * long, 0.95, 1.05, 1.15, [2, 2])
  for (const slot of slots) if (roll() < 0.7) pane(s, back(wide / 2), slot * long, 0.95, 1.05, 1.15, [2, 2])
  for (const side of [right(long / 2), left(long / 2)]) {
    if (roll() < 0.75) pane(s, side, (roll() - 0.5) * 1.2, 0.95, 1.1, 1.2, [2, 2])
    pane(s, side, 0, eave + 0.35, 0.95, 1.15, [2, 2])
  }
  const lights = small ? [0] : [-0.26, 0.26]
  for (const slot of lights) {
    const x = slot * long
    const z = wide / 2 - 0.35
    const [low, high] = [eave - 0.2, eave + 1.35]
    s.box(x, low, z - 0.75, 1.7, high - low, 1.5, wall)
    pane(s, front(z), x, low + 0.42, 1.0, 0.95, [2, 2])
    const [cx, top] = [1.15, high + 0.62]
    s.quad([x - cx, high - 0.12, z + 0.35], [x, top, z + 0.35], [x, top + 0.1, z - 2.2], [x - cx, high + 0.1, z - 2.2], 'thatch', true)
    s.quad([x, top, z + 0.35], [x + cx, high - 0.12, z + 0.35], [x + cx, high + 0.1, z - 2.2], [x, top + 0.1, z - 2.2], 'thatch', true)
    s.tri([x - 0.85, high, z], [x + 0.85, high, z], [x, top - 0.15, z], wall)
    for (const side of [-1, 1]) s.beam([x + side * cx, high - 0.2, z + 0.36], [x, top - 0.08, z + 0.36], 0.2, 'thatch')
  }
  const stack = chimneyOf(home).x
  chimney(s, stack, 0, eave, ridge + 1.75, roll())
  if (!small && roll() < 0.5) chimney(s, -stack * 0.4, 0.1, ridge - 1, ridge + 1.4, roll())
}

const barn = (s: Solid, home: Home) => {
  const roll = seeded(`house/${home.seed}`)
  const { length: long, width: wide } = FOOTPRINT[home.kind]
  const [eave, ridge] = [3.2, 6.6 + roll() * 0.5]
  shell(s, long, wide, eave, ridge, 1.8, roll() < 0.5 ? 'timber' : 'slate')
  s.box(0, -1.8, 0, long + 0.1, 1.95, wide + 0.1, 'stone')
  const [x, z] = [long / 2 + 0.35, wide / 2 + 0.3]
  const low = eave - (0.3 * (ridge - eave)) / (wide / 2)
  for (const side of [1, -1]) {
    const [a, b, c, d]: P3[] = [[-x, low + 0.14, side * z], [x, low + 0.14, side * z], [x, ridge + 0.14, 0], [-x, ridge + 0.14, 0]]
    if (side > 0) s.quad(a, b, c, d, 'slate', true)
    else s.quad(b, a, d, c, 'slate', true)
    s.beam([-x, low, side * z], [x, low, side * z], 0.2, 'timber')
  }
  for (const end of [1, -1]) {
    const e = end * (long / 2 + 0.04)
    const [gz, gh] = [wide / 2 - 0.35, eave - 0.15]
    const flip = (p: P3): P3 => [p[0], p[1], p[2] * end]
    s.quad(flip([e, 0.1, gz]), flip([e, 0.1, -gz]), flip([e, gh, -gz]), flip([e, gh, gz]), 'glass')
    s.tri(flip([e, gh, gz]), flip([e, gh, -gz]), flip([e, ridge - 0.5, 0]), 'glass')
    const f = e + end * 0.1
    for (const side of [1, -1]) {
      s.beam([f, 0, side * (wide / 2 - 0.15)], [f, eave, side * (wide / 2 - 0.15)], 0.3, 'timber')
      s.beam([f + end * 0.25, low, side * z], [f + end * 0.25, ridge + 0.05, 0], 0.34, 'timber')
      s.beam([f, 0, side * wide * 0.17], [f, ridge - 0.5 - (ridge - eave) * 0.36, side * wide * 0.17], 0.13, 'timber')
    }
    s.beam([f, gh, wide / 2 - 0.2], [f, gh, -wide / 2 + 0.2], 0.22, 'timber')
  }
  for (const slot of [-0.28, 0, 0.28]) if (roll() < 0.8) pane(s, front(wide / 2), slot * long, 0.3, 1.5, 2.1, [2, 1], 'timber', 0.1)
  for (const slot of [-0.25, 0.25]) pane(s, back(wide / 2), slot * long, 1, 1.4, 1.2, [2, 1], 'timber', 0.1)
}

const hall = (s: Solid, home: Home) => {
  const { length: long, width: wide } = FOOTPRINT.hall
  const roof = roofOf('hall', home.seed)
  const { eave, ridge } = roof
  shell(s, long, wide, eave, ridge, 1.8, home.color)
  s.box(0, -1.8, 0, long + 0.2, 2.1, wide + 0.2, 'stone')
  thatch(s, { long, wide, ...roof, seed: home.seed, paint: 'thatch' })
  doorway(s, 0, wide / 2, true)
  for (const slot of [-0.4, -0.27, -0.14, 0.14, 0.27, 0.4]) { pane(s, front(wide / 2), slot * long, 0.7, 1.3, 2.1, [2, 3]); pane(s, back(wide / 2), slot * long, 0.7, 1.3, 2.1, [2, 3]) }
  for (const side of [right(long / 2), left(long / 2)]) { pane(s, side, -1.7, 0.8, 1.2, 1.9, [2, 3]); pane(s, side, 1.7, 0.8, 1.2, 1.9, [2, 3]); pane(s, side, 0, 4, 1.4, 1.9, [2, 3]) }
  s.box(0, ridge, 0, 1.3, 1.5, 1.3, 'cream')
  s.drum(0, ridge + 1.5, 0, 1.15, 1.7, 'slate', 'slate', 4, 0.01)
}

const church = (s: Solid, home: Home) => {
  s.box(0, -1.8, 0, 5, 15.4, 5, home.color)
  s.box(0, -1.8, 0, 5.3, 2.3, 5.3, 'stone')
  s.box(0, 8.2, 0, 5.25, 0.35, 5.25, 'cream')
  s.box(0, 13.4, 0, 5.5, 0.45, 5.5, 'cream')
  for (const turn of [front(2.5), back(2.5), right(2.5), left(2.5)]) {
    pane(s, turn, 0, 9.6, 1.2, 2.5, [2, 4])
    pane(s, turn, 0, 4.4, 0.9, 2, [2, 3])
  }
  doorway(s, 0, 2.5, false)
  s.drum(0, 13.85, 0, 3.7, 8, 'slate', 'slate', 4, 0.01)
  s.beam([0, 21.6, 0], [0, 23.2, 0], 0.12, 'gold')
  shell(s, 0.01, 0.01, 0, 0, 0, 'cream')
}

export const raise = (s: Solid, homes: Home[]) => {
  for (const home of homes) {
    s.at(home.x, home.y, home.z, home.yaw, home.scale)
    if (home.kind === 'barn') barn(s, home)
    else if (home.kind === 'hall') hall(s, home)
    else if (home.kind === 'church') church(s, home)
    else cottage(s, home, home.kind === 'small')
  }
}
