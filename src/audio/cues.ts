import { RATE, blank, finish, gust, random, strike, voice, ease, type Mode, type Stereo } from './synth'

const block = (out: Stereo, at: number, pitch: number, level: number, pan: number, seed: number) => {
  strike(out, at, [[pitch, 0.032, 1], [pitch * 2.57, 0.018, 0.42], [pitch * 4.31, 0.009, 0.18]], level, pan)
  gust(out, at, 0.05, level * 0.5, { kind: 'band', frequency: pitch * 3.2, q: 0.9, pan, attack: 0.001, decay: 0.008, seed })
}

const boards = (out: Stereo, at: number, level: number, pan: number, seed: number) => {
  strike(out, at, [[96, 0.075, 1], [163, 0.055, 0.7], [247, 0.035, 0.35]], level, pan, 0.003)
  gust(out, at, 0.12, level * 0.4, { kind: 'low', frequency: 420, pan, attack: 0.003, decay: 0.03, seed: seed + 5 })
}

const landing = (weight: number): Stereo => {
  const out = blank(0.6)
  block(out, 0, 760 - weight * 330, 0.55 + weight * 0.2, 0, 11 + Math.round(weight * 8))
  boards(out, 0.004, 0.25 + weight * 0.55, 0, 23 + Math.round(weight * 8))
  return finish(out)
}

export const bell = (out: Stereo, at: number, note: number, level: number, pan = 0, ring = 1) => {
  const partials: ReadonlyArray<Mode> = [
    [note * 0.5, 2.6, 0.55], [note * 0.5 + 0.7, 2.2, 0.25],
    [note, 1.7, 0.8], [note + 1.1, 1.4, 0.3],
    [note * 1.19, 1.3, 0.55], [note * 1.5, 0.8, 0.28],
    [note * 2, 0.95, 0.5], [note * 2.51, 0.5, 0.2],
    [note * 3.01, 0.32, 0.14], [note * 4.17, 0.18, 0.08],
  ]
  strike(out, at, partials.map(([f, d, a]) => [f, d * ring, a] as const), level * 0.3, pan, 0.004)
  gust(out, at, 0.04, level * 0.09, { kind: 'band', frequency: note * 5, q: 1.2, pan, attack: 0.002, decay: 0.008, seed: Math.round(note) })
}

const chord = (out: Stereo, at: number, seconds: number, notes: ReadonlyArray<number>, level: number, attack = 0.3) => {
  notes.forEach((note, index) => {
    const spread = notes.length > 1 ? (index / (notes.length - 1) - 0.5) * 0.9 : 0
    const late = index * 0.07
    for (const [detune, side] of [[1, -0.18], [1.0028, 0.18]] as const) {
      voice(out, at + late, seconds - late, (level / Math.sqrt(notes.length)) * (index ? 0.8 : 1) * 0.5, spread + side, () => note * detune,
        (t) => ease(t / attack) * Math.exp((-t * 2.2) / seconds) * ease((seconds - late - t) / (seconds * 0.45)), [1, 0.28, 0.09])
    }
  })
}

const cloth = (out: Stereo, at: number, seconds: number, level: number, frequency: number, seed: number, pan = 0) => {
  gust(out, at, seconds, level, { kind: 'band', frequency, q: 0.7, pan: pan - 0.2, attack: seconds * 0.45, seed })
  gust(out, at + seconds * 0.15, seconds * 0.85, level * 0.6, { kind: 'band', frequency: frequency * 1.7, q: 1, pan: pan + 0.2, attack: seconds * 0.3, seed: seed + 1 })
}

const sack = (out: Stereo, at: number, pan: number, seed: number) => {
  strike(out, at, [[132, 0.045, 0.8], [210, 0.03, 0.4]], 0.5, pan, 0.006)
  gust(out, at, 0.14, 0.45, { kind: 'band', frequency: 900, q: 0.6, pan, attack: 0.012, decay: 0.035, seed })
}

const house = (seed: number, root: number): Stereo => {
  const out = blank(2.4)
  const next = random(seed)
  ;[0, 0.17, 0.31].forEach((at, index) => {
    block(out, at, 410 - index * 55 + next() * 40, 0.55 - index * 0.04, (next() - 0.5) * 0.5, seed + index)
    boards(out, at + 0.003, 0.25, 0, seed + index)
  })
  chord(out, 0.46, 1.9, [root, root * 1.5, root * 2, root * 2.52], 0.5, 0.14)
  return finish(out)
}

const tower = (note: number): Stereo => {
  const out = blank(5.5)
  block(out, 0, 330, 0.3, -0.3, 71)
  boards(out, 0.14, 0.3, 0.3, 72)
  bell(out, 0.3, note, 1, 0, 1.15)
  return finish(out)
}

