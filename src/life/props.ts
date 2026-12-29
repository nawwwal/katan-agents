import { nearness } from '../painted/frame'
import art from './art.json'
import digs from './digs.json'
import { cutout, type Put } from './sprites'
import type { Mooring } from '../painted/quay'

const soft = (from: number, to: number, t: number) => { const u = Math.max(0, Math.min(1, (t - from) / (to - from))); return u * u * (3 - 2 * u) }
type Spot = { x: number; y: number }

const FLEET = [
  { art: 0, x: 142, y: 277, reach: 58, size: 0.36, every: 88, lag: 0.4 },
  { art: 1, x: 262, y: 188, reach: 54, size: 0.21, every: 104, lag: 2.6 },
  { art: 0, x: 1396, y: 254, reach: 88, size: 0.4, every: 96, lag: 4.1 },
  { art: 1, x: 1316, y: 158, reach: 60, size: 0.2, every: 120, lag: 1.2 },
  { art: 2, x: 1346, y: 706, reach: 0, size: 0.34, every: 60, lag: 1 },
]

export const drawBoats = (put: Put, clock: number) => FLEET.forEach(({ art, x, y, reach, size, every, lag }, index) => {
  const turn = (clock / every) * Math.PI * 2 + lag
  const [, , wide, tall] = cutout(`boat${art}`)
  const sailing = reach ? Math.max(-1, Math.min(1, Math.cos(turn) * 14)) : 1
  const face = Math.abs(sailing) < 0.52 ? 0.52 * (Math.sign(sailing) || 1) : sailing
  const head = art === 0 ? face : -face
  const [px, py] = [x + Math.sin(turn) * reach, y + Math.sin(clock * 0.95 + index * 1.7) * 1.1 * size * 3]
  const heel = Math.sin(clock * 0.8 + index * 2.1) * 0.045 + Math.cos(turn) * 0.05 * Math.sign(reach)
  const [cos, sin] = [Math.cos(heel) * size, Math.sin(heel) * size]
  const lap = Math.floor(clock * 6) / 6
  put(`boat${art}`, [size * head, 0, Math.sin(lap * 1.7 + index) * 0.03 * size, -size * 0.62], [px - (size * head * wide) / 2, py + size * tall * 0.6 - size * 4], [0.72, 0.62, 0.95, 0.34])
  for (let i = 0; i < 3; i += 1) {
    const u = (clock * 0.32 + i / 3 + index * 0.2) % 1
    const span = size * wide * (0.42 + u * 0.75)
    const back = px - Math.sign(sailing) * Math.abs(Math.cos(turn)) * size * wide * (0.2 + u * 0.7) * Number(reach > 0)
    put('chalk', [span / 400, 0, 0, size * 0.16], [back - span / 2, py - size * 5 + u * size * 16], [0.92, 0.97, 1, 0.62 * Math.sin(u * Math.PI)], 1, true)
  }
  put(`boat${art}`, [cos * head, sin * head, -sin, cos], [px - (cos * head * wide) / 2 + sin * tall, py - (sin * head * wide) / 2 - cos * tall], [1, 1, 1, 1])
})

export const drawQuay = (put: Put, moorings: Mooring[], clock: number) => moorings.forEach(({ sail, x, y, tall }, index) => {
  const [, , wide, high] = cutout(sail)
  const size = tall / high
  const at = y + Math.sin(clock * 0.95 + index * 1.7) * 0.02 * tall
  const heel = Math.sin(clock * 0.8 + index * 2.1) * 0.035
  const [cos, sin] = [Math.cos(heel) * size, Math.sin(heel) * size]
  const lap = Math.floor(clock * 6) / 6
  put(sail, [size, 0, Math.sin(lap * 1.7 + index) * 0.03 * size, -size * 0.4], [x - (size * wide) / 2, at + tall * 0.37], [0.3, 0.2, 0.62, 0.42], 1, true)
  for (let i = 0; i < 3; i += 1) {
    const u = (clock * 0.32 + i / 3 + index * 0.2) % 1
    const span = size * wide * (0.5 + u * 0.75)
    put('chalk', [span / 400, 0, 0, size * 0.16], [x - span / 2, at - size * 5 + u * size * 16], [0.92, 0.97, 1, 0.62 * Math.sin(u * Math.PI)], 1, true)
  }
  put(sail, [cos, sin, -sin, cos], [x - (cos * wide) / 2 + sin * high, at - (sin * wide) / 2 - cos * high], [1, 1, 1, 1], 1, 'clear')
})

