export type Point = { x: number; y: number }
export type Fit = { scale: number; left: number; top: number }

export const WIDE = 1536
export const HIGH = 1024

export const nearness = (y: number) => 0.62 + ((y - 110) / 610) * 0.38

export const view = { side: 0 }

export const fitFrame = (width: number, height: number): Fit => {
  const scale = Math.max(width / WIDE, height / HIGH)
  return { scale, left: (width - WIDE * scale) / 2, top: height - HIGH * scale }
}
