import type { CALLS, LOOPS } from './air'
import type { Stereo } from './synth'

export type Order = { kind: 'loop'; name: keyof typeof LOOPS } | { kind: 'call'; name: keyof typeof CALLS; variant: number } | { kind: 'impulse'; rate: number }

let worker: Worker | undefined
let count = 0
const waiting = new Map<number, (sound: Stereo) => void>()

export const record = (order: Order) => new Promise<Stereo>((resolve) => {
  if (!worker) {
    worker = new Worker(new URL('./studio.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<{ id: number; sound: Stereo }>) => { waiting.get(data.id)?.(data.sound); waiting.delete(data.id) }
  }
  count += 1
  waiting.set(count, resolve)
  worker.postMessage({ id: count, order })
})
