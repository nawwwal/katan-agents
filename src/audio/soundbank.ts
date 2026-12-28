import { CUES, type CueId } from './cues'
import { record } from './studio'
import { RATE } from './synth'

export type SoundBus = 'sfx' | 'ambience' | 'music'

export type SoundId =
  | 'dice-shake' | 'dice-tumble'
  | 'dice-settle' | 'dice-settle-b' | 'dice-settle-c' | 'dice-settle-d'
  | 'dice-settle-e' | 'dice-settle-f' | 'dice-settle-g' | 'dice-settle-h' | 'dice-settle-i'
  | 'place-settlement' | 'place-settlement-alt' | 'place-city' | 'place-city-alt'
  | 'place-road' | 'place-road-alt'
  | 'resource-gain' | 'trade-accept' | 'card-draw' | 'dev-card-play'
  | 'robber-move' | 'robber-steal' | 'roll-seven'
  | 'longest-road' | 'largest-army' | 'victory' | 'defeat' | 'music-victory'
  | 'ui-hover' | 'ui-click' | 'ui-click-soft' | 'ui-click-deep'
  | 'ui-open' | 'ui-close' | 'ui-error' | 'turn-start' | 'notify'

export type SoundSpec = {
  readonly bus: SoundBus
  readonly gain: number
  readonly startle?: boolean
}

const spec = (bus: SoundBus, gain: number, startle = false): SoundSpec =>
  ({ bus, gain, startle })

export const SOUNDS: Readonly<Record<SoundId, SoundSpec>> = {
  'dice-shake': spec('sfx', 0.063),
  'dice-tumble': spec('sfx', 0.056),
  'dice-settle': spec('sfx', 0.112),
  'dice-settle-b': spec('sfx', 0.1),
  'dice-settle-c': spec('sfx', 0.141),
  'dice-settle-d': spec('sfx', 0.079),
  'dice-settle-e': spec('sfx', 0.178),
  'dice-settle-f': spec('sfx', 0.2),
  'dice-settle-g': spec('sfx', 0.158),
  'dice-settle-h': spec('sfx', 0.126),
  'dice-settle-i': spec('sfx', 0.089),
  'place-settlement': spec('sfx', 0.2),
  'place-settlement-alt': spec('sfx', 0.2),
  'place-city': spec('sfx', 0.224),
  'place-city-alt': spec('sfx', 0.224),
  'place-road': spec('sfx', 0.141),
  'place-road-alt': spec('sfx', 0.141),
  'resource-gain': spec('sfx', 0.158),
  'trade-accept': spec('sfx', 0.112),
  'card-draw': spec('sfx', 0.071),
  'dev-card-play': spec('sfx', 0.112),
  'robber-move': spec('sfx', 0.251, true),
  'robber-steal': spec('sfx', 0.178, true),
  'roll-seven': spec('sfx', 0.251, true),
  'longest-road': spec('sfx', 0.2, true),
  'largest-army': spec('sfx', 0.2, true),
  victory: spec('sfx', 0.251, true),
  defeat: spec('sfx', 0.178),
  'music-victory': spec('music', 0.178, true),
  'ui-hover': spec('sfx', 0.016),
  'ui-click': spec('sfx', 0.056),
  'ui-click-soft': spec('sfx', 0.063),
  'ui-click-deep': spec('sfx', 0.089),
  'ui-open': spec('sfx', 0.032),
  'ui-close': spec('sfx', 0.032),
  'ui-error': spec('sfx', 0.1),
  'turn-start': spec('sfx', 0.112),
  notify: spec('sfx', 0.089),
}

export const SOUND_IDS = Object.keys(SOUNDS) as SoundId[]

