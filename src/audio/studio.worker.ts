import { CALLS, LOOPS } from './air'
import { impulse, type Stereo } from './synth'
import type { Order } from './studio'

const make = (order: Order): Stereo => order.kind === 'loop' ? LOOPS[order.name]() : order.kind === 'call' ? CALLS[order.name][order.variant]() : impulse(order.rate)

self.onmessage = ({ data }: MessageEvent<{ id: number; order: Order }>) => {
  const sound = make(data.order)
  self.postMessage({ id: data.id, sound }, { transfer: sound.map((side) => side.buffer) })
}
