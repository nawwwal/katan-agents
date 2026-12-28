import { useEffect, useMemo, useState } from 'react'
import { useGameAudio } from './audio/useGameAudio'
import { applyAction, createGame, currentActorId, getPlayerView } from './game/engine'
import { chooseSimulationAction } from './game/simulationPolicy'
import { toDisplayState } from './game/room'
import { defaultBoardOptions, type BoardOptions, type GameAction } from './game/types'
import { useGame } from './game/useGame'
import { Arrival } from './drive/Arrival'
import { Painted } from './painted/Painted'
import type { PlacementMode } from './painted/pieces'
import { table } from './painted/table'
import { useVoyage } from './painted/voyage'
import { Lane } from './ui/Lane'
import { Dialogs } from './ui/Dialogs'
import { Hud, type DialogName } from './ui/Hud'
import { Journey, type JourneyStage } from './ui/Journey'

const freshBoardSeed = () => Math.floor(Math.random() * 0x1_00_00_00_00)
/**
 * Board actions that stage a target and wait for a confirm.
 *
 * `move-robber` is deliberately not one of them. The robber is dragged, and the
 * drag *is* the confirmation: a two-step confirm bar on top of a gesture the
 * player has already completed is exactly the interaction the client called
 * unintuitive. Clicking a legal hex commits for the same reason — it is the
 * same decision made with a different input, and it should not answer twice.
 */
const boardActionTypes = new Set<GameAction['type']>(['place-settlement', 'place-road', 'build-road', 'build-settlement', 'build-city'])
/** Board actions are identified by their target, which is all a staged one carries. */
const targetOf = (action: GameAction) => 'vertexId' in action ? action.vertexId : 'edgeId' in action ? action.edgeId : 'hexId' in action ? action.hexId : undefined
const sameTarget = (left: GameAction, right: GameAction) => left.type === right.type && targetOf(left) === targetOf(right)
const boardSector = (x: number, z: number) => {
  if (Math.hypot(x, z) < 0.7) return 'Middle'
  const sectors = ['East', 'South-east', 'South', 'South-west', 'West', 'North-west', 'North', 'North-east']
  return sectors[(Math.round(Math.atan2(z, x) / (Math.PI / 4)) + sectors.length) % sectors.length]
}

const TITLE_SEED = 91
const titleGame = () => {
  let state = createGame({ seed: TITLE_SEED, privateRandomSeed: 7, controllers: ['agent', 'agent', 'agent', 'agent'], names: ['Asha', 'Marlow', 'Ansel', 'Wren'] })
  for (let step = 0; step < 260 && Object.keys(state.buildings).length < 14 && state.phase !== 'game-over'; step += 1) {
    const action = chooseSimulationAction(getPlayerView(state, currentActorId(state)))
    const result = action ? applyAction(state, action) : undefined
    if (!result?.ok) break
    state = result.state
  }
  return toDisplayState(getPlayerView(state, state.players[0].id))
}

/**
 * Dev-only visual harness. `?ui=<stage>` on the Vite dev server drives the
 * interface into a state that normally needs live opponents, so HUD, dialog
 * and summary work can be screenshotted. Stripped from production builds by
 * the `import.meta.env.DEV` guard and never reachable from the shipped app.
 */
type UiPreviewStage = 'match' | 'trade' | 'trade-sent' | 'trade-declined' | 'trade-no-takers' | 'trade-accepted' | 'trade-empty' | 'trade-response' | 'trade-watch'
  | 'cards' | 'rules' | 'history' | 'summary' | 'introduction' | 'robber' | 'victim' | 'setup' | 'crowd' | 'robbed' | 'shaded'
const UI_PREVIEW_STAGES: UiPreviewStage[] = ['match', 'trade', 'trade-sent', 'trade-declined', 'trade-no-takers', 'trade-accepted', 'trade-empty', 'trade-response', 'trade-watch',
  'cards', 'rules', 'history', 'summary', 'introduction', 'robber', 'victim', 'setup', 'crowd', 'robbed', 'shaded']