export const drawDiggers = (put: Put, fields: number[], blocked: number, beat: number) => fields.forEach((field) => {
  const [x, y, near] = (digs as unknown as Record<string, number[]>)[field]
  const t = field === blocked ? 0.99 : ((beat / 12 + field * 2.7) % 8.5) / 8.5
  const scoop = soft(0.04, 0.24, t)
  const lift = soft(0.24, 0.42, t)
  const out = soft(0.42, 0.58, t)
  const tip = soft(0.6, 0.68, t)
  const home = soft(0.76, 0.96, t)
  const boom = -0.16 - scoop * 0.06 + lift * 0.5 - out * 0.1 - home * 0.18
  const stick = 0.42 - scoop * 0.85 + lift * 0.12 + out * 0.75 - home * 0.02
  const bucket = 0.5 - scoop * 1.25 - lift * 0.35 + tip * 1.75 - home * 0.15
  const body = near * 0.29
  const arm = body * 0.78
  const rock = Math.sin(beat * 2.2) * 0.35 * near * Number(field !== blocked) + (lift - out) * -0.5 * near
  const part = (name: string, [px, py]: number[], at: Spot, turn: number, k: number) => {
    const [cos, sin] = [Math.cos(turn) * k, Math.sin(turn) * k]
    put(name, [cos, sin, -sin, cos], [at.x - cos * px + sin * py, at.y - sin * px - cos * py], [1, 1, 1, 1])
    return (qx: number, qy: number): Spot => ({ x: at.x + cos * (qx - px) - sin * (qy - py), y: at.y + sin * (qx - px) + cos * (qy - py) })
  }
  put('body', [body * 0.72, 0, body * 0.3, body * 0.24], [x - body * 98, y - body * 26], [0.24, 0.08, 0.34, 0.5], 1, true)
  const mount = { x: x + body * (26 - 66), y: y + rock + body * (50 - 94) }
  const boomEnd = part('boom', [130, 87], mount, boom, arm)
  const stickEnd = part('stick', [62, 9], boomEnd(6, 81), stick, arm)
  part('bucket', [48, 7], stickEnd(7.5, 71), bucket, arm * 0.9)
  part('digger', [66, 94], { x, y: y + rock * 0.4 }, 0, body)
  const dust = (t - 0.62) / 0.16
  if (dust > 0 && dust < 1 && field !== blocked) for (let i = 0; i < 4; i += 1) {
    const drop = stickEnd(-6 + i * 5, 92)
    put('chalk', [near * 0.012, 0, 0, near * (0.13 + 0.05 * i)], [drop.x - near * 2, drop.y + dust * near * (7 + i * 2)], [0.66, 0.2, 0.26, 1 - dust], 1, true)
  }
})

const STEPS = art.steps
export const TALL = 156
const PACE = 13
const IDLE: Array<[number, number]> = [[11, 1.5], [8, 1.7], [9, 1.1], [8, 0.5], [10, 1.2], [8, 1.3], [12, 1.5], [10, 0.6], [8, 1.1], [13, 0.9], [8, 0.8], [14, 2], [9, 0.8]]
const ROUND = IDLE.reduce((sum, [, long]) => sum + long, 0)

export const standOf = (at: Spot): Spot => ({ x: at.x - 30 * nearness(at.y), y: at.y + 42 * nearness(at.y) })

export type Stride = { pose: number; foot: Spot; size: number; face: number; high: number }
export const anchorOf = (pose: number) => STEPS[pose][0]

export const createRobber = () => {
  let start: Spot | undefined
  let to: Spot | undefined
  let since = 0
  let pointer: Spot | undefined
  let strides = 0
  let stride: Stride | undefined
  const show = (put: Put, now: Stride) => {
    const { pose, foot, size, face, high } = now
    const name = `robber${pose}`
    const [, , , tall] = cutout(name)
    const [anchor] = STEPS[pose]
    put(name, [size * face, 0, -size * 0.8, -size * 0.2], [foot.x - size * face * anchor + size * 0.8 * tall, foot.y + size * 0.2 * tall - size * 5], [0.16, 0.06, 0.38, 0.5], 1, true)
    if (!stride) put(name, [size * face, 0, 0, size], [foot.x - size * face * anchor, foot.y - size * tall - high], [1, 1, 1, 1], 1, 'clear')
  }
  return {
    get stride() { return stride },
    look: (at?: Spot) => { pointer = at },
    haunt: (at: Spot | undefined, still: boolean) => {
      if (at?.x === to?.x && at?.y === to?.y) return
      start = still || !to ? undefined : stride?.foot ?? standOf(to)
      to = at
      since = 0
      const end = at && standOf(at)
      strides = start && end ? Math.max(2, Math.min(5, Math.round(Math.hypot(end.x - start.x, end.y - start.y) / 105))) : 0
    },
    draw: (put: Put, dt: number) => {
      if (!to) return
      since += dt
      const beat = Math.floor(since * PACE)
      if (start && beat < strides * 4) {
        const end = standOf(to)
        const [paces, part] = [Math.floor(beat / 4), beat % 4]
        const u = Math.min(1, (paces + 1 + (part === 3 ? 0.4 : 0)) / strides)
        const foot = { x: start.x + (end.x - start.x) * u, y: start.y + (end.y - start.y) * u }
        const swell = 1 + 0.28 * Math.sin(Math.min(1, beat / (strides * 4)) * Math.PI)
        stride = { pose: (paces % 2) * 4 + part, foot, size: (TALL * nearness(foot.y) * swell) / 270, face: end.x < start.x ? -1 : 1, high: part === 3 ? 16 : part === 0 ? 5 : 0 }
        show(put, stride)
        return
      }
      stride = undefined
      const foot = standOf(to)
      const size = (TALL * nearness(foot.y)) / 270
      const caught = pointer && Math.abs(pointer.x - foot.x) < 34 && pointer.y < foot.y + 8 && pointer.y > foot.y - TALL
      let left = (since - (strides * 4) / PACE) % ROUND
      const [pose] = caught ? [15] : IDLE.find(([, long]) => { left -= long; return left < 0 }) ?? IDLE[0]
      const lift = 1 + Math.sin(Math.floor(since * 6) * 0.42) * 0.007
      show(put, { pose, foot, size: size * lift, face: 1, high: 0 })
    },
  }
}
