import type { GameDisplayState, Resource } from '../game/types'
import type { Piece } from './pieces'

export const LOAD: Resource[] = ['grain', 'wool', 'lumber', 'brick', 'ore']
const GOOD: Record<Resource, { art: string; tall: number; wide: number; across: number }> = {
  grain: { art: 'sheaf', tall: 158, wide: 124, across: 3 },
  wool: { art: 'fleece', tall: 98, wide: 106, across: 2 },
  lumber: { art: 'logs', tall: 92, wide: 120, across: 2 },
  brick: { art: 'brick', tall: 62, wide: 88, across: 2 },
  ore: { art: 'ore', tall: 86, wide: 94, across: 2 },
}
export const BED = { left: 74, right: 968, dice: 1068, bell: 1216 }
export const lipAt = (x: number) => 898 + (x - 55) * 0.022

export const pilesOf = (held: Record<Resource, number>) => {
  const shown = LOAD.filter((resource) => held[resource] > 0)
  const pitch = Math.min(206, (BED.right - BED.left) / Math.max(1, shown.length))
  return shown.map((resource, index) => ({ resource, count: held[resource], x: BED.left + pitch * (index + 0.5), room: pitch - 12 }))
}

export const truckPieces = (game: GameDisplayState, held: Record<Resource, number>, spend: Partial<Record<Resource, number>> = {}): Piece[] => {
  const goods = pilesOf(held).flatMap(({ resource, count, x, room }) => {
    const { art, tall, wide, across } = GOOD[resource]
    const most = Math.min(count, across * 3)
    const step = across > 1 ? Math.min(wide * 0.86, (room - wide) / (across - 1)) : 0
    const leaving = spend[resource] ?? 0
    return Array.from({ length: most }, (_, index): Piece => {
      const row = Math.floor(index / across)
      const wideRow = Math.min(across, most - row * across)
      const at = x + ((index % across) - (wideRow - 1) / 2) * step
      return { kind: 'cut', art, x: at, y: lipAt(at) + 8 - row * tall * (resource === 'brick' ? 0.62 : 0.44) - (index >= most - leaving ? 18 : 0), tall, anchor: 'foot' }
    }).reverse()
  })
  const [left, right] = game.lastRoll ?? [5, 2]
  return [
    ...goods,
    { kind: 'cut', art: `die-${left}`, x: BED.dice - 44, y: lipAt(BED.dice) + 6, tall: 72, anchor: 'foot' },
    { kind: 'cut', art: `die-${right}`, x: BED.dice + 44, y: lipAt(BED.dice) + 9, tall: 72, anchor: 'foot' },
    { kind: 'cut', art: 'bell', x: BED.bell, y: lipAt(BED.bell) + 4, tall: 166, anchor: 'foot' },
  ]
}
