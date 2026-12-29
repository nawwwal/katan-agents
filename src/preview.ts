import { useMemo, useState } from 'react'
import { applyAction, createGame, currentActorId, getPlayerView } from './game/engine'
import { presentationOf, type GamePresentation } from './game/presentation'
import { toDisplayState } from './game/room'
import { chooseSimulationAction } from './game/simulationPolicy'
import { emptyResources, type GameAction, type GameState } from './game/types'

/**
 * Dev-only visual harness. `?ui=<stage>` on the Vite dev server drives the
 * interface into a state that normally needs live opponents, so HUD, dialog
 * and summary work can be screenshotted. Stripped from production builds by
 * the `import.meta.env.DEV` guard and never reachable from the shipped app.
 */
export type UiPreviewStage = 'match' | 'trade' | 'trade-sent' | 'trade-empty' | 'trade-response' | 'trade-watch'
  | 'cards' | 'rules' | 'history' | 'summary' | 'introduction' | 'robber' | 'victim' | 'setup' | 'crowd' | 'robbed' | 'shaded'
const UI_PREVIEW_STAGES: UiPreviewStage[] = ['match', 'trade', 'trade-sent', 'trade-empty', 'trade-response', 'trade-watch',
  'cards', 'rules', 'history', 'summary', 'introduction', 'robber', 'victim', 'setup', 'crowd', 'robbed', 'shaded']

type Preview = { state: GameState; viewerPlayerId: string; presentation?: GamePresentation }

const uiPreviewStage = (): UiPreviewStage | undefined => {
  if (!import.meta.env.DEV) return undefined
  const value = new URLSearchParams(window.location.search).get('ui')
  return UI_PREVIEW_STAGES.find((stage) => stage === value)
}

