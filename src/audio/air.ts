import { RATE, blank, ease, filter, finish, hiss, random, seamless, voice, type Stereo } from './synth'
import { bell } from './cues'

type Shape = (t: number, side: number) => number

const bed = (seconds: number, overlap: number, seed: number, shape: (data: Float32Array, side: number) => void, envelope: Shape): Stereo => {
  const out = blank(seconds + overlap)
  out.forEach((data, side) => {
    data.set(hiss(data.length, seed + side * 13))
    shape(data, side)
    for (let index = 0; index < data.length; index += 1) data[index] *= envelope(index / RATE, side)
  })
  return seamless(out, overlap)
}

const TAU = Math.PI * 2

export const LOOPS = {
  wind: () => bed(17, 3, 701, (data) => { filter(data, 'low', 360); filter(data, 'high', 60) },
    (t, side) => 0.75 + 0.17 * Math.sin((TAU * t) / 8.5 + side) + 0.08 * Math.sin((TAU * t * 3) / 17 + side * 2)),
  breeze: () => bed(13, 2.5, 711, (data) => { filter(data, 'band', 720, 0.55); filter(data, 'low', 2200) },
    (t, side) => 0.65 + 0.25 * Math.sin((TAU * t * 2) / 13 + side * 1.4) + 0.1 * Math.sin((TAU * t * 5) / 13)),
  sea: () => {
    const waves = [[0, 7.6], [7.6, 9.2], [16.8, 8.2]] as const
    const swell = (t: number) => {
      const [start, long] = waves.findLast(([at]) => (t % 25) >= at)!
      const u = ((t % 25) - start) / long
      return 0.16 + 0.84 * (u < 0.42 ? ease(u / 0.42) ** 2 : ease((1 - u) / 0.58) ** 1.5)
    }
    const foam = bed(25, 2, 721, (data) => filter(data, 'band', 1600, 0.4), (t, side) => swell(t + side * 0.35) ** 2.2)
    const deep = bed(25, 2, 731, (data) => filter(data, 'low', 420), (t, side) => swell(t + 0.5 + side * 0.2))
    return deep.map((data, side) => data.map((value, index) => value * 0.85 + foam[side][index] * 0.55)) as Stereo
  },
  leaves: () => {
    const grains = [0, 1].map((side) => {
      const next = random(741 + side)
      const track = new Float32Array(Math.ceil(12 * RATE))
      let level = 0
      let wish = 0
      for (let index = 0; index < track.length; index += 1) {
        if (index % 640 === 0) wish = next() ** 2.5
        level += (wish - level) * 0.006
        track[index] = level
      }
      return track
    })
    return bed(10, 2, 743, (data) => { filter(data, 'high', 2100); filter(data, 'low', 6500) },
      (t, side) => grains[side][Math.floor(t * RATE)] * (0.7 + 0.3 * Math.sin((TAU * t) / 5 + side)))
  },
  tractor: () => {
    const out = blank(9)
    voice(out, 0, 9, 0.5, -0.1, () => 46, (t) => 0.55 + 0.45 * Math.max(0, Math.sin(TAU * 11.5 * t)) ** 3, [1, 0.8, 0.55, 0.35, 0.2, 0.12])
    voice(out, 0, 9, 0.18, 0.15, () => 69, (t) => 0.7 + 0.3 * Math.sin((TAU * t) / 3), [1, 0.4])
    for (const data of out) filter(data, 'low', 260)
    return seamless(out.map((data) => data.slice(RATE >> 2, data.length - (RATE >> 2))) as Stereo, 1)
  },
} satisfies Record<string, () => Stereo>

const note = (out: Stereo, at: number, long: number, from: number, to: number, level: number, wobble = 0, rate = 0) => {
  voice(out, at, long, level, 0, (t) => from + (to - from) * ease(t / long) + wobble * Math.sin(TAU * rate * t), (t) => ease(t / (long * 0.3)) * ease((long - t) / (long * 0.45)), [1, 0.08])
}

const blackbird = (seed: number): Stereo => {
  const next = random(seed)
  const out = blank(3)
  let at = 0.05
  const tune = [1568, 1760, 2093, 2349, 2637]
  for (let index = 0; index < 4 + Math.floor(next() * 3); index += 1) {
    const from = tune[Math.floor(next() * tune.length)]
    const long = 0.13 + next() * 0.2
    note(out, at, long, from, from * (0.88 + next() * 0.24), 0.6 + next() * 0.3, next() * 40, 5 + next() * 6)
    at += long + 0.03 + next() * 0.11
  }
  for (let index = 0; index < 4; index += 1) note(out, at + index * 0.055, 0.04, 3400 + next() * 900, 3100 + next() * 900, 0.12)
  return finish(out)
}

const lark = (seed: number): Stereo => {
  const next = random(seed)
  const out = blank(4.2)
  for (let at = 0.1; at < 3.8;) {
    const from = 2900 + next() * 1700
    const long = 0.035 + next() * 0.06
    const to = from * (0.85 + next() * 0.3)
    const level = 0.35 * ease(at / 0.8) * ease((4 - at) / 1.2)
    for (let count = 0; count < 1 + Math.floor(next() * 4) && at < 3.9; count += 1) {
      note(out, at, long, from, to, level)
      at += long + 0.012
    }
    at += next() * 0.07
  }
  return finish(out)
}

const gull = (seed: number): Stereo => {
  const next = random(seed)
  const out = blank(2.8)
  let at = 0.05
  for (let index = 0; index < 2 + Math.floor(next() * 2); index += 1) {
    const long = 0.42 - index * 0.04
    const top = 1250 + next() * 180
    voice(out, at, long, 0.6 - index * 0.12, 0, (t) => top * (0.78 + 0.22 * Math.sin((Math.PI * Math.min(1, t / long / 0.7)) / 1.4)) - (t / long) * 160, (t) => ease(t / 0.09) * ease((long - t) / 0.2), [1, 0.35, 0.18, 0.06])
    at += long + 0.16 + next() * 0.1
  }
  for (const data of out) filter(data, 'low', 2400)
  return finish(out)
}

const toll = (strokes: number): Stereo => {
  const out = blank(2 + strokes * 2.1)
  for (let index = 0; index < strokes; index += 1) bell(out, 0.02 + index * 2.1, 329.63, 0.7, 0, 0.75)
  for (const data of out) filter(data, 'low', 1500)
  return finish(out)
}

export const CALLS = {
  blackbird: [1, 2, 3, 4].map((seed) => () => blackbird(800 + seed * 7)),
  lark: [1, 2].map((seed) => () => lark(830 + seed * 5)),
  gull: [1, 2, 3].map((seed) => () => gull(860 + seed * 3)),
  bell: [1, 3].map((strokes) => () => toll(strokes)),
} satisfies Record<string, ReadonlyArray<() => Stereo>>
