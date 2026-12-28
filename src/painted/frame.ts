export type Point = { x: number; y: number }
export type Fit = { scale: number; left: number; top: number }

export const WIDE = 1536
export const HIGH = 1024

const WARP = [531.4906376295354, 54.412633735209354, 771.9228761634926, 4.835640823658277, 552.4832552671295, 439.9964478155601, 0.011484802711335472, 0.05642758149257215]
const TILT = (33 * Math.PI) / 180
const AWAY = 15.2

export const onIsland = (x: number, z: number): Point => {
  const dy = -AWAY * Math.sin(TILT)
  const dz = z - AWAY * Math.cos(TILT)
  const depth = -(dy * Math.sin(TILT) + dz * Math.cos(TILT))
  const flatX = WIDE / 2 + (1900 * x) / depth
  const flatY = 415 - (1900 * (dy * Math.cos(TILT) - dz * Math.sin(TILT))) / depth
  const u = (flatX - 768) / 500
  const v = (flatY - 480) / 500
  const w = 1 + WARP[6] * u + WARP[7] * v
  return { x: (WARP[0] * u + WARP[1] * v + WARP[2]) / w, y: (WARP[3] * u + WARP[4] * v + WARP[5]) / w }
}

export const nearness = (y: number) => 0.62 + ((y - 110) / 610) * 0.38

export const fitFrame = (width: number, height: number): Fit => {
  const scale = Math.max(width / WIDE, height / HIGH)
  return { scale, left: (width - WIDE * scale) / 2, top: height - HIGH * scale }
}

export const inside = (at: Point, corners: Point[]) => corners.reduce((within, a, index) => {
  const b = corners[(index + 1) % corners.length]
  return (a.y > at.y) !== (b.y > at.y) && at.x < ((b.x - a.x) * (at.y - a.y)) / (b.y - a.y) + a.x ? !within : within
}, false)