const SPOKEN: Partial<Record<GameAction['type'], string>> = { 'place-settlement': 'build a house', 'build-settlement': 'build a house', 'place-road': 'lay a road', 'build-road': 'lay a road', 'build-city': 'grow a town', 'move-robber': 'send the giant' }

const uiPreviewStage = (): UiPreviewStage | undefined => {
  if (!import.meta.env.DEV) return undefined
  const value = new URLSearchParams(window.location.search).get('ui')
  return UI_PREVIEW_STAGES.find((stage) => stage === value)
}

const buildUiPreview = (stage: UiPreviewStage) => {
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
    return { game: toDisplayState(getPlayerView(state, you.id)), viewerPlayerId: you.id }
  }
  if (stage === 'setup') {
    // Whoever the snake order actually starts with, not seat zero. A fresh game
    // does not always open on the human, and viewing it from a seat that cannot
    // act returns an empty legal set, which looks exactly like a broken board.
    const opener = currentActorId(state) ?? state.players[0].id
    return { game: toDisplayState(getPlayerView(state, opener)), viewerPlayerId: opener }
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
  state.players[0].development = ['knight', 'knight', 'year-of-plenty', 'victory-point']
  state.players[1].playedKnights = 3
  state.largestArmy = { playerId: state.players[1].id, size: 3 }
  state.longestRoad = { playerId: state.players[0].id, length: 5 }
  if (stage === 'summary') {
    state.phase = 'game-over'
    state.winnerId = state.players[0].id
  }
  // Trade is the one surface whose states cannot be reached by clicking in a
  // harness with no live opponents, so each is pinned to its own stage.
  const [you, marlow, ansel] = state.players
  const offer = { fromPlayerId: you.id, toPlayerId: marlow.id, give: { lumber: 2 }, receive: { ore: 1 } }
  if (stage === 'trade-sent') {
    state.pendingTrade = offer
    state.phase = 'trade-response'
    state.actingPlayerId = marlow.id
  }
  if (stage === 'trade-declined' || stage === 'trade-no-takers') {
    state.events.push({ id: `ev-${state.revision}-9`, revision: state.revision, type: 'trade-rejected', message: `${marlow.name} declined ${you.name}'s trade.`, playerId: marlow.id, trade: offer })
  }
  if (stage === 'trade-no-takers') {
    state.events.push({ id: `ev-${state.revision}-10`, revision: state.revision, type: 'trade-rejected', message: `${ansel.name} declined ${you.name}'s trade.`, playerId: ansel.id, trade: { ...offer, toPlayerId: ansel.id } })
  }
  if (stage === 'trade-accepted') {
    state.events.push({ id: `ev-${state.revision}-9`, revision: state.revision, type: 'trade-accepted', message: `${marlow.name} accepted ${you.name}'s trade.`, playerId: marlow.id, trade: offer })
  }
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
      game: toDisplayState(getPlayerView(state, you.id)), viewerPlayerId: you.id,
      presentation: { revision, actionType: stage === 'robbed' ? 'steal-from' as const : 'roll-dice' as const, events: [event], resourceDeltas: { [you.id]: stage === 'robbed' ? { wool: -1 } : {} }, awardChanges: [] },
    }
  }
  const view = getPlayerView(state, state.players[0].id)
  return { game: toDisplayState(view), viewerPlayerId: state.players[0].id }
}

