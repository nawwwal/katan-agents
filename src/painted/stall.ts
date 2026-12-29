import type { Resource } from '../game/types'
import { view } from './frame'
import { LOAD } from './truck'

const CLOTH = { left: [46, 532], right: [818, 1304] }
export const RIM = 806
export const rimAt = (x: number) => 784 + Math.max(0, Math.min(1282, x) - 155) * 0.032

export const slotAt = (side: 'left' | 'right', resource: Resource) => {
  const from = Math.max(CLOTH[side][0], view.side + 8)
  const to = Math.min(CLOTH[side][1], 1536 - view.side - 8)
  return from + 34 + (LOAD.indexOf(resource) + 0.5) * ((to - from - 62) / LOAD.length)
}
export const leanAt = (index: number, count: number) => count === 1 ? 675 : count === 2 ? [452, 902][index] : count === 3 ? [318, 675, 1032][index] : 240 + index * 290
