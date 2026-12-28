import { CALLS, LOOPS } from './air'
import { record } from './studio'
import { soundBank, type Output } from './soundbank'
import { RATE, type Stereo } from './synth'

export const scape = { distance: 900, sea: 0, forest: 0, village: 0, pasture: 0, moving: 0, awake: false }

type Layer = keyof typeof LOOPS
type Call = keyof typeof CALLS
type Strip = { source: AudioBufferSourceNode; tone: BiquadFilterNode; gain: GainNode }
type Live = {
  output: Output
  master: GainNode
  strips: Map<Layer, Strip>
  calls: Map<string, AudioBuffer>
  asked: Set<string>
  due: Record<Call, number>
  timer: ReturnType<typeof setInterval> | undefined
  unwatch: () => void
}

const EVERY: Record<Call, readonly [number, number]> = { blackbird: [6, 14], lark: [11, 24], gull: [13, 30], bell: [40, 80] }

let live: Live | undefined
let sounding = true
let tense = false
let quietUntil = 0

const clamp = (value: number) => (Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0)
const smooth = (from: number, to: number, value: number) => {
  const u = clamp((value - from) / (to - from))
  return u * u * (3 - 2 * u)
}

export const scapeMix = (at: typeof scape) => {
  const distance = at.awake ? at.distance : 900
  const near = 1 - smooth(20, 70, distance)
  const high = smooth(110, 650, distance)
  const roof = Math.max(0, 1 - near - high)
  const sea = at.awake ? clamp(at.sea) : 0
  const forest = at.awake ? clamp(at.forest) : 0
  const village = at.awake ? clamp(at.village) : 0
  const pasture = at.awake ? clamp(at.pasture) : 0
  const moving = at.awake ? clamp(at.moving) : 0
  const shore = sea * (1 - high)
  return {
    gain: {
      wind: 0.34 * high + 0.12 * roof + 0.035 * near + 0.1 * moving,
      breeze: 0.04 * high + 0.19 * roof + 0.08 * near + 0.06 * moving,
      sea: Math.max(0.07 * high, shore * (0.14 + 0.2 * near + 0.08 * roof)),
      leaves: (0.17 * near + 0.04 * roof) * Math.max(forest, 0.35 * village, 0.2),
      tractor: (0.05 * near + 0.035 * roof) * Math.max(village, pasture),
    } satisfies Record<Layer, number>,
    tone: {
      wind: 900 - 450 * high,
      breeze: 1500 + 1800 * near,
      sea: 550 + 5000 * shore * (0.35 + 0.65 * near),
      leaves: 8000,
      tractor: 420,
    } satisfies Record<Layer, number>,
    call: {
      blackbird: near * Math.max(forest, village, 0.3),
      lark: (roof + 0.3 * near) * Math.max(pasture, 0.45),
      gull: (roof + 0.25 * near + 0.15 * high) * sea,
      bell: (roof + 0.35 * near) * Math.max(village, 0.5),
    } satisfies Record<Call, number>,
  }
}

export const CALL_LEVEL: Record<Call, number> = { blackbird: 0.085, lark: 0.045, gull: 0.05, bell: 0.1 }
export const CALL_WET: Record<Call, number> = { blackbird: 0.35, lark: 0.45, gull: 0.9, bell: 0.8 }

const toBuffer = (context: BaseAudioContext, [left, right]: Stereo, rate: number) => {
  const buffer = context.createBuffer(2, left.length, rate)
  buffer.copyToChannel(left, 0)
  buffer.copyToChannel(right, 1)
  return buffer
}

const addStrip = async (scene: Live, layer: Layer) => {
  scene.asked.add(layer)
  const loop = await record({ kind: 'loop', name: layer })
  if (live !== scene) return
  const { context } = scene.output
  const source = context.createBufferSource()
  source.buffer = toBuffer(context, loop, RATE)
  source.loop = true
  const tone = context.createBiquadFilter()
  tone.type = 'lowpass'
  const gain = context.createGain()
  gain.gain.value = 0
  source.connect(tone).connect(gain).connect(scene.master)
  source.start(0, Math.random() * source.buffer.duration)
  scene.strips.set(layer, { source, tone, gain })
}

