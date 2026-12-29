export type Point = { x: number; y: number }
export type Fit = { scale: number; left: number; top: number }

export const WIDE = 1536
export const HIGH = 1024
export const WING = 256
const HIDDEN = 26

export const nearness = (y: number) => 0.62 + ((y - 110) / 610) * 0.38

export const numeral = (y: number) => Math.max(31, 25 + (y / 1.707 - 95) * 0.08)

export const view = { side: 0 }

export const fitFrame = (width: number, height: number): Fit => {
  const scale = Math.max(height / HIGH, width / (WIDE + 2 * WING), Math.min(width / WIDE, height / (HIGH - HIDDEN)))
  return { scale, left: (width - WIDE * scale) / 2, top: height - HIGH * scale }
}

export const seen = (ratio: number) => { const { scale } = fitFrame(ratio, 1); return { across: ratio / scale / WIDE, down: 1 / scale / HIGH } }