const buildUiPreview = (stage: UiPreviewStage): Preview => {
  let state = createGame({ seed: 28, privateRandomSeed: 7, controllers: ['human', 'agent', 'agent'], names: ['Wren', 'Marlow', 'Ansel'] })
  // The densest legal set in the game: a fresh board offers the first seat all
  // fifty corners at once. It is the state the marker language is hardest in,
  // and the one a hit-area regression would show up in first, so it gets to be
  // reachable rather than reachable-only-by-starting-a-real-match.
  if (stage === 'crowd') {
    let tick = 0
    const random = () => { tick += 1; return ((tick * 9301 + 49297) % 233280) / 233280 }
    state = createGame({ seed: 77, privateRandomSeed: 7, controllers: ['human', 'agent', 'agent', 'agent'], names: ['Wren', 'Marlow', 'Ansel', 'Ivo'] })
    for (let turn = 0; turn < 420 && state.phase !== 'game-over'; turn += 1) {
      const seat = currentActorId(state)
      const choice = seat ? chooseSimulationAction(getPlayerView(state, seat)) : undefined
      const next = choice ? applyAction(state, choice, random) : undefined
      if (!next?.ok) break
      state = next.state
    }
    const [you] = state.players
    you.resources = { brick: 9, lumber: 9, ore: 9, grain: 9, wool: 9 }
    state.phase = 'action'
    state.pendingTrade = undefined
    state.activePlayerIndex = 0
    state.actingPlayerId = undefined
    return { state, viewerPlayerId: you.id }
  }
  if (stage === 'setup') {
    // Whoever the snake order actually starts with, not seat zero. A fresh game
    // does not always open on the human, and viewing it from a seat that cannot
    // act returns an empty legal set, which looks exactly like a broken board.
    const opener = currentActorId(state) ?? state.players[0].id
    return { state, viewerPlayerId: opener }
  }
  // Deterministic source so the harness renders the same state on every load.
  let tick = 0
  const random = () => { tick += 1; return ((tick * 9301 + 49297) % 233280) / 233280 }
  const advance = (action: GameAction) => {
    const result = applyAction(state, action, random)
    if (result.ok) state = result.state
    return result.ok
  }
  // Walk the snake setup with a spread of legal placements so the board fills out.
  for (let step = 0; step < 40 && state.phase.startsWith('setup'); step += 1) {
    const action = state.legalActions[Math.min(step * 3, state.legalActions.length - 1)]
    if (!action || !advance(action)) break
  }
  // Hand the turn to the viewer so the build and turn rails are exercised.
  for (let guard = 0; guard < 8 && currentActorId(state) !== state.players[0].id; guard += 1) {
    if (state.legalActions.some((action) => action.type === 'roll-dice')) advance({ type: 'roll-dice', dice: [3, 5] })
    const end = state.legalActions.find((action) => action.type === 'end-turn')
    if (!end || !advance(end)) break
  }
  if (state.legalActions.some((action) => action.type === 'roll-dice')) advance({ type: 'roll-dice', dice: [3, 5] })
  // Clear any robber or discard interruption so the preview lands in the build phase.
  for (let guard = 0; guard < 6 && state.phase !== 'action' && state.phase !== 'game-over'; guard += 1) {
    const next = state.legalActions.find((action) => action.type !== 'end-turn')
    if (!next || !advance(next)) break
  }
  state.players[0].resources ={ brick: 4, lumber: 3, ore: 5, grain: 3, wool: 2 }
  state.players[0].development = stage === 'cards' ? ['knight', 'knight', 'road-building', 'year-of-plenty', 'monopoly', 'victory-point'] : ['knight', 'knight', 'year-of-plenty', 'victory-point']
  state.players[1].playedKnights = 3
  state.largestArmy = { playerId: state.players[1].id, size: 3 }
  state.longestRoad = { playerId: state.players[0].id, length: 5 }
  if (stage === 'summary') {
    state.phase = 'game-over'
    state.winnerId = state.players[0].id
  }
  const [you, marlow, ansel] = state.players
  if (stage === 'trade-sent') advance({ type: 'offer-trade', trade: { fromPlayerId: you.id, toPlayerId: marlow.id, give: { ...emptyResources(), lumber: 2 }, receive: { ...emptyResources(), ore: 1 } } })
  if (stage === 'trade-empty') state.players[0].resources = { brick: 0, lumber: 0, ore: 0, grain: 0, wool: 0 }
  // The two halves of the seven. Neither can be reached by clicking: a seven is
  // the dice's business and the harness has no dice. `legalActions` is derived
  // in `getPlayerView`, so setting the phase is enough to get the real set.
  if (stage === 'robber') {
    state.phase = 'move-robber'
    state.actingPlayerId = you.id
  }
  if (stage === 'victim') {
    state.phase = 'choose-victim'
    state.actingPlayerId = you.id
    // Park the robber where the choice is actually interesting: the hex with
    // the most rivals built on it. The desert it starts on usually touches
    // nobody, and a preview of an empty decision is not a preview.
    const rivalsOn = (hexId: string) => new Set(Object.entries(state.buildings)
      .filter(([vertexId, building]) => building.playerId !== you.id && state.board.vertices[vertexId]?.hexes.includes(hexId))
      .map(([, building]) => building.playerId))
    const best = state.board.hexes.reduce((chosen, tile) => rivalsOn(tile.id).size > rivalsOn(chosen.id).size ? tile : chosen, state.board.hexes[0])
    state.board.robberHexId = best.id
    state.robberVictims = [...rivalsOn(best.id)]
  }
  if (stage === 'trade-response') {
    state.pendingTrade = { fromPlayerId: marlow.id, toPlayerId: you.id, give: { ore: 3 }, receive: { grain: 1, wool: 1 } }
    state.phase = 'trade-response'
    state.actingPlayerId = you.id
  }
  if (stage === 'trade-watch') {
    state.pendingTrade = { fromPlayerId: marlow.id, toPlayerId: ansel.id, give: { brick: 1 }, receive: { wool: 2 } }
    state.phase = 'trade-response'
    state.actingPlayerId = ansel.id
  }
  if (stage === 'robbed' || stage === 'shaded') {
    const shaded = state.board.hexes.find((tile) => tile.number && tile.number !== 7 && tile.vertices.some((vertexId) => state.buildings[vertexId]?.playerId === you.id))
    if (stage === 'shaded' && shaded?.number) {
      state.board.robberHexId = shaded.id
      state.lastRoll = [Math.floor(shaded.number / 2), Math.ceil(shaded.number / 2)]
    }
    const revision = state.revision
    const event = stage === 'robbed'
      ? { id: 'preview', revision, type: 'robbery', playerId: marlow.id, message: `${marlow.name} took a card from ${you.name}.` }
      : { id: 'preview', revision, type: 'dice', playerId: you.id, message: '' }
    return {
      state, viewerPlayerId: you.id,
      presentation: { revision, actionType: stage === 'robbed' ? 'steal-from' as const : 'roll-dice' as const, events: [event], resourceDeltas: { [you.id]: stage === 'robbed' ? { wool: -1 } : {} }, awardChanges: [] },
    }
  }
  return { state, viewerPlayerId: state.players[0].id }
}

const seen = ({ state, viewerPlayerId }: Preview) => toDisplayState(getPlayerView(state, viewerPlayerId))

export const usePreview = () => {
  const stage = useMemo(uiPreviewStage, [])
  const [preview, setPreview] = useState(() => stage ? buildUiPreview(stage) : undefined)
  const game = useMemo(() => preview && seen(preview), [preview])
  const play = (from: Preview, action: GameAction) => {
    const result = applyAction(from.state, action)
    if (!result.ok) return false
    const next: Preview = { state: result.state, viewerPlayerId: from.viewerPlayerId }
    next.presentation = presentationOf(seen(from), seen(next), from.viewerPlayerId)
    setPreview(next)
    const actor = currentActorId(next.state)
    if (!actor || actor === next.viewerPlayerId || next.state.phase === 'game-over') return true
    setTimeout(() => {
      const view = getPlayerView(next.state, actor)
      const answers = view.legalActions.filter((candidate) => candidate.type === 'respond-trade')
      const answer = answers.find((candidate) => candidate.type === 'respond-trade' && candidate.accept === (actor !== next.state.players[2]?.id)) ?? answers[0] ?? chooseSimulationAction(view)
      if (answer) play(next, answer)
    }, 1500)
    return true
  }
  return preview && game && stage ? { stage, game, viewerPlayerId: preview.viewerPlayerId, presentation: preview.presentation, send: (action: GameAction) => play(preview, action) } : undefined
}