export const ESSENTIAL_SOUNDS: readonly SoundId[] = [
  'ui-hover', 'ui-click', 'ui-click-soft', 'ui-click-deep', 'ui-open', 'ui-close', 'ui-error',
  'dice-shake', 'dice-tumble',
  'dice-settle', 'dice-settle-b', 'dice-settle-c', 'dice-settle-d', 'dice-settle-e',
  'dice-settle-f', 'dice-settle-g', 'dice-settle-h', 'dice-settle-i',
  'place-settlement', 'place-settlement-alt', 'place-road', 'place-road-alt',
  'place-city', 'place-city-alt', 'resource-gain', 'turn-start',
]

const WET: Partial<Record<CueId, number>> = {
  'place-settlement': 0.35, 'place-settlement-alt': 0.35, 'place-city': 0.6, 'place-city-alt': 0.6,
  'resource-gain': 0.5, 'trade-accept': 0.35, notify: 0.3, 'trade-refuse': 0.2,
  'robber-move': 0.25, 'robber-steal': 0.25, 'roll-seven': 0.3, 'turn-start': 0.4,
  'longest-road': 0.55, 'largest-army': 0.55, victory: 0.7, 'music-victory': 0.6, defeat: 0.6,
  'dice-settle-e': 0.1, 'dice-settle-f': 0.12, 'place-road': 0.1, 'place-road-alt': 0.1,
}

const EXTRA: Record<Exclude<CueId, SoundId>, number> = { 'trade-refuse': 0.1, 'set-down': 0.089 }

const AMBIENCE_GAIN = 0.65
const REDUCED_MOTION_TRIM = 0.35

const prefersReducedMotion = () =>
  globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

export type PlayOptions = {
  gain?: number
  rate?: number
  delay?: number
  pan?: number
}

export type Output = { context: AudioContext; ambience: GainNode; reverb: AudioNode }

const isCue = (id: string): id is CueId => id in CUES

export class SoundBank {
  private context: AudioContext | undefined
  private master: GainNode | undefined
  private nodes: Output | undefined
  private readonly rendered = new Map<CueId, ReturnType<(typeof CUES)[CueId]>>()
  private readonly buffers = new Map<CueId, AudioBuffer>()
  private reducedMotion = prefersReducedMotion()
  private muted = false

  get ready() {
    return this.context?.state === 'running'
  }

  async unlock() {
    try {
      if (typeof AudioContext === 'undefined') return false
      const context = (this.context ??= new AudioContext())
      if (!this.master) this.wire(context)
      if (context.state !== 'running') await Promise.race([context.resume(), new Promise((resolve) => setTimeout(resolve, 500))])
      return this.ready
    } catch (error) {
      console.warn('[soundbank] audio unavailable:', error)
      return false
    }
  }

  private wire(context: AudioContext) {
    const master = context.createGain()
    master.gain.value = this.muted ? 0 : 1
    master.connect(context.destination)
    const ambience = context.createGain()
    ambience.gain.value = AMBIENCE_GAIN
    ambience.connect(master)
    const reverb = context.createConvolver()
    reverb.normalize = false
    void record({ kind: 'impulse', rate: context.sampleRate }).then(([left, right]) => {
      const response = context.createBuffer(2, left.length, context.sampleRate)
      response.copyToChannel(left, 0)
      response.copyToChannel(right, 1)
      reverb.buffer = response
    })
    reverb.connect(master)
    this.master = master
    this.nodes = { context, ambience, reverb }
  }

  output() {
    return this.ready ? this.nodes : undefined
  }

  setMuted(muted: boolean) {
    this.muted = muted
    const master = this.master
    if (!master || !this.context) return
    const now = this.context.currentTime
    master.gain.cancelScheduledValues(now)
    master.gain.setTargetAtTime(muted ? 0 : 1, now, 0.05)
  }

  setReducedMotion(reduced: boolean) {
    this.reducedMotion = reduced
  }

