import { nearness } from '../painted/frame'
import { GIANT, poseGiant } from './giant'
import digs from './digs.json'
import { cutout, type Put } from './sprites'

const soft = (from: number, to: number, t: number) => { const u = Math.max(0, Math.min(1, (t - from) / (to - from))); return u * u * (3 - 2 * u) }
type Spot = { x: number; y: number }

const FLEET = [
  { art: 0, x: 142, y: 277, reach: 58, size: 0.36, every: 88, lag: 0.4 },
  { art: 1, x: 262, y: 188, reach: 54, size: 0.21, every: 104, lag: 2.6 },
  { art: 0, x: 1396, y: 254, reach: 88, size: 0.4, every: 96, lag: 4.1 },
  { art: 1, x: 1316, y: 158, reach: 60, size: 0.2, every: 120, lag: 1.2 },
  { art: 2, x: 1284, y: 742, reach: 26, size: 0.45, every: 76, lag: 0.2 },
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

export const createGiant = () => {
  let from: Spot | undefined
  let to: Spot | undefined
  let left = 0
  const LONG = 1.7
  return {
    haunt: (at: Spot | undefined) => {
      if (at?.x === to?.x && at?.y === to?.y) return
      from = to
      to = at
      left = from && to ? LONG : 0
    },
    draw: (put: Put, clock: number, dt: number) => {
      if (!to) return
      left = Math.max(0, left - dt)
      const part = from ? 1 - left / LONG : 1
      const u = soft(0, 1, part)
      const at = from ? { x: from.x + (to.x - from.x) * u, y: from.y + (to.y - from.y) * u - Math.sin(u * Math.PI) * 26 } : to
      const k = ((98 * nearness(at.y)) / GIANT.high) * (1 + Math.sin(u * Math.PI) * 0.35 * Number(left > 0))
      const bones = poseGiant(left > 0 ? clock * 4.4 : clock)
      for (const flat of [true, false]) for (const [x0, y0, x1, y1] of bones) {
        const [dx, dy] = [(x1 - x0) * k, (y1 - y0) * k]
        const long = Math.hypot(dx, dy) || 1
        const thick = GIANT.thick * k * (flat ? 1.8 : 1.42)
        const [ux, uy] = [dx / long, dy / long]
        const over = thick * 0.42
        const [ax, ay] = [at.x + (x0 - GIANT.wide / 2) * k - ux * over + uy * (thick / 2), at.y + (y0 - GIANT.high / 2) * k - uy * over - ux * (thick / 2)]
        const drop = flat ? thick * 0.3 : 0
        put('chalk', [(ux * (long + over * 2)) / 400, (uy * (long + over * 2)) / 400, (-uy * thick) / 20, (ux * thick) / 20], [ax + drop, ay + drop], flat ? [0.2, 0.09, 0.4, 0.42] : [1.16, 1.13, 1.04, 1], 1, flat)
      }
    },
  }
}
