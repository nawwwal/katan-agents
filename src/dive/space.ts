export type Vec = [number, number, number]

export type Lens = { focal: number; horizon: number }
export type Eye = { at: Vec; yaw: number; pitch: number; roll: number; lens: Lens }

export const FRAME = { wide: 1536, high: 1024 }
export const LANE: Lens = { focal: 1100, horizon: 590 }
export const ISLE: Lens = { focal: 1400, horizon: 113 }
const NEAR = 0.12
const FAR = 1400

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

export const axes = ({ yaw, pitch, roll }: Eye) => {
  const [sy, cy, sp, cp, sr, cr] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch), Math.sin(roll), Math.cos(roll)]
  const ahead: Vec = [sy * cp, sp, cy * cp]
  const side: Vec = [cy, 0, -sy]
  const above: Vec = [-sy * sp, cp, -cy * sp]
  const turn = (a: Vec, b: Vec, p: number, q: number): Vec => [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q]
  return { ahead, right: turn(side, above, cr, sr), up: turn(above, side, cr, -sr) }
}

export const matrixOf = (eye: Eye, crop: { x: number; y: number; anchor: number } = { x: 1, y: 1, anchor: 0 }) => {
  const { ahead, right, up } = axes(eye)
  const { focal, horizon } = eye.lens
  const shift = 1 - (2 * horizon) / FRAME.high
  const row = (vector: Vec, scale: number) => [...vector.map((v) => v * scale), -dot(vector, eye.at) * scale]
  const depth = row(ahead, 1)
  const across = row(right, ((2 * focal) / FRAME.wide) * crop.x)
  const rise = row(up, ((2 * focal) / FRAME.high) * crop.y).map((v, i) => v + depth[i] * (shift * crop.y + crop.anchor * (1 - crop.y) * -1))
  const deep = depth.map((v, i) => v * ((FAR + NEAR) / (FAR - NEAR)) - (i === 3 ? (2 * FAR * NEAR) / (FAR - NEAR) : 0))
  const rows = [across, rise, deep, depth]
  return new Float32Array([0, 1, 2, 3].flatMap((column) => rows.map((r) => r[column])))
}

export const unproject = (x: number, y: number, z: number, lens: Lens, eye: Vec): Vec => [eye[0] + ((x - FRAME.wide / 2) / lens.focal) * z, eye[1] + ((lens.horizon - y) / lens.focal) * z, eye[2] + z]
