import { emptyResources, RESOURCES, type GameDisplayState, type Resource } from '../game/types'
import type { GamePresentation } from '../game/useGame'
import { BUILD_COSTS } from '../ui/gameVisuals'
import { nearness, type Point } from './frame'
import { GROWN } from './grow'
import shape from './island.json'
import type { Ages, Piece } from './pieces'
import { leanAt, RIM, slotAt } from './stall'
import { table } from './table'
import { GOOD, lipAt, pilesOf } from './truck'

type Flight = { resource: Resource; from: Point; to: Point; start: number; last: number; high: number; wide: number }
type Growth = { start: number; backwards: boolean }
const CORNERS = shape.corners as Record<string, number[]>
const FIELDS = shape.fields as Record<string, { at: number[] }>
const BORDERS = shape.borders as Record<string, number[][]>
const HARBOUR = { x: 1284, y: 730 }
const FLY = 0.72
const COSTS: Partial<Record<GamePresentation['actionType'], Partial<Record<Resource, number>>>> = { 'build-road': BUILD_COSTS.road, 'build-settlement': BUILD_COSTS.settlement, 'build-city': BUILD_COSTS.city, 'buy-development': BUILD_COSTS.development }
const list = (goods: Partial<Record<Resource, number>>) => RESOURCES.flatMap((resource) => Array.from({ length: goods[resource] ?? 0 }, () => resource))
const between = ([x, y]: number[], at: Point) => Math.hypot(x - at.x, y - at.y)

