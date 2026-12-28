import { ISLE, LANE, type Eye, type Vec } from './space'

export type Key = { t: number; at: Vec; yaw?: number; pitch?: number; roll?: number }

const curve = (times: number[], values: number[]) => {
  const n = times.length
  const slope = Array.from({ length: n }, () => 0)
  const c = Array.from({ length: n }, () => 0)
  const d = Array.from({ length: n }, () => 0)
  for (let i = 1; i < n - 1; i += 1) {
    const [before, after] = [times[i] - times[i - 1], times[i + 1] - times[i]]
    const right = 3 * ((after * (values[i] - values[i - 1])) / before + (before * (values[i + 1] - values[i])) / after)
    const main = 2 * (before + after) - after * c[i - 1]
    c[i] = before / main
    d[i] = (right - after * d[i - 1]) / main
  }
  for (let i = n - 2; i > 0; i -= 1) slope[i] = d[i] - c[i] * slope[i + 1]
  return (t: number) => {
    const at = Math.min(times[n - 1], Math.max(times[0], t))
    let i = 0
    while (i < n - 2 && at > times[i + 1]) i += 1
    const wide = times[i + 1] - times[i]
    const u = (at - times[i]) / wide
    const [p, q] = [values[i], values[i + 1]]
    return p * (1 + 2 * u) * (1 - u) ** 2 + slope[i] * wide * u * (1 - u) ** 2 + q * u * u * (3 - 2 * u) + slope[i + 1] * wide * u * u * (u - 1)
  }
}

export const flight = (keys: Key[], lens: typeof LANE) => {
  const times = keys.map((key) => key.t)
  const along = (read: (key: Key) => number) => curve(times, keys.map(read))
  const [x, y, z] = [0, 1, 2].map((i) => along((key) => key.at[i]))
  const yaw = along((key) => key.yaw ?? 0)
  const pitch = along((key) => key.pitch ?? 0)
  const roll = along((key) => key.roll ?? 0)
  return (t: number): Eye => ({ at: [x(t), y(t), z(t)], yaw: yaw(t), pitch: pitch(t), roll: roll(t), lens })
}

export const TEAR = { from: 1.85, to: 2.5 }
export const LAND = 5.7
export const LANE_START = TEAR.from

export const isleSpot = (x: number, y: number): Vec => {
  const z = 122 + ((740 - y) / 640) * 133
  return [((x - 768) / 1400) * z, (-(y - 113) / 1400) * z, z]
}

export const overSea = (x: number, y: number) => {
  const goal = isleSpot(x, y)
  const lean = Math.max(-0.2, Math.min(0.2, goal[0] / 260))
  return flight([
    { t: 0, at: [0, 0, 0] },
    { t: 0.38, at: [0, 0.9, 1.6], pitch: 0.012, roll: -lean * 0.3 },
    { t: 0.98, at: [goal[0] * 0.08, -7, 26], pitch: -0.2, roll: -lean * 1.4, yaw: lean * 0.5 },
    { t: 1.6, at: [goal[0] * 0.4, -38, 80], pitch: -0.12, roll: -lean * 0.8, yaw: lean * 0.7 },
    { t: 2.5, at: [goal[0] * 0.97, goal[1] + 7, goal[2] - 12], pitch: 0.12, roll: lean, yaw: lean * 0.3 },
  ], ISLE)
}

export const intoLane = flight([
  { t: LANE_START, at: [-9, 4.6, -58], yaw: 0.16, pitch: -0.13, roll: 0.16 },
  { t: 2.75, at: [-5.2, 1.95, -34], yaw: 0.1, pitch: -0.02, roll: -0.13 },
  { t: 3.45, at: [-2.4, 1.9, -16.5], yaw: 0.06, pitch: 0, roll: 0.05 },
  { t: 4.0, at: [-0.55, 2.75, -6.6], yaw: 0.01, pitch: -0.08, roll: 0.07 },
  { t: 4.65, at: [0.1, 1.7, -1.5], yaw: -0.02, pitch: 0.01, roll: -0.025 },
  { t: 5.2, at: [0.02, 1.24, 0.1], yaw: 0, pitch: 0.004, roll: 0.006 },
  { t: LAND, at: [0, 1.3, 0] },
], LANE)

export const downLane = flight([
  { t: 0, at: [0, 1.3, 0] },
  { t: 0.22, at: [0.35, 1.38, 3.1], roll: -0.012, yaw: 0.02 },
  { t: 0.55, at: [0.5, 1.45, 7.8], roll: 0.012, yaw: 0.02 },
  { t: 0.8, at: [0.75, 1.5, 11.6], roll: 0.02, yaw: 0.09 },
  { t: 1, at: [1.15, 1.5, 14.2], yaw: 0.17 },
], LANE)

export const STATIONS = {
  field: intoLane(2.95),
  hedge: intoLane(3.6),
  gate: intoLane(4.02),
  brake: intoLane(4.62),
  start: downLane(0.27),
  bend: downLane(0.41),
  middle: downLane(0.55),
  stop: downLane(1),
}
export type Station = keyof typeof STATIONS
