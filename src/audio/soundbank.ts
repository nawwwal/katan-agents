import { CUES, type CueId } from './cues'
import { RATE, impulse } from './synth'

const BASE = '/assets/audio'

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
  | 'amb-ocean' | 'amb-island' | 'amb-forest' | 'amb-harbour' | 'amb-tension'
  | 'music-title' | 'music-match'

export type BedId = Extract<
  SoundId,
  'amb-ocean' | 'amb-island' | 'amb-forest' | 'amb-harbour' | 'amb-tension' | 'music-title' | 'music-match'
>

export type SoundSpec = {
  readonly file: string
  readonly bus: SoundBus
  readonly gain: number
  readonly loop: boolean
  readonly startle?: boolean
}

const spec = (id: SoundId, bus: SoundBus, gain: number, loop = false, startle = false): SoundSpec =>
  ({ file: `${BASE}/${id}.mp3`, bus, gain, loop, startle })

export const SOUNDS: Readonly<Record<SoundId, SoundSpec>> = {
  'dice-shake': spec('dice-shake', 'sfx', 0.063),
  'dice-tumble': spec('dice-tumble', 'sfx', 0.056),
  'dice-settle': spec('dice-settle', 'sfx', 0.112),
  'dice-settle-b': spec('dice-settle-b', 'sfx', 0.1),
  'dice-settle-c': spec('dice-settle-c', 'sfx', 0.141),
  'dice-settle-d': spec('dice-settle-d', 'sfx', 0.079),
  'dice-settle-e': spec('dice-settle-e', 'sfx', 0.178),
  'dice-settle-f': spec('dice-settle-f', 'sfx', 0.2),
  'dice-settle-g': spec('dice-settle-g', 'sfx', 0.158),
  'dice-settle-h': spec('dice-settle-h', 'sfx', 0.126),
  'dice-settle-i': spec('dice-settle-i', 'sfx', 0.089),
  'place-settlement': spec('place-settlement', 'sfx', 0.2),
  'place-settlement-alt': spec('place-settlement-alt', 'sfx', 0.2),
  'place-city': spec('place-city', 'sfx', 0.224),
  'place-city-alt': spec('place-city-alt', 'sfx', 0.224),
  'place-road': spec('place-road', 'sfx', 0.141),
  'place-road-alt': spec('place-road-alt', 'sfx', 0.141),
  'resource-gain': spec('resource-gain', 'sfx', 0.158),
  'trade-accept': spec('trade-accept', 'sfx', 0.112),
  'card-draw': spec('card-draw', 'sfx', 0.071),
  'dev-card-play': spec('dev-card-play', 'sfx', 0.112),
  'robber-move': spec('robber-move', 'sfx', 0.251, false, true),
  'robber-steal': spec('robber-steal', 'sfx', 0.178, false, true),
  'roll-seven': spec('roll-seven', 'sfx', 0.251, false, true),
  'longest-road': spec('longest-road', 'sfx', 0.2, false, true),
  'largest-army': spec('largest-army', 'sfx', 0.2, false, true),
  victory: spec('victory', 'sfx', 0.251, false, true),
  defeat: spec('defeat', 'sfx', 0.178),
  'music-victory': spec('music-victory', 'music', 0.178, false, true),
  'ui-hover': spec('ui-hover', 'sfx', 0.016),
  'ui-click': spec('ui-click', 'sfx', 0.056),
  'ui-click-soft': spec('ui-click-soft', 'sfx', 0.063),
  'ui-click-deep': spec('ui-click-deep', 'sfx', 0.089),
  'ui-open': spec('ui-open', 'sfx', 0.032),
  'ui-close': spec('ui-close', 'sfx', 0.032),
  'ui-error': spec('ui-error', 'sfx', 0.1),
  'turn-start': spec('turn-start', 'sfx', 0.112),
  notify: spec('notify', 'sfx', 0.089),
  'amb-ocean': spec('amb-ocean', 'ambience', 0.9, true),
  'amb-island': spec('amb-island', 'ambience', 0.8, true),
  'amb-forest': spec('amb-forest', 'ambience', 0.7, true),
  'amb-harbour': spec('amb-harbour', 'ambience', 0.75, true),
  'amb-tension': spec('amb-tension', 'ambience', 0.8, true),
  'music-title': spec('music-title', 'music', 0.85, true),
  'music-match': spec('music-match', 'music', 0.75, true),
}

export const SOUND_IDS = Object.keys(SOUNDS) as SoundId[]
export const BED_IDS = SOUND_IDS.filter((id): id is BedId => SOUNDS[id].loop)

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
    const [left, right] = impulse(context.sampleRate)
    const response = context.createBuffer(2, left.length, context.sampleRate)
    response.copyToChannel(left, 0)
    response.copyToChannel(right, 1)
    reverb.buffer = response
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