export const createShow = () => {
  let flights: Flight[] = []
  const growing = new Map<string, Growth>()
  const paying = new Map<string, number>()
  let told = -1

  const stage = (was: GameDisplayState | undefined, now: GameDisplayState, presentation: GamePresentation | undefined, viewer: string | undefined, crop: number, clock: number) => {
    if (!was || was.board.generation?.seed !== now.board.generation?.seed || now.revision <= was.revision || now.revision - was.revision > 4) return
    const others = now.players.filter((player) => player.id !== viewer)
    const flag = (id?: string): Point => table.laid && others.some((player) => player.id === id) ? { x: leanAt(others.findIndex((player) => player.id === id), others.length), y: RIM - 130 } : ({ x: 128 + Math.max(0, now.players.findIndex((player) => player.id === id)) * 102 + 47, y: crop + 70 })
    const heldBy = (id?: string) => now.players.find((player) => player.id === id)?.resources ?? emptyResources()
    const heldBefore = (id?: string) => was.players.find((player) => player.id === id)?.resources ?? emptyResources()
    const pile = (id: string | undefined, resource: Resource, before: boolean): Point => {
      if (id !== viewer) return flag(id)
      if (table.laid) return { x: slotAt(before ? 'left' : 'right', resource), y: 840 }
      const { x } = pilesOf(before ? heldBefore(id) : heldBy(id)).find((heap) => heap.resource === resource) ?? { x: 520 }
      return { x, y: lipAt(x) - 40 }
    }
    const send = (resource: Resource, from: Point, to: Point, start: number) => flights.push({ resource, from, to, start, last: FLY + Math.hypot(to.x - from.x, to.y - from.y) / 2600, high: 70 + Math.hypot(to.x - from.x, to.y - from.y) * 0.22, wide: 1 })
    const events = presentation && presentation.revision === now.revision && told !== now.revision ? presentation.events : []
    told = now.revision
    const mine = Object.fromEntries(Object.entries(was.buildings).map(([id]) => [id, true]))
    const lands: Array<{ id: string; at: Point }> = []
    for (const [id, owner] of Object.entries(now.roadOwners)) {
      if (was.roadOwners[id]) continue
      const path = BORDERS[id]
      const joins = (at: number[]) => Object.entries(now.buildings).some(([vertex, home]) => home.playerId === owner && between(CORNERS[vertex], { x: at[0], y: at[1] }) < 26) || Object.entries(was.roadOwners).some(([edge, who]) => who === owner && [BORDERS[edge][0], BORDERS[edge].at(-1)!].some((end) => between(end, { x: at[0], y: at[1] }) < 16))
      growing.set(id, { start: clock, backwards: !joins(path[0]) && joins(path.at(-1)!) })
      const [x, y] = path[Math.floor(path.length / 2)]
      lands.push({ id, at: { x, y } })
    }
    for (const [id, home] of Object.entries(now.buildings)) {
      if (mine[id] && was.buildings[id].type === home.type) continue
      growing.set(id, { start: clock, backwards: false })
      lands.push({ id, at: { x: CORNERS[id][0], y: CORNERS[id][1] } })
    }
    if (now.phase === 'game-over' && was.phase !== 'game-over') {
      const winner = { x: leanAt(1, now.players.length), y: RIM - 120 }
      now.board.hexes.toSorted((a, b) => between(FIELDS[a.id].at, winner) - between(FIELDS[b.id].at, winner)).forEach((tile, i) => {
        paying.set(tile.id, clock + 0.5 + i * 0.09)
        if (tile.terrain === 'desert') return
        const [x, y] = FIELDS[tile.id].at
        for (let round = 0; round < 3; round += 1) send(tile.terrain, { x: x + (round - 1) * 26, y }, winner, clock + 0.6 + i * 0.09 + round * 0.5)
      })
    }
    let line = 0
    for (const event of events) {
      const kind = presentation!.actionType
      if (event.type === 'dice' && now.lastRoll) {
        const sum = now.lastRoll[0] + now.lastRoll[1]
        for (const tile of now.board.hexes) {
          if (tile.number !== sum || tile.id === was.board.robberHexId || tile.terrain === 'desert') continue
          const resource = ({ grain: 'grain', wool: 'wool', lumber: 'lumber', brick: 'brick', ore: 'ore' } as const)[tile.terrain]
          const [x, y] = FIELDS[tile.id].at
          paying.set(tile.id, clock)
          for (const vertex of tile.vertices) {
            const home = now.buildings[vertex]
            if (!home) continue
            const [hx, hy] = CORNERS[vertex]
            for (let i = 0; i < (home.type === 'city' ? 2 : 1); i += 1) { send(resource, { x: x + (hx - x) * 0.35, y: y + (hy - y) * 0.35 }, pile(home.playerId, resource, false), clock + 0.25 + line * 0.11); line += 1 }
          }
        }
      }
      const cost = COSTS[kind]
      const spot = lands[0]?.at ?? (event.type === 'development-bought' ? { x: 1365, y: crop + 80 } : undefined)
      if (cost && spot && (event.type.endsWith('-built') || event.type === 'development-bought') && was.phase === 'action') {
        const goods = list(cost)
        goods.forEach((resource, i) => send(resource, pile(event.playerId, resource, true), { x: spot.x + (i - goods.length / 2) * 7, y: spot.y }, clock + i * 0.09))
        const wait = 0.5 + goods.length * 0.09
        const own = event.playerId === viewer
        lands.forEach(({ id }) => { const growth = growing.get(id)!; const isLane = Boolean(now.roadOwners[id]); growing.set(id, { ...growth, start: clock + wait - (own && !isLane ? 0.45 : 0) }) })
      }
      if (event.type === 'trade-accepted') {
        const deal = event.trade ?? was.pendingTrade
        if (deal) {
          list(deal.give).forEach((resource, i) => send(resource, pile(deal.fromPlayerId, resource, true), pile(deal.toPlayerId, resource, false), clock + 0.1 + i * 0.12))
          list(deal.receive).forEach((resource, i) => send(resource, pile(deal.toPlayerId, resource, true), pile(deal.fromPlayerId, resource, false), clock + 0.35 + i * 0.12))
        }
      }
      if (kind === 'maritime-trade' || kind === 'steal-from' || kind === 'choose-monopoly' || kind === 'choose-year-of-plenty' || kind === 'discard') {
        const change = presentation!.resourceDeltas[viewer ?? ''] ?? {}
        const other = kind === 'steal-from' ? event.playerId === viewer ? flag(was.players.find((player) => player.resourceCount > (now.players.find((next) => next.id === player.id)?.resourceCount ?? 0))?.id) : flag(event.playerId) : kind === 'choose-monopoly' ? flag(event.playerId === viewer ? now.players.find((player) => player.id !== viewer)?.id : event.playerId) : HARBOUR
        let i = 0
        for (const resource of RESOURCES) {
          const by = change[resource] ?? 0
          for (let n = 0; n < Math.min(8, Math.abs(by)); n += 1) { send(resource, by < 0 ? pile(viewer, resource, true) : other, by < 0 ? other : pile(viewer, resource, false), clock + (by > 0 ? 0.35 : 0) + i * 0.09); i += 1 }
        }
        break
      }
    }
  }

  const ages = (clock: number): Ages => ({
    of: (id) => { const growth = growing.get(id); return growth ? Math.max(0, clock - growth.start) : GROWN },
    backwards: (id) => growing.get(id)?.backwards ?? false,
    pulse: (id) => { const start = paying.get(id); if (start === undefined) return 1; const u = Math.max(0, Math.min(1, (clock - start) / 0.9)); return 1.0001 + 0.42 * Math.sin(Math.min(1, u) * Math.PI) * (1 - u * 0.3) },
    lamp: (id) => { const start = paying.get(id); if (start === undefined) return 0; const u = Math.max(0, (clock - start) / 1.5); return Math.min(1, u * 12) * Math.max(0, 1 - u) ** 0.7 },
  })
  const settle = (clock: number) => {
    const before = growing.size + paying.size
    for (const [id, { start }] of growing) if (clock - start > 2.6) growing.delete(id)
    for (const [id, start] of paying) if (clock - start > 1.5) paying.delete(id)
    flights = flights.filter(({ start, last }) => clock < start + last)
    return growing.size + paying.size !== before
  }
  const goods = (clock: number): Piece[] => flights.flatMap(({ resource, from, to, start, last, high }) => {
    const t = (clock - start) / last
    if (t <= 0) return []
    const u = t * t * (3 - 2 * t)
    const [x, y] = [from.x + (to.x - from.x) * u, from.y + (to.y - from.y) * u - Math.sin(u * Math.PI) * high]
    const { art, tall } = GOOD[resource]
    const swell = 0.42 * nearness(Math.min(720, y)) * (0.7 + Math.sin(u * Math.PI) * 0.5)
    return [{ kind: 'cut', art, x, y, tall: tall * swell, anchor: 'middle', turn: Math.round(Math.sin(t * 7 + from.x) * 4) * 0.07 }]
  })
  return { stage, ages, settle, goods, get busy() { return growing.size + paying.size + flights.length > 0 }, clear: () => { flights = []; growing.clear(); paying.clear() } }
}