export default function App() {
  const initialRoomCode = useMemo(() => new URLSearchParams(window.location.search).get('room')?.toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, 6) ?? '', [])
  const { room, game, hasCredentials, viewerPlayerId, createRoom, joinRoom, start, reset, submit, error, busy, submitting, connectionState, thinkingPlayerId, agentStatuses, presentation: livePresentation } = useGame()
  // The title and create screens render a real generated island rather than one hard-coded
  // seed, and the create screen lets the host shuffle it until they like it. Generation is
  // synchronous and takes tens of microseconds, so this runs inline during render.
  const [boardSeed, setBoardSeed] = useState(freshBoardSeed)
  const [boardOptions, setBoardOptions] = useState<BoardOptions>(defaultBoardOptions)
  const previewGame = useMemo(() => {
    const preview = createGame({ seed: boardSeed, boardOptions, controllers: ['human', 'agent', 'agent'], names: ['You', 'Marlow', 'Ansel'] })
    return toDisplayState(getPlayerView(preview, preview.players[0].id))
  }, [boardSeed, boardOptions])
  const preview = useMemo(uiPreviewStage, [])
  const previewState = useMemo(() => preview ? buildUiPreview(preview) : undefined, [preview])
  const presentation = livePresentation ?? previewState?.presentation
  // A reload that still holds a seat token opens on the reconnecting shell, not
  // on the join form. The old order asked a seated player to join a room they
  // were already in, and only left that screen once a snapshot arrived, so a
  // socket that could not land left them staring at a form while holding a live
  // seat. `join` is now reached only by a room that actually refuses the token.
  const [stage, setStage] = useState<JourneyStage>(preview
    ? (preview === 'summary' || preview === 'introduction' ? preview : 'match')
    : hasCredentials ? 'reconnecting' : initialRoomCode ? 'join' : 'title')
  const [dialog, setDialog] = useState<DialogName>(preview?.startsWith('trade') && preview !== 'trade-response' && preview !== 'trade-watch'
    ? 'trade'
    : preview === 'cards' || preview === 'rules' || preview === 'history' ? preview : null)
  const [placementMode, setPlacementMode] = useState<PlacementMode>(null)
  const [pendingAction, setPendingAction] = useState<GameAction>()
  const opening = useMemo(titleGame, [])
  const unknown = !['title', 'join', 'create'].includes(stage) && !(stage === 'lobby' && room?.boardSeed === boardSeed)
  const displayedGame = game ?? previewState?.game ?? (unknown ? opening : previewGame)
  const actorId = game ? currentActorId(game) : undefined
  const viewerMustAct = Boolean(game && actorId === viewerPlayerId && game.phase !== 'game-over')
  // Two different questions. `yourMove` is "the board is yours to act on", which
  // stays true across a submit so the affordance layer holds instead of blinking
  // out for the length of a round trip. `interactive` is "a new action will be
  // accepted right now", which is what actually guards the send.
  // The visual harness has no room and no server, so the live test would make
  // every board affordance dead on exactly the screens the harness exists to
  // photograph. A preview seat always has the move.
  const previewLive = Boolean(previewState) && preview !== 'summary'
  const yourMove = previewLive || (stage === 'match' && room?.status === 'playing' && viewerMustAct && connectionState === 'connected')
  const interactive = yourMove && !submitting
  const boardActions = yourMove ? displayedGame.legalActions.filter((action) => boardActionTypes.has(action.type) || action.type === 'move-robber') : []
  // The old call passed `stage === 'summary'` as "victorious", so the fanfare
  // played at everyone who reached the end screen, winner or not. Split the two
  // and tell the hook which part of the app it is scoring so the ambience beds
  // match: the lobby sits at the dock, the match is out on the water.
  const finished = stage === 'summary'
  const winnerId = displayedGame.winnerId
  const audioStage = stage === 'summary' ? 'summary' : stage === 'match' ? 'play' : 'lobby'
  const { muted, setMuted } = useGameAudio(
    presentation,
    finished && Boolean(winnerId) && winnerId === viewerPlayerId,
    audioStage,
    finished && Boolean(winnerId) && winnerId !== viewerPlayerId,
  )

  useEffect(() => {
    if (!room) return
    const url = new URL(window.location.href)
    url.searchParams.set('room', room.code)
    window.history.replaceState(null, '', url)
    if (room.status === 'lobby') setStage('lobby')
    else if (room.status === 'playing') setStage((current) => current === 'lobby' || current === 'introduction' ? 'introduction' : 'match')
    else setStage('summary')
  }, [room?.code, room?.status])

  // Losing the credentials is the room refusing the seat: the hook clears them
  // only on `invalid_seat_token` or `room_not_found`. That, and only that, is
  // what turns the reconnecting shell into the join form. Every other failure
  // keeps retrying behind the shell with the seat still held.
  useEffect(() => {
    if (hasCredentials) return
    setStage((current) => room || current === 'reconnecting' ? 'join' : current)
    if (!room) return
    setDialog(null)
    setPlacementMode(null)
    setPendingAction(undefined)
  }, [hasCredentials, room])

  // The trade table survives the handoff to the other seat. An offer you sent is
  // still your offer while they think about it, and a declined one has to come
  // back to a live table so it can be retargeted rather than simply vanishing.
  const offerOut = Boolean(game?.pendingTrade && viewerPlayerId && game.pendingTrade.fromPlayerId === viewerPlayerId)

  useEffect(() => {
    if (preview) return
    if (viewerMustAct && game?.phase === 'action') return
    setPlacementMode(null)
    if (!viewerMustAct && !offerOut) setDialog(null)
    if (!viewerMustAct) setPendingAction(undefined)
  }, [game?.phase, viewerMustAct])

  // Clear a staged placement when the server has made it impossible, never on
  // every revision. Any other seat acting used to wipe a human's mid-decision
  // preview, which is the same class of bug the discard dialog had.
  useEffect(() => {
    if (!pendingAction || !game) return
    if (!game.legalActions.some((action) => sameTarget(action, pendingAction))) setPendingAction(undefined)
  }, [game?.revision])

  const act = (action: GameAction) => {
    if (!interactive) return false
    if (boardActionTypes.has(action.type)) {
      setPendingAction(action)
      return true
    }
    const sent = submit(action)
    if (sent && ['build-road', 'build-settlement', 'build-city'].includes(action.type)) setPlacementMode(null)
    return sent
  }

  const confirmPendingAction = () => {
    if (!pendingAction || !interactive) return
    if (submit(pendingAction) && ['build-road', 'build-settlement', 'build-city'].includes(pendingAction.type)) setPlacementMode(null)
    setPendingAction(undefined)
  }

  const describeBoardAction = (action: GameAction, option: number, total: number) => {
    const game = displayedGame
    const describeHexes = (hexIds: string[]) => hexIds.map((hexId) => {
      const tile = game.board.hexes.find((candidate) => candidate.id === hexId)
      return tile ? `${tile.terrain}${tile.number ? ` ${tile.number}` : ''}` : undefined
    }).filter(Boolean).join(', ')
    let description = SPOKEN[action.type] ?? action.type.replaceAll('-', ' ')
    let point: { x: number; z: number } | undefined
    if ('vertexId' in action) {
      const vertex = game.board.vertices[action.vertexId]
      point = vertex
      description = `${description} beside ${describeHexes(vertex?.hexes ?? [])}`
    }
    if ('edgeId' in action) {
      const edge = game.board.edges[action.edgeId]
      if (edge) {
        const [a, b] = edge.vertices.map((id) => game.board.vertices[id])
        point = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }
      }
      description = `${description} between ${describeHexes(edge?.hexes ?? [])}`
    }
    if ('hexId' in action) {
      const tile = game.board.hexes.find((candidate) => candidate.id === action.hexId)
      point = tile
      description = `${description} to ${tile ? `${tile.terrain}${tile.number ? ` ${tile.number}` : ''}` : 'another tile'}`
    }
    return `${description}. ${point ? `${boardSector(point.x, point.z)}. ` : ''}Spot ${option + 1} of ${total}`
  }

  const returnToTitle = () => {
    reset()
    setStage('title')
    setDialog(null)
    setPlacementMode(null)
    setPendingAction(undefined)
    const url = new URL(window.location.href)
    url.searchParams.delete('room')
    window.history.replaceState(null, '', url)
  }

  const create = async (name: string, seatsTotal: 3 | 4) => {
    const created = await createRoom(name, seatsTotal, boardSeed, boardOptions)
    if (created) setStage('lobby')
    return created
  }

  const join = async (code: string, name: string) => {
    const joined = await joinRoom(code, name)
    if (joined) setStage('lobby')
    return joined
  }

  const away = useVoyage() !== 'home'
  const startMatch = () => { if (start()) setStage('introduction') }
  const hudError = error ?? (connectionState === 'reconnecting' ? 'Reconnecting to the room…' : connectionState === 'connecting' ? 'Connecting to the room…' : undefined)

  return <main className="game-shell" data-away={away || undefined}>
    <Painted game={displayedGame} placementMode={placementMode} pendingAction={pendingAction} presentation={presentation} cinematic={stage !== 'match'} onAction={act} onConfirm={confirmPendingAction} interactive={yourMove} viewerPlayerId={viewerPlayerId ?? previewState?.viewerPlayerId} />
    {stage === 'match' && (game ?? previewState?.game) && (viewerPlayerId ?? previewState?.viewerPlayerId) ? <><Hud
      game={(game ?? previewState!.game)}
      humanId={(viewerPlayerId ?? previewState!.viewerPlayerId)}
      thinkingPlayerId={thinkingPlayerId}
      agentStatuses={agentStatuses}
      presentation={presentation}
      placementMode={placementMode}
      dialog={dialog}
      pendingAction={pendingAction}
      error={hudError}
      onDialog={setDialog}
      onPlacementMode={(mode) => { setPendingAction(undefined); setPlacementMode(mode) }}
      onAction={act}
      onConfirmAction={confirmPendingAction}
      onCancelAction={() => {
        const target = pendingAction ? targetOf(pendingAction) : ''
        setPendingAction(undefined)
        if (document.activeElement?.matches(':focus-visible')) requestAnimationFrame(() => document.querySelector<HTMLElement>(`.board-targets [data-target="${target}"]`)?.focus())
      }}
    />
    <Dialogs game={(game ?? previewState!.game)} humanId={(viewerPlayerId ?? previewState!.viewerPlayerId)} dialog={dialog} agentStatuses={agentStatuses} muted={muted} onMuted={setMuted} onLeave={returnToTitle} onDialog={setDialog} onClose={() => setDialog(null)} onAction={act} /></> : null}
    {away ? <Lane yourMove={yourMove} /> : null}
    {yourMove ? <div className="sr-only board-targets" role="group" aria-label="Board targets">
      {boardActions.map((action, index) => {
        const target = targetOf(action) ?? index
        const mode = action.type === 'build-road' ? 'road' : action.type === 'build-settlement' ? 'settlement' : action.type === 'build-city' ? 'city' : undefined
        return <button
          key={`${action.type}-${target}`}
          className="prop" data-prop="slate" data-target={target}
          onClick={() => act(action)}
          onFocus={() => { table.hint = String(target); if (mode) setPlacementMode(mode) }}
          onBlur={() => { if (table.hint === String(target)) table.hint = undefined }}
        >{describeBoardAction(action, index, boardActions.length)}</button>
      })}
    </div> : null}
    <Journey
      stage={stage}
      room={room}
      game={game ?? previewState?.game}
      viewerPlayerId={viewerPlayerId ?? previewState?.viewerPlayerId}
      busy={busy}
      connectionState={connectionState}
      error={error}
      initialRoomCode={initialRoomCode}
      boardSeed={boardSeed}
      boardOptions={boardOptions}
      boardRelaxed={previewGame.board.generation.relaxed}
      onShuffleBoard={() => setBoardSeed(freshBoardSeed())}
      onBoardSeed={setBoardSeed}
      onBoardOptions={setBoardOptions}
      onCreate={create}
      onBack={returnToTitle}
      onStart={startMatch}
      onEnter={() => setStage('match')}
      onRematch={startMatch}
    />
    <Arrival stage={stage === 'title' || stage === 'join' ? stage : 'away'} busy={busy} error={error} initialRoomCode={initialRoomCode} onChoose={setStage} onJoin={join} onBack={returnToTitle} />
  </main>
}