const roller = (seed: number): Stereo => {
  const seconds = 2.45
  const out = blank(seconds)
  const swell = (t: number) => ease(t / 0.45) * ease((seconds - t) / 0.6)
  const next = random(seed)
  for (const [side, pan] of [[0, -0.5], [1, 0.5]] as const) {
    const rumble = blank(seconds)
    gust(rumble, 0, seconds, 1, { kind: 'low', frequency: 190, pan, attack: 0.4, seed: seed + side })
    for (const channel of [0, 1] as const) for (let index = 0; index < out[0].length; index += 1) out[channel][index] += rumble[channel][index] * 0.55 * swell(index / RATE)
  }
  voice(out, 0, seconds, 0.3, 0, () => 62, (t) => swell(t) * (0.75 + 0.25 * Math.sin(t * Math.PI * 2 * 11)), [1, 0.55, 0.22])
  for (let at = 0.15; at < seconds - 0.35; at += 0.028 + next() * 0.045) {
    gust(out, at, 0.03, 0.22 * swell(at) * (0.4 + next() * 0.6), { kind: 'band', frequency: 1100 + next() * 1500, q: 1.4, pan: -0.4 + (at / seconds) * 0.8, attack: 0.003, decay: 0.008, seed: Math.floor(next() * 1e6) })
  }
  boards(out, seconds - 0.4, 0.3, 0.3, seed + 9)
  return finish(out)
}

const earth = (seconds: number, seed: number): Stereo => {
  const out = blank(seconds)
  const shape = (t: number) => ease(t / 0.18) * Math.exp((-t * 1.9) / seconds) * ease((seconds - t) / (seconds * 0.5))
  voice(out, 0, seconds, 0.7, 0, (t) => 58 - (t / seconds) * 18, shape, [1, 0.5, 0.22, 0.1])
  voice(out, 0, seconds, 0.22, -0.3, (t) => 87 - (t / seconds) * 20, shape, [1, 0.3])
  gust(out, 0, seconds, 0.9, { kind: 'low', frequency: 150, pan: 0.2, attack: 0.25, decay: seconds * 0.4, seed })
  boards(out, 0.02, 0.5, 0, seed + 1)
  return finish(out)
}

const handbell = (): Stereo => {
  const out = blank(2.2)
  const ringing: ReadonlyArray<Mode> = [[880, 0.55, 1], [881.6, 0.42, 0.35], [1760, 0.28, 0.2], [2378, 0.22, 0.16], [3520, 0.09, 0.05]]
  strike(out, 0, ringing, 0.5, -0.1, 0.006)
  strike(out, 0.19, ringing, 0.28, 0.1, 0.008)
  return finish(out)
}

const mallet = (out: Stereo, at: number, note: number, level: number, pan: number) => {
  strike(out, at, [[note, 0.16, 1], [note * 3.93, 0.035, 0.18]], level, pan, 0.004)
  gust(out, at, 0.03, level * 0.15, { kind: 'band', frequency: note * 4, pan, attack: 0.002, decay: 0.006, seed: Math.round(note) })
}

const phrase = (seconds: number, notes: ReadonlyArray<readonly [number, number]>): Stereo => {
  const out = blank(seconds)
  notes.forEach(([at, note], index) => mallet(out, at, note, 0.6, index % 2 ? 0.2 : -0.2))
  return finish(out)
}

const tap = (pitch: number, body: number, soft: number, seed: number): Stereo => {
  const out = blank(0.3)
  block(out, 0.001, pitch, 0.5, 0, seed)
  if (body) boards(out, 0.004, body, 0, seed)
  if (soft) cloth(out, 0, 0.14, soft, 1700, seed + 3)
  return finish(out)
}

const rustle = (seconds: number, frequency: number, seed: number): Stereo => {
  const out = blank(seconds + 0.05)
  cloth(out, 0, seconds, 0.6, frequency, seed)
  return finish(out)
}

const paper = (seed: number, weight: number): Stereo => {
  const out = blank(0.7)
  cloth(out, 0, 0.22, 0.5, 2400, seed, -0.2)
  gust(out, 0.2, 0.08, 0.6, { kind: 'band', frequency: 1500, q: 0.8, attack: 0.003, decay: 0.014, seed: seed + 4 })
  boards(out, 0.21, weight, 0.1, seed)
  if (weight > 0.2) chord(out, 0.2, 0.5, [293.66, 440], 0.18, 0.08)
  return finish(out)
}

const payout = (): Stereo => {
  const out = blank(3.4)
  chord(out, 0, 3.3, [146.83, 220, 293.66, 369.99, 440], 0.7, 0.55)
  sack(out, 1.22, -0.35, 101)
  sack(out, 1.44, 0.3, 102)
  block(out, 1.5, 300, 0.2, 0.15, 103)
  sack(out, 1.66, 0.05, 104)
  return finish(out)
}

const award = (first: number, second: number): Stereo => {
  const out = blank(5)
  chord(out, 0, 4.6, [146.83, 220, 293.66, 369.99], 0.6, 0.5)
  bell(out, 0.25, first, 0.6, -0.35)
  bell(out, 1.05, second, 0.7, 0.35)
  return finish(out)
}

const peal = (): Stereo => {
  const out = blank(8.4)
  const ring = [587.33, 493.88, 440, 369.99, 329.63, 293.66]
  const next = random(5)
  ;[0, 2.35].forEach((start, round) => ring.forEach((note, index) => {
    bell(out, start + index * 0.36 + next() * 0.02, note, 0.42 - round * 0.05, -0.6 + index * 0.24, 0.8)
  }))
  bell(out, 4.8, 293.66, 0.75, 0, 1.4)
  bell(out, 4.85, 440, 0.35, 0.3, 1.2)
  return finish(out)
}