  async preload(ids: readonly SoundId[] = ESSENTIAL_SOUNDS) {
    for (const id of ids) {
      if (!isCue(id)) continue
      this.render(id)
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  }

  private render(id: CueId) {
    let data = this.rendered.get(id)
    if (!data) {
      data = CUES[id]()
      this.rendered.set(id, data)
    }
    return data
  }

  private buffer(id: CueId, context: AudioContext) {
    let buffer = this.buffers.get(id)
    if (!buffer) {
      const [left, right] = this.render(id)
      buffer = context.createBuffer(2, left.length, RATE)
      buffer.copyToChannel(left, 0)
      buffer.copyToChannel(right, 1)
      this.buffers.set(id, buffer)
    }
    return buffer
  }

  play(id: SoundId | Exclude<CueId, SoundId>, options: PlayOptions = {}) {
    const output = this.nodes
    const master = this.master
    if (!output || !master || !this.ready || this.muted || !isCue(id)) return
    try {
      const { context, reverb } = output
      const sound = id in SOUNDS ? SOUNDS[id as SoundId] : undefined
      const level = sound ? sound.gain : EXTRA[id as keyof typeof EXTRA]
      const trim = this.reducedMotion && sound?.startle ? REDUCED_MOTION_TRIM : 1
      const source = context.createBufferSource()
      source.buffer = this.buffer(id, context)
      source.playbackRate.value = options.rate ?? 1
      const gain = context.createGain()
      gain.gain.value = level * (options.gain ?? 1) * trim
      const nodes: AudioNode[] = [source, gain]
      let tail: AudioNode = source.connect(gain)
      if (options.pan !== undefined && context.createStereoPanner) {
        const panner = context.createStereoPanner()
        panner.pan.value = Math.max(-1, Math.min(1, options.pan))
        nodes.push(panner)
        tail = gain.connect(panner)
      }
      tail.connect(master)
      const amount = WET[id]
      if (amount) {
        const wet = context.createGain()
        wet.gain.value = amount
        nodes.push(wet)
        tail.connect(wet).connect(reverb)
      }
      source.start(context.currentTime + Math.max(0, options.delay ?? 0))
      source.onended = () => {
        for (const node of nodes) node.disconnect()
      }
    } catch (error) {
      console.warn(`[soundbank] could not play ${id}:`, error)
    }
  }

  dispose() {
    this.buffers.clear()
    void this.context?.close()
    this.context = undefined
    this.master = undefined
    this.nodes = undefined
  }
}

let shared: SoundBank | undefined
export const soundBank = () => (shared ??= new SoundBank())

export const placementSound = (
  kind: 'settlement' | 'city' | 'road',
  seed: number,
): SoundId => {
  const variants: Readonly<Record<typeof kind, readonly SoundId[]>> = {
    settlement: ['place-settlement', 'place-settlement-alt'],
    city: ['place-city', 'place-city-alt'],
    road: ['place-road', 'place-road-alt'],
  }
  const options = variants[kind]
  return options[Math.abs(Math.trunc(seed)) % options.length]
}

export const DICE_SETTLES: readonly SoundId[] = [
  'dice-settle-d',
  'dice-settle-i',
  'dice-settle-b',
  'dice-settle',
  'dice-settle-h',
  'dice-settle-c',
  'dice-settle-g',
  'dice-settle-e',
  'dice-settle-f',
]

export const settleSound = (strength: number, nonce: number): SoundId => {
  const span = DICE_SETTLES.length - 1
  const centre = Math.round(Math.max(0, Math.min(1, strength)) * span)
  const jitter = (Math.abs(Math.trunc(nonce)) % 3) - 1
  return DICE_SETTLES[Math.max(0, Math.min(span, centre + jitter))]
}

export const diceSequence = (bank: SoundBank, dice: readonly [number, number], long = 0.95) => {
  if (long <= 0.05) {
    bank.play(settleSound(0.4, dice[0]))
    return
  }
  bank.play('dice-shake')
  for (const [beat, strength] of [[0.62, 0.8], [0.84, 0.35], [0.94, 0.05]] as const) {
    dice.forEach((value, die) => bank.play(settleSound(strength, value + die), { delay: long * beat + die * 0.022, pan: die ? 0.28 : -0.28, gain: die ? 0.85 : 1 }))
  }
}