const sing = (scene: Live, call: Call, strength: number, variant = Math.floor(Math.random() * CALLS[call].length)) => {
  const { context, reverb } = scene.output
  const key = `${call}${variant}`
  const buffer = scene.calls.get(key)
  if (!buffer) {
    if (scene.asked.has(key)) return
    scene.asked.add(key)
    void record({ kind: 'call', name: call, variant }).then((sound) => { scene.calls.set(key, toBuffer(context, sound, RATE)); if (live === scene && scene.timer !== undefined) sing(scene, call, strength, variant) })
    return
  }
  const source = context.createBufferSource()
  source.buffer = buffer
  source.playbackRate.value = call === 'bell' ? 1 : 0.96 + Math.random() * 0.08
  const gain = context.createGain()
  gain.gain.value = CALL_LEVEL[call] * Math.min(1, 0.4 + strength)
  const pan = context.createStereoPanner()
  pan.pan.value = (Math.random() - 0.5) * 1.4
  const wet = context.createGain()
  wet.gain.value = CALL_WET[call]
  source.connect(gain).connect(pan).connect(scene.master)
  pan.connect(wet).connect(reverb)
  source.start()
  source.onended = () => {
    for (const node of [source, gain, pan, wet]) node.disconnect()
  }
}

const wait = (call: Call) => EVERY[call][0] + Math.random() * (EVERY[call][1] - EVERY[call][0])

const tick = () => {
  const scene = live
  if (!scene) return
  const { context } = scene.output
  const now = context.currentTime
  const missing = (Object.keys(LOOPS) as Layer[]).find((layer) => !scene.asked.has(layer))
  if (missing) void addStrip(scene, missing)
  const mix = scapeMix(scape)
  const hush = now < quietUntil ? 0.35 : 1
  scene.master.gain.setTargetAtTime(hush, now, 0.6)
  const passing = 0.5 + 0.5 * smooth(-0.3, 0.5, Math.sin((now * Math.PI * 2) / 70))
  for (const [layer, strip] of scene.strips) {
    const level = mix.gain[layer] * (layer === 'tractor' ? passing : layer === 'wind' && tense ? 1.35 : 1)
    strip.gain.gain.setTargetAtTime(level, now, 0.45)
    strip.tone.frequency.setTargetAtTime(mix.tone[layer] * (tense ? 0.6 : 1), now, 0.45)
  }
  for (const call of Object.keys(CALLS) as Call[]) {
    if (now < scene.due[call]) continue
    const strength = mix.call[call]
    const silenced = strength < 0.15 || hush < 1 || (tense && call !== 'bell')
    scene.due[call] = now + (silenced ? 2 + Math.random() * 3 : wait(call))
    if (!silenced) sing(scene, call, strength)
  }
}

const run = () => {
  if (!live || live.timer !== undefined || document.hidden || !sounding) return
  live.timer = setInterval(tick, 180)
  tick()
}

const pause = () => {
  if (!live) return
  clearInterval(live.timer)
  live.timer = undefined
  const now = live.output.context.currentTime
  live.master.gain.cancelScheduledValues(now)
  live.master.gain.setTargetAtTime(0, now, 0.12)
}

export const startScape = () => {
  const output = soundBank().output()
  if (!output) return
  if (live && live.output.context !== output.context) stopScape()
  if (!live) {
    const { context } = output
    const master = context.createGain()
    master.gain.value = 0
    master.connect(output.ambience)
    const visibility = () => (document.hidden ? pause() : run())
    document.addEventListener('visibilitychange', visibility)
    const now = context.currentTime
    live = {
      output, master, strips: new Map(), calls: new Map(), asked: new Set(), timer: undefined,
      due: { blackbird: now + 2, lark: now + 5, gull: now + 4, bell: now + 9 },
      unwatch: () => document.removeEventListener('visibilitychange', visibility),
    }
  }
  run()
}

export const stopScape = () => {
  const scene = live
  if (!scene) return
  pause()
  live = undefined
  scene.unwatch()
  const end = scene.output.context.currentTime + 0.8
  for (const strip of scene.strips.values()) {
    strip.source.onended = () => { strip.source.disconnect(); strip.tone.disconnect(); strip.gain.disconnect() }
    strip.source.stop(end)
  }
  setTimeout(() => scene.master.disconnect(), 1200)
}

export const setScapeSound = (on: boolean) => {
  sounding = on
  if (!on) pause()
  else if (live) run()
  else startScape()
}

export const setScapeMood = (next: boolean) => { tense = next }

export const hushScape = (seconds: number) => {
  if (live) quietUntil = live.output.context.currentTime + seconds
}
