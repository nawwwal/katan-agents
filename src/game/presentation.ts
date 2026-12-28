import { RESOURCES } from './types'
import type { GameAction, GameDisplayState, GameEvent, Resources } from './types'

export type GamePresentation = {
  revision: number
  actionType: GameAction['type']
  events: GameEvent[]
  resourceDeltas: Record<string, Partial<Resources>>
  awardChanges: string[]
}

const eventActionType = (event: GameEvent | undefined, previous?: GameDisplayState): GameAction['type'] | undefined => {
  if (!event) return undefined
  if (event.type === 'settlement-built') return previous?.phase === 'setup-settlement' ? 'place-settlement' : 'build-settlement'
  if (event.type === 'road-built') return previous?.phase === 'setup-road' ? 'place-road' : 'build-road'
  return ({
    dice: 'roll-dice',
    discard: 'discard',
    'robber-moved': 'move-robber',
    robbery: 'steal-from',
    'city-built': 'build-city',
    'development-bought': 'buy-development',
    'development-played': 'play-development',
    'year-of-plenty': 'choose-year-of-plenty',
    monopoly: 'choose-monopoly',
    'maritime-trade': 'maritime-trade',
    'road-building-finished': 'finish-road-building',
    'trade-offered': 'offer-trade',
    'trade-countered': 'counter-trade',
    'trade-accepted': 'respond-trade',
    'trade-rejected': 'respond-trade',
    'turn-ended': 'end-turn',
  } as Record<string, GameAction['type']>)[event.type]
}

export const presentationOf = (previous: GameDisplayState, next: GameDisplayState, viewerPlayerId: string): GamePresentation | undefined => {
  const events = next.events.filter((event) => event.revision > previous.revision)
  const ownBefore = previous.players.find((player) => player.id === viewerPlayerId)
  const ownAfter = next.players.find((player) => player.id === viewerPlayerId)
  const ownDeltas = Object.fromEntries(RESOURCES.flatMap((resource) => {
    const delta = (ownAfter?.resources[resource] ?? 0) - (ownBefore?.resources[resource] ?? 0)
    return delta ? [[resource, delta]] : []
  }))
  const actionType = events.toReversed().map((event) => eventActionType(event, previous)).find((type) => type !== undefined)
  const awardChange = (award: 'Longest Road' | 'Largest Army', holder: string | undefined) =>
    holder ? `${award} passes to ${holder}` : `${award} is unclaimed`
  const awardChanges = [
    previous.longestRoad?.playerId !== next.longestRoad?.playerId
      ? awardChange('Longest Road', next.players.find((player) => player.id === next.longestRoad?.playerId)?.name)
      : undefined,
    previous.largestArmy?.playerId !== next.largestArmy?.playerId
      ? awardChange('Largest Army', next.players.find((player) => player.id === next.largestArmy?.playerId)?.name)
      : undefined,
  ].filter((change): change is string => Boolean(change))
  return actionType && {
    revision: next.revision,
    actionType,
    events,
    resourceDeltas: { [viewerPlayerId]: ownDeltas },
    awardChanges,
  }
}