const anthem = (): Stereo => {
  const out = blank(8.4)
  chord(out, 0, 3.6, [73.42, 146.83, 220, 293.66, 369.99], 0.75, 1.1)
  chord(out, 2.6, 3.2, [98, 196, 246.94, 293.66, 392], 0.75, 1)
  chord(out, 4.6, 3.8, [73.42, 146.83, 293.66, 369.99, 440, 587.33], 0.85, 1.1)
  return finish(out)
}

const farewell = (): Stereo => {
  const out = blank(5)
  chord(out, 0, 4.8, [73.42, 146.83, 220, 261.63, 349.23], 0.7, 0.9)
  bell(out, 0.3, 293.66, 0.5, 0, 1.2)
  return finish(out)
}

const dull = (): Stereo => {
  const out = blank(0.45)
  strike(out, 0.001, [[176, 0.035, 1], [263, 0.022, 0.45]], 0.7, 0, 0.004)
  strike(out, 0.12, [[152, 0.04, 1], [227, 0.022, 0.4]], 0.55, 0, 0.004)
  gust(out, 0, 0.06, 0.25, { kind: 'low', frequency: 600, attack: 0.003, decay: 0.012, seed: 41 })
  return finish(out)
}

const hands = (): Stereo => {
  const out = blank(0.4)
  ;[0, 0.055, 0.12].forEach((at, index) => block(out, at, 560 + index * 70, 0.4 - index * 0.06, index % 2 ? 0.25 : -0.25, 50 + index))
  return finish(out)
}

const tumble = (): Stereo => {
  const out = blank(0.55)
  const next = random(63)
  for (let at = 0; at < 0.34; at += 0.05 + next() * 0.05) {
    block(out, at, 420 + next() * 260, 0.25 + next() * 0.15, next() - 0.5, 60 + Math.round(at * 100))
    boards(out, at + 0.003, 0.12, 0, 64)
  }
  return finish(out)
}

export const DICE_WEIGHTS = {
  'dice-settle-d': 0, 'dice-settle-i': 0.12, 'dice-settle-b': 0.25, 'dice-settle': 0.38, 'dice-settle-h': 0.5,
  'dice-settle-c': 0.62, 'dice-settle-g': 0.75, 'dice-settle-e': 0.88, 'dice-settle-f': 1,
} as const

export const CUES = {
  'dice-shake': hands,
  'dice-tumble': tumble,
  'dice-settle': () => landing(DICE_WEIGHTS['dice-settle']),
  'dice-settle-b': () => landing(DICE_WEIGHTS['dice-settle-b']),
  'dice-settle-c': () => landing(DICE_WEIGHTS['dice-settle-c']),
  'dice-settle-d': () => landing(DICE_WEIGHTS['dice-settle-d']),
  'dice-settle-e': () => landing(DICE_WEIGHTS['dice-settle-e']),
  'dice-settle-f': () => landing(DICE_WEIGHTS['dice-settle-f']),
  'dice-settle-g': () => landing(DICE_WEIGHTS['dice-settle-g']),
  'dice-settle-h': () => landing(DICE_WEIGHTS['dice-settle-h']),
  'dice-settle-i': () => landing(DICE_WEIGHTS['dice-settle-i']),
  'place-settlement': () => house(201, 146.83),
  'place-settlement-alt': () => house(202, 164.81),
  'place-city': () => tower(329.63),
  'place-city-alt': () => tower(293.66),
  'place-road': () => roller(301),
  'place-road-alt': () => roller(302),
  'resource-gain': payout,
  'trade-accept': () => phrase(1.2, [[0, 293.66], [0.14, 369.99], [0.3, 440]]),
  'card-draw': () => paper(401, 0.15),
  'dev-card-play': () => paper(402, 0.5),
  'robber-move': () => earth(2.6, 501),
  'robber-steal': () => earth(1.2, 502),
  'roll-seven': () => earth(3, 503),
  'longest-road': () => award(440, 587.33),
  'largest-army': () => award(293.66, 440),
  victory: peal,
  defeat: farewell,
  'music-victory': anthem,
  'ui-hover': () => rustle(0.06, 2600, 601),
  'ui-click': () => tap(640, 0, 0.12, 611),
  'ui-click-soft': () => tap(520, 0, 0.3, 612),
  'ui-click-deep': () => tap(330, 0.45, 0.15, 613),
  'ui-open': () => rustle(0.24, 1300, 621),
  'ui-close': () => rustle(0.18, 850, 622),
  'ui-error': dull,
  'turn-start': handbell,
  notify: () => phrase(1.1, [[0, 369.99], [0.18, 493.88]]),
  'trade-refuse': () => phrase(0.9, [[0, 246.94], [0.17, 185]]),
  'set-down': () => tap(380, 0.7, 0, 614),
} satisfies Record<string, () => Stereo>

export type CueId = keyof typeof CUES
