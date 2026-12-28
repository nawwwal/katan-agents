import type { Glimpse } from './engine'
import { downLane, intoLane, LAND, LANE_START, overSea, TEAR } from './path'
import { axes, type Eye } from './space'

const ease = (from: number, to: number, t: number) => { const c = Math.min(1, Math.max(0, (t - from) / (to - from))); return c * c * (3 - 2 * c) }
const STEP = 1 / 240

const drift = (path: (t: number) => Eye, t: number, high: number) => {
  const eye = path(t)
  const [before, after] = [path(t - STEP).at, path(t + STEP).at]
  const pace = [0, 1, 2].map((i) => (after[i] - before[i]) / (2 * STEP))
  const speed = Math.hypot(pace[0], pace[1], pace[2])
  const { ahead, right, up } = axes(eye)
  const along = (axis: number[]) => axis[0] * pace[0] + axis[1] * pace[1] + axis[2] * pace[2]
  const forward = Math.max(speed * 0.35, along(ahead))
  const level = 1 - eye.lens.horizon / 1024
  const heart: [number, number] = speed < 0.01 ? [0.5, level] : [
    Math.min(1.1, Math.max(-0.1, 0.5 + (along(right) / forward) * (eye.lens.focal / 1536))),
    Math.min(1.1, Math.max(-0.1, level + (along(up) / forward) * (eye.lens.focal / 1024))),
  ]
  return { heart, rush: ease(0.12, 1, speed / high) }
}

export const DIVE_LENGTH = LAND
export const shotAt = (t: number, [x, y]: [number, number]): Glimpse => {
  const over = overSea(x, y)
  const early = t < TEAR.to
  const late = t >= LANE_START
  const { heart, rush } = early && t < (TEAR.from + TEAR.to) / 2 ? drift(over, t, 95) : drift(intoLane, t, 34)
  const [from, to, spare, turn] = t < 3.5 ? ['field', 'hedge', 'gate', ease(2.95, 3.45, t)] as const
    : t < 3.98 ? ['hedge', 'gate', 'brake', ease(3.55, 3.93, t)] as const
    : t < 4.5 ? ['gate', 'brake', 'hedge', ease(3.99, 4.32, t)] as const
    : ['brake', 'land', 'gate', ease(4.62, 5.02, t)] as const
  return {
    isle: early ? over(t) : undefined,
    lane: late ? intoLane(t) : undefined,
    tear: (t - TEAR.from) / (TEAR.to - TEAR.from),
    heart, rush: rush * (t < TEAR.to ? 0.9 : 0.7),
    from, to, spare, turn,
    beat: t, alive: 1 - ease(LAND - 0.35, LAND, t),
  }
}

export const strollAt = (s: number, since: number, pace: number): Glimpse => {
  const eye = downLane(s)
  const [from, to, spare, turn] = s < 0.28 ? ['land', 'start', 'bend', ease(0.02, 0.17, s)] as const
    : s < 0.42 ? ['start', 'bend', 'middle', ease(0.29, 0.38, s)] as const
    : s < 0.62 ? ['bend', 'middle', 'stop', ease(0.43, 0.53, s)] as const
    : ['middle', 'stop', 'bend', ease(0.64, 0.94, s)] as const
  return {
    lane: eye, from, to, spare, turn, heart: [0.5, 0.45], rush: ease(5, 20, pace) * 0.4,
    beat: LAND + since, alive: ease(0, 0.4, since),
  }
}
