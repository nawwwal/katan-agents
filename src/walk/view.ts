import { seen } from '../painted/frame'

export type View = { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; fov: number; shift?: number; near?: number }
export type Frame = { matrix: Float32Array<ArrayBuffer>; right: number[]; up: number[]; ahead: number[]; tan: number; ratio: number; shift: number }

export const NEAR = 0.15
export const FAR = 5200

const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

export const frameOf = ({ x, y, z, yaw, pitch, roll, fov, shift = 0, near = NEAR }: View, ratio: number): Frame => {
  const [sy, cy, sp, cp, sr, cr] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch), Math.sin(roll), Math.cos(roll)]
  const ahead = [-sy * cp, sp, -cy * cp]
  const flat = [cy, 0, -sy]
  const high = [sy * sp, cp, cy * sp]
  const right = flat.map((v, i) => v * cr + high[i] * sr)
  const up = high.map((v, i) => v * cr - flat[i] * sr)
  const tan = Math.tan(fov / 2)
  const eye = [x, y, z]
  const rows = [
    [...right.map((v) => v / (tan * ratio)), -dot(right, eye) / (tan * ratio)],
    [...up.map((v, i) => v / tan - shift * ahead[i]), -dot(up, eye) / tan + shift * dot(ahead, eye)],
    [...ahead.map((v) => v * ((FAR + near) / (FAR - near))), -dot(ahead, eye) * ((FAR + near) / (FAR - near)) - (2 * FAR * near) / (FAR - near)],
    [...ahead, -dot(ahead, eye)],
  ]
  return { matrix: new Float32Array([0, 1, 2, 3].flatMap((column) => rows.map((row) => row[column]))), right, up, ahead, tan, ratio, shift }
}

export const on = (m: Float32Array, n: Float32Array) => {
  const out = new Float32Array(16)
  for (let c = 0; c < 4; c += 1) for (let r = 0; r < 4; r += 1) out[c * 4 + r] = m[r] * n[c * 4] + m[4 + r] * n[c * 4 + 1] + m[8 + r] * n[c * 4 + 2] + m[12 + r] * n[c * 4 + 3]
  return out
}

export const BOARD: View = { x: 16.1, y: 812.8, z: 1246.9, yaw: 0.0202, pitch: -0.60315, roll: 0, fov: 0.35632 }
export const boardView = (ratio: number): View => {
  const part = seen(ratio).down
  return { ...BOARD, fov: 2 * Math.atan(Math.tan(BOARD.fov / 2) * part), shift: -(1 - part) / part }
}

export const SUN_AZIMUTH = 1.5
export const SUN_HEIGHT = 0.6
export const SUN = [-Math.sin(SUN_AZIMUTH) * Math.cos(SUN_HEIGHT), Math.sin(SUN_HEIGHT), -Math.cos(SUN_AZIMUTH) * Math.cos(SUN_HEIGHT)]
const DISC_AZIMUTH = 0.5
export const DISC = [-Math.sin(DISC_AZIMUTH) * Math.cos(0.28), Math.sin(0.28), -Math.cos(DISC_AZIMUTH) * Math.cos(0.28)]
const SIDE = [Math.cos(SUN_AZIMUTH), 0, -Math.sin(SUN_AZIMUTH)]
const LIFT = [Math.sin(SUN_AZIMUTH) * Math.sin(SUN_HEIGHT), Math.cos(SUN_HEIGHT), Math.cos(SUN_AZIMUTH) * Math.sin(SUN_HEIGHT)]

export const sunFrame = (x: number, y: number, z: number, wide: number, high: number, deep: number) => {
  const at = [x, y, z]
  const rows = [
    [...SIDE.map((v) => v / wide), -dot(SIDE, at) / wide],
    [...LIFT.map((v) => v / high), -dot(LIFT, at) / high],
    [...SUN.map((v) => -v / deep), dot(SUN, at) / deep],
    [0, 0, 0, 1],
  ]
  return { matrix: new Float32Array([0, 1, 2, 3].flatMap((column) => rows.map((row) => row[column]))), right: SIDE, up: LIFT }
}

type Turn = { yaw?: number; tip?: number; roll?: number; size?: number; stretch?: [number, number, number] }
export const grid = (x: number, y: number, z: number, { yaw = 0, tip = 0, roll = 0, size = 1, stretch = [1, 1, 1] }: Turn = {}) => {
  const [cy, sy, ct, st, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(tip), Math.sin(tip), Math.cos(roll), Math.sin(roll)]
  const [a, b, c] = stretch.map((v) => v * size)
  return new Float32Array([
    cy * ct * a, st * a, -sy * ct * a, 0,
    (-cy * st * cr + sy * sr) * b, ct * cr * b, (sy * st * cr + cy * sr) * b, 0,
    (cy * st * sr + sy * cr) * c, -ct * sr * c, (-sy * st * sr + cy * cr) * c, 0,
    x, y, z, 1,
  ])
}
