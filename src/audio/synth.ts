export const RATE = 32000

export type Stereo = [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>]
export type Mode = readonly [frequency: number, decay: number, level: number]
export type Band = 'low' | 'high' | 'band'

const TAU = Math.PI * 2

export const blank = (seconds: number, rate = RATE): Stereo => {
  const length = Math.ceil(seconds * rate)
  return [new Float32Array(length), new Float32Array(length)]
}

export const random = (seed: number) => {
  let state = (seed * 2654435761) >>> 0 || 1
  return () => {
    state ^= state << 13
    state >>>= 0
    state ^= state >>> 17
    state ^= state << 5
    state >>>= 0
    return state / 4294967296
  }
}

const sides = (pan: number): [number, number] => {
  const angle = ((Math.max(-1, Math.min(1, pan)) + 1) * Math.PI) / 4
  return [Math.cos(angle), Math.sin(angle)]
}

export const ease = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * u))

export const voice = (out: Stereo, at: number, seconds: number, level: number, pan: number, frequency: (t: number) => number, shape: (t: number) => number, partials: ReadonlyArray<number> = [1]) => {
  const [left, right] = sides(pan)
  const first = Math.floor(at * RATE)
  const count = Math.min(out[0].length - first, Math.floor(seconds * RATE))
  let phase = 0
  for (let index = 0; index < count; index += 1) {
    const t = index / RATE
    phase += (TAU * frequency(t)) / RATE
    let value = 0
    for (let harmonic = 0; harmonic < partials.length; harmonic += 1) value += partials[harmonic] * Math.sin(phase * (harmonic + 1))
    value *= shape(t) * level * ease((seconds - t) / 0.03)
    out[0][first + index] += value * left
    out[1][first + index] += value * right
  }
}

export const strike = (out: Stereo, at: number, modes: ReadonlyArray<Mode>, level: number, pan = 0, attack = 0.0015) => {
  const [left, right] = sides(pan)
  const first = Math.floor(at * RATE)
  for (const [frequency, decay, weight] of modes) {
    const count = Math.min(out[0].length - first, Math.floor(decay * 6.9 * RATE))
    const step = (TAU * frequency) / RATE
    const turn = 2 * Math.cos(step)
    const fall = Math.exp(-1 / (decay * RATE))
    let previous = -Math.sin(step)
    let current = 0
    let amplitude = level * weight
    for (let index = 0; index < count; index += 1) {
      const value = current * amplitude * ease(index / (attack * RATE))
      out[0][first + index] += value * left
      out[1][first + index] += value * right
      const next = turn * current - previous
      previous = current
      current = next
      amplitude *= fall
    }
  }
}

export const filter = (data: Float32Array, kind: Band, frequency: number, q = 0.707, rate = RATE) => {
  const omega = (TAU * Math.min(frequency, rate * 0.45)) / rate
  const alpha = Math.sin(omega) / (2 * q)
  const cos = Math.cos(omega)
  const a0 = 1 + alpha
  const b0 = (kind === 'low' ? (1 - cos) / 2 : kind === 'high' ? (1 + cos) / 2 : alpha) / a0
  const b1 = (kind === 'low' ? 1 - cos : kind === 'high' ? -(1 + cos) : 0) / a0
  const b2 = kind === 'band' ? -b0 : b0
  const a1 = (-2 * cos) / a0
  const a2 = (1 - alpha) / a0
  let x1 = 0
  let x2 = 0
  let y1 = 0
  let y2 = 0
  for (let index = 0; index < data.length; index += 1) {
    const x = data[index]
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
    x2 = x1
    x1 = x
    y2 = y1
    y1 = y
    data[index] = y
  }
  return data
}

export const hiss = (length: number, seed: number) => {
  const next = random(seed)
  const data = new Float32Array(length)
  for (let index = 0; index < length; index += 1) data[index] = next() * 2 - 1
  return data
}

export const gust = (out: Stereo, at: number, seconds: number, level: number, options: { kind: Band; frequency: number; q?: number; pan?: number; attack?: number; decay?: number; seed: number }) => {
  const length = Math.floor(seconds * RATE)
  const data = filter(hiss(length, options.seed), options.kind, options.frequency, options.q)
  const [left, right] = sides(options.pan ?? 0)
  const attack = options.attack ?? 0.002
  const first = Math.floor(at * RATE)
  for (let index = 0; index < length && first + index < out[0].length; index += 1) {
    const t = index / RATE
    const body = options.decay ? Math.exp(-Math.max(0, t - attack) / options.decay) : 1
    const value = data[index] * level * ease(t / attack) * body * ease((seconds - t) / Math.min(seconds * 0.5, 0.05 + seconds * 0.2))
    out[0][first + index] += value * left
    out[1][first + index] += value * right
  }
}

const settleDc = (data: Float32Array) => {
  const keep = Math.exp((-TAU * 25) / RATE)
  let x = 0
  let y = 0
  for (let index = 0; index < data.length; index += 1) {
    y = data[index] - x + keep * y
    x = data[index]
    data[index] = y
  }
}

export const peakOf = (out: Stereo) => {
  let peak = 0
  for (const data of out) for (let index = 0; index < data.length; index += 1) peak = Math.max(peak, Math.abs(data[index]))
  return peak
}

const scale = (out: Stereo, by: number) => {
  for (const data of out) for (let index = 0; index < data.length; index += 1) data[index] *= by
}

export const finish = (out: Stereo) => {
  for (const data of out) {
    settleDc(data)
    const head = Math.floor(0.0015 * RATE)
    const tail = Math.min(data.length >> 1, Math.floor(Math.max(0.012, data.length / RATE / 8) * RATE))
    for (let index = 0; index < head; index += 1) data[index] *= ease(index / head)
    for (let index = 0; index < tail; index += 1) data[data.length - 1 - index] *= ease(index / tail)
  }
  const peak = peakOf(out)
  if (peak > 0) scale(out, 1 / peak)
  return out
}

export const seamless = (source: Stereo, overlap: number, loudness = 0.12): Stereo => {
  const cross = Math.floor(overlap * RATE)
  const length = source[0].length - cross
  const out = source.map((data) => {
    settleDc(data)
    const loop = data.slice(0, length)
    for (let index = 0; index < cross; index += 1) {
      const u = (index / cross) * (Math.PI / 2)
      loop[index] = data[index] * Math.sin(u) + data[length + index] * Math.cos(u)
    }
    const mean = loop.reduce((sum, value) => sum + value, 0) / length
    for (let index = 0; index < length; index += 1) loop[index] -= mean
    return loop
  }) as Stereo
  let sum = 0
  for (const data of out) for (let index = 0; index < data.length; index += 1) sum += data[index] * data[index]
  if (sum > 0) scale(out, loudness / Math.sqrt(sum / (length * 2)))
  return out
}

export const impulse = (rate: number, seconds = 2.8): Stereo => {
  const out = blank(seconds, rate)
  out.forEach((data, side) => {
    const next = random(911 + side * 37)
    let held = 0
    let energy = 0
    for (let index = 0; index < data.length; index += 1) {
      const t = index / rate
      const open = 0.55 * Math.exp(-t * 1.3) + 0.08
      held += open * (next() * 2 - 1 - held)
      data[index] = held * Math.exp(-t * 2.4) * ease((t - 0.018) / 0.03) * ease((seconds - t) / 0.2)
      energy += data[index] * data[index]
    }
    const norm = 1 / Math.sqrt(energy)
    for (let index = 0; index < data.length; index += 1) data[index] *= norm
  })
  return out
}
