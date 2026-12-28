import { FLAP } from '../life/sky'
import { cutout, type Put } from '../life/sprites'
import type { Vec } from '../dive/space'
import { spotOf } from './frame'

export const breeze = (clock: number) => {
  const swell = Math.sin(clock * 0.62) * 0.5 + Math.sin(clock * 0.27 + 1.3) * 0.5
  return Math.min(1, Math.max(0, 0.34 + swell * 0.62))
}

const FAST = [0, 3, 6, 1, 2, 1, 6, 0]
const SOFT = [4, 5, 4, 0, 3, 5, 0, 4]
export const dogAt = (clock: number, rush: number) => {
  const force = Math.max(rush, breeze(clock))
  if (clock > 1 && (clock * 0.37) % 1 < 0.06) return 7
  return force > 0.42 ? FAST[Math.floor(clock * (rush > 0.4 ? 12 : 8)) % 8] : SOFT[Math.floor(clock * 6) % 8]
}

const roll = (i: number, k: number) => { const s = Math.sin(i * 41.3 + k * 289.1) * 43758.547; return s - Math.floor(s) }
const page = (view: Float32Array, at: Vec): [number, number] => { const [u, v] = spotOf(view, at); return [u * 1536, v * 1024] }
const yonder = (x: number, y: number): Vec => [((x - 768) / 1100) * 900, 1.5 + ((690 - y) / 1100) * 900, 900]

export const drawSkies = (put: Put, view: Float32Array, clock: number, live: number) => {
  for (let i = 0; i < 6; i += 1) {
    const u = (clock * (0.021 + roll(i, 1) * 0.012) + roll(i, 2)) % 1
    const size = 0.15 + roll(i, 3) * 0.2
    const beat = Math.floor(clock * 12) + i * 3
    const pose = Math.sin(clock * 0.8 + i * 2.2) > -0.2 ? FLAP[beat % FLAP.length] : 2
    const [px, py] = cutout(`beak${pose}`)
    const [x, y] = page(view, yonder(260 + u * 1080, 262 - roll(i, 4) * 96 - Math.sin(u * Math.PI) * 74 + Math.sin(clock * 0.7 + i) * 9))
    const tip = Math.sin(clock * 0.5 + i) * 0.16
    put(`gull${pose}`, [Math.cos(tip) * size, Math.sin(tip) * size, -Math.sin(tip) * size, Math.cos(tip) * size], [x - size * px, y - size * py], [1, 1, 1, Math.min(1, u * 12, (1 - u) * 12) * live], 1, 'clear')
  }
  const CHIMNEYS = [[742, 408], [818, 382], [918, 436], [1050, 420], [1118, 430]]
  CHIMNEYS.forEach(([left, top], index) => {
    for (let i = 0; i < 5; i += 1) {
      const u = (clock * 0.1 + i / 5 + index * 0.37) % 1
      const [, , wide, high] = cutout('body')
      const size = 0.018 + u * 0.075
      const [x, y] = page(view, yonder(left + u * (34 + breeze(clock) * 26), top - u * 46 + Math.sin(u * 6 + index) * 3))
      put('body', [size, 0, 0, size], [x - (wide * size) / 2, y - (high * size) / 2], [1, 0.9, 1, 0.62 * Math.min(1, u * 8) * (1 - u) * live], 1, 'clear')
    }
  })
}

const PETALS = [[0.98, 0.16, 0.24], [1, 0.36, 0.34], [1, 0.62, 0.42], [0.86, 0.1, 0.36], [1, 0.9, 0.62]]
const STEP = 1 / 24
export const drawWind = (put: Put, view: Float32Array, before: Float32Array, clock: number, live: number) => {
  const beat = Math.floor(clock * 12) / 12
  for (let i = 0; i < 52; i += 1) {
    const pace = 0.05 + roll(i, 1) * 0.05
    const cycle = (at: number) => at * pace + roll(i, 2) + (Math.sin(at * 0.62) * 0.05 - Math.sin(at * 0.27 + 1.3) * 0.06) * 0.5
    const spot = (at: number): Vec => {
      const u = cycle(at) - Math.floor(cycle(clock))
      const deep = 2.6 + roll(i, 3) * 9
      return [-deep * 0.95 + u * deep * 2.1, 0.5 + roll(i, 4) * deep * 0.42 + Math.sin(at * 1.1 + i) * 0.2 + Math.sin(u * 7 + i) * 0.16, deep - u * 1.2]
    }
    const now = page(view, spot(clock))
    const was = page(before, spot(clock - STEP))
    const [dx, dy] = [now[0] - was[0], now[1] - was[1]]
    const run = Math.min(150, Math.hypot(dx, dy))
    const near = 1100 / spot(clock)[2]
    const own = near * (0.075 + roll(i, 5) * 0.06)
    const spin = beat * (2 + roll(i, 6) * 3) * (i % 2 ? 1 : -1) + i
    const flip = 0.3 + 0.7 * Math.abs(Math.sin(beat * 3.1 + i))
    const fast = Math.min(1, Math.max(0, (run - 7) / 16))
    const turn = fast > 0.5 ? Math.atan2(dy, dx) : spin
    const [long, wide] = [own + run * fast * 1.5, own * (fast > 0.5 ? 0.4 : 0.8 * flip)]
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
    const u = cycle(clock) % 1
    const [sx, sy] = [(cos * long) / 400, (sin * long) / 400]
    const [tx, ty] = [(-sin * wide) / 20, (cos * wide) / 20]
    put('chalk', [sx, sy, tx, ty], [now[0] - sx * 200 - tx * 10, now[1] - sy * 200 - ty * 10], [...PETALS[i % 5], 0.96 * Math.min(1, u * 14, (1 - u) * 14) * live], 1, 'petal')
  }
  const force = breeze(clock)
  for (let i = 0; i < 9; i += 1) {
    const time = clock * 0.34 + i / 9
    const u = time % 1
    const turn = Math.floor(time) * 9 + i
    const deep = 6 + roll(turn, 1) * 16
    const high = 0.4 + roll(turn, 2) * deep * 0.34
    const [x, y] = page(view, [-deep + u * deep * 2.3, high + Math.sin(u * 3 + turn) * 0.2, deep])
    const long = (1100 / deep) * (1.3 + roll(turn, 3) * 1.6) * Math.sin(u * Math.PI)
    const lean = Math.cos(u * 3 + turn) * 0.05
    const thin = (0.5 + 0.7 * roll(turn, 4)) * Math.min(1.4, 9 / deep)
    put('chalk', [(Math.cos(lean) * long) / 400, (Math.sin(lean) * long) / 400, 0, thin], [x, y], [1, 0.93, 0.76, Math.max(0, force - 0.3) * 0.7 * Math.sin(u * Math.PI) * live], 1, true)
  }
}
