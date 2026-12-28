export type Window = { x: number; y: number; w: number; h: number }

export const crop = (width: number, height: number): Window => {
  const ratio = width / height
  if (ratio >= 1.5) { const h = 1536 / ratio; return { x: 0, y: Math.min(44, 1024 - h), w: 1536, h } }
  const w = Math.max(1050, 1024 * ratio)
  const h = w / ratio
  return { x: 1536 - w, y: Math.min(0, (1024 - h) * 0.42), w, h }
}

export const through = (m: Float32Array, { x, y, w, h }: Window) => {
  const [sx, sy] = [1536 / w, 1024 / h]
  const [cx, cy] = [((x + w / 2) / 1536) * 2 - 1, 1 - ((y + h / 2) / 1024) * 2]
  const out = m.slice()
  for (let c = 0; c < 4; c += 1) {
    out[c * 4] = (m[c * 4] - cx * m[c * 4 + 3]) * sx
    out[c * 4 + 1] = (m[c * 4 + 1] - cy * m[c * 4 + 3]) * sy
  }
  return out
}

export const spotOf = (m: Float32Array, [x, y, z]: number[]): [number, number] => {
  const row = (r: number) => m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r]
  const w = row(3)
  return [(row(0) / w) * 0.5 + 0.5, 0.5 - (row(1) / w) * 0.5]
}
