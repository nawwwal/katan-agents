const hash2 = (x: number, y: number) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

export const noise2 = (x: number, y: number) => {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const u = x - ix
  const v = y - iy
  const su = u * u * (3 - 2 * u)
  const sv = v * v * (3 - 2 * v)
  return (hash2(ix, iy) * (1 - su) + hash2(ix + 1, iy) * su) * (1 - sv) + (hash2(ix, iy + 1) * (1 - su) + hash2(ix + 1, iy + 1) * su) * sv
}

export const fbm2 = (x: number, y: number, octaves = 4) => {
  let sum = 0
  let amplitude = 0.5
  let total = 0
  for (let octave = 0; octave < octaves; octave += 1) {
    sum += noise2(x, y) * amplitude
    total += amplitude
    amplitude *= 0.5
    x = x * 2.03 + 17.1
    y = y * 2.03 + 9.7
  }
  return sum / total
}

export const ridged = (x: number, y: number, octaves: number) => {
  let sum = 0
  let amplitude = 0.5
  let total = 0
  for (let octave = 0; octave < octaves; octave += 1) {
    const n = 1 - Math.abs(noise2(x, y) * 2 - 1)
    sum += n * n * amplitude
    total += amplitude
    amplitude *= 0.52
    x = x * 2.1 + 5.2
    y = y * 2.1 + 1.3
  }
  return sum / total
}

export const smooth = (a: number, b: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export const seeded = (text: string) => {
  let h = 2166136261
  for (let index = 0; index < text.length; index += 1) h = Math.imul(h ^ text.charCodeAt(index), 16777619)
  let state = h >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

