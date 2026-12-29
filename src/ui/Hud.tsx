import { useState } from 'react'
import { currentActorId } from '../game/engine'
import { visibleScore } from '../game/room'
import type { AgentStatus, GameAction, GameDisplayState, Resource } from '../game/types'
import type { GamePresentation } from '../game/useGame'
import { RESOURCES, emptyResources } from '../game/types'
import type { PlacementMode } from '../painted/pieces'
import { harbourAt } from '../painted/quay'
import { table } from '../painted/table'
import { bedAt, lipAt, pilesOf } from '../painted/truck'
import { voyage } from '../painted/voyage'
import { Person, useFaces } from './Cast'
import { Frame } from './Frame'
import { Tag } from './Slate'
import { BUILD_COSTS, DEVELOPMENT_ART, DEVELOPMENT_NAME, DEVELOPMENT_SHORT, RESOURCE_LABEL, describeHarbour, describeResources, resourceTotal } from './gameVisuals'
import { useControlSound } from './uiSound'

export type DialogName = 'trade' | 'cards' | 'rules' | 'history' | null

type HudProps = {
  game: GameDisplayState
  humanId: string
  thinkingPlayerId?: string
  agentStatuses: Record<string, AgentStatus>
  presentation?: GamePresentation
  placementMode: PlacementMode
  dialog: DialogName
  pendingAction?: GameAction
  error?: string
  onDialog: (dialog: DialogName) => void
  onPlacementMode: (mode: PlacementMode) => void
  onAction: (action: GameAction) => void
  onConfirmAction: () => void
  onCancelAction: () => void
}

const ASK: Partial<Record<GameDisplayState['phase'], string>> = {
  'setup-settlement': 'Pick a corner for a house.',
  'setup-road': 'Lay a road from that house.',
  'pre-roll': 'Roll the dice.',
  action: 'Build, trade, or ring the bell.',
  discard: 'You hold more than seven. Put half back.',
  'move-robber': 'Pick a field for the robber. That field stops paying.',
  'choose-victim': 'Choose who to take a card from.',
  'road-building': 'Lay two roads for free.',
  'year-of-plenty': 'Take any two goods.',
  monopoly: 'Name one good. Everyone hands you theirs.',
  'trade-response': 'You have an offer.',
  'game-over': 'The game is over.',
}
const PLACING: Record<'road' | 'settlement' | 'city', string> = {
  road: 'Pick a lane for the road.',
  settlement: 'Pick a corner for the house.',
  city: 'Pick a house to grow into a town.',
}

const name = (game: GameDisplayState, id?: string) => game.players.find((player) => player.id === id)?.name ?? 'someone'

const headline = (props: HudProps) => {
  const { game, humanId, placementMode, pendingAction, thinkingPlayerId, agentStatuses } = props
  const actorId = currentActorId(game)
  const actor = game.players.find((player) => player.id === actorId)
  if (game.phase === 'trade-response' && game.pendingTrade?.fromPlayerId === humanId) return { who: 'Your offer is out', what: `Waiting for ${actor?.name ?? 'an answer'}.` }
  const trade = game.phase === 'trade-response' ? game.pendingTrade : undefined
  if (trade && game.legalActions.some((action) => action.type === 'decline-trade')) return { who: `${name(game, trade.fromPlayerId)} asks`, what: ASK['trade-response']! }
  if (trade && actorId !== humanId) return { who: `${name(game, trade.fromPlayerId)} asks ${name(game, trade.toPlayerId)}`, what: `${describeResources(trade.give)} for ${describeResources(trade.receive)}.` }
  if (pendingAction && 'vertexId' in pendingAction) {
    const harbour = harbourAt(game, pendingAction.vertexId)
    if (harbour) return { who: 'On a harbour', what: `${describeHarbour(harbour)}.` }
  }
  if (actorId !== humanId) return { who: `${actor?.name ?? 'Someone'}’s turn`, what: thinkingPlayerId === actorId && agentStatuses[actorId ?? '']?.state === 'thinking' ? 'Thinking it over.' : 'Have a look around.' }
  if (placementMode && game.phase === 'action') return { who: 'Your turn', what: PLACING[placementMode] }
  return { who: 'Your turn', what: ASK[game.phase] ?? 'Your move.' }
}

const SAID: Partial<Record<GameAction['type'], string>> = {
  'place-settlement': 'built a house', 'build-settlement': 'built a house', 'place-road': 'laid a road', 'build-road': 'laid a road', 'build-city': 'grew a town',
  'buy-development': 'bought a card', 'maritime-trade': 'traded at the harbour', 'offer-trade': 'made an offer', 'counter-trade': 'made a counter offer', 'move-robber': 'moved the robber',
}

const robbed = (presentation: GamePresentation | undefined, humanId: string) => {
  const theft = presentation?.events.find((event) => (event.type === 'robbery' || event.type === 'monopoly') && event.playerId !== humanId)
  const deltas = presentation?.resourceDeltas[humanId] ?? {}
  const goods = RESOURCES.filter((resource) => (deltas[resource] ?? 0) < 0)
  return presentation && theft && goods.length ? { revision: presentation.revision, by: theft.playerId, losses: Object.fromEntries(goods.map((resource) => [resource, -deltas[resource]!])) } : undefined
}

function Theft({ game, humanId, presentation }: { game: GameDisplayState; humanId: string; presentation?: GamePresentation }) {
  const fresh = robbed(presentation, humanId)
  const [kept, setKept] = useState(fresh)
  const [seen, setSeen] = useState(0)
  if (fresh && fresh.revision !== kept?.revision) setKept(fresh)
  if (!kept || seen === kept.revision) return null
  const thief = game.players.find((player) => player.id === kept.by)
  return <div className="said theft" key={kept.revision} role="alert" onAnimationEnd={() => setSeen(kept.revision)}>
    <p><strong>{thief?.name ?? 'Someone'}</strong> took {describeResources(kept.losses)} from you.</p>
  </div>
}

function News({ game, humanId, presentation }: { game: GameDisplayState; humanId: string; presentation: GamePresentation }) {
  const mine = presentation.resourceDeltas[humanId] ?? {}
  const gains = Object.fromEntries(RESOURCES.filter((resource) => (mine[resource] ?? 0) > 0).map((resource) => [resource, mine[resource]]))
  const losses = Object.fromEntries(RESOURCES.filter((resource) => (mine[resource] ?? 0) < 0).map((resource) => [resource, -mine[resource]!]))
  if (robbed(presentation, humanId)) return null
  if (presentation.actionType === 'roll-dice' && game.lastRoll) {
    const sum = game.lastRoll[0] + game.lastRoll[1]
    const shaded = game.board.hexes.find((hex) => hex.id === game.board.robberHexId)
    const stopped = shaded?.number === sum && shaded.vertices.some((vertexId) => game.buildings[vertexId]?.playerId === humanId)
    const won = Object.keys(gains).length ? `You get ${describeResources(gains)}.` : ''
    const outcome = stopped ? `${won} The robber is on your ${won ? 'other ' : ''}field, so it pays nothing.` : won || 'Nothing for you.'
    const others = game.players.filter((player) => player.id !== humanId).flatMap((player) => {
      const won = Object.fromEntries(RESOURCES.filter((resource) => (presentation.resourceDeltas[player.id]?.[resource] ?? 0) > 0).map((resource) => [resource, presentation.resourceDeltas[player.id]?.[resource]]))
      return Object.keys(won).length ? [`${player.name} gets ${describeResources(won)}`] : []
    })
    return <div className="said news roll" role="status">
      <strong>{sum}</strong>
      <p>{sum === 7 ? (game.phase === 'move-robber' && currentActorId(game) === humanId ? 'The robber is loose. Pick a field for him.' : 'The robber is loose.') : outcome}{sum !== 7 && others.length ? <span> {others.join('. ')}.</span> : null}</p>
    </div>
  }
  const claim = presentation.events.find((event) => event.type === 'monopoly')
  const claimed = claim?.message.match(/claimed every (\w+)/)?.[1]
  if (claim && claimed) {
    const name = claim.playerId === humanId ? 'You' : game.players.find((candidate) => candidate.id === claim.playerId)?.name
    const amount = Number(claim.publicData?.amount ?? 0)
    return <div className="said news" role="status"><p>{amount ? `${name} took everyone's ${claimed}, ${amount} in all.` : `${name} asked for ${claimed}, but nobody had any.`}</p></div>
  }
  const said = SAID[presentation.actionType]
  const who = presentation.events.at(-1)?.playerId
  const player = game.players.find((candidate) => candidate.id === who)
  const awards = presentation.awardChanges
  const drawn = presentation.actionType === 'buy-development' && who === humanId ? player?.boughtDevelopment?.at(-1) : undefined
  if (drawn) return <div className="said news drawn" role="status">
    <img src={DEVELOPMENT_ART[drawn]} alt="" />
    <p>You drew {drawn === 'knight' || drawn === 'victory-point' ? 'a ' : ''}{DEVELOPMENT_NAME[drawn]}.<span>{DEVELOPMENT_SHORT[drawn]}. {drawn === 'victory-point' ? 'It already counts.' : 'Play it from your next turn.'}</span></p>
  </div>
  const you = game.players.find((candidate) => candidate.id === humanId)?.name ?? ''
  const spoken = presentation.events.at(-1)?.message
  const line = said && player ? `${player.id === humanId ? 'You' : player.name} ${said}.` : who === humanId && spoken?.startsWith(`${you} `) ? `You${spoken.slice(you.length)}` : spoken?.replace(` from ${you}.`, ' from you.').replace(` ${you}'s `, ' your ')
  const brief = who !== humanId && currentActorId(game) === humanId && !Object.keys(gains).length && !Object.keys(losses).length && !awards.length
  const goods = Object.keys(gains).length ? `You get ${describeResources(gains)}.` : Object.keys(losses).length && who !== humanId ? `You lose ${describeResources(losses)}.` : ''
  if ((!line || presentation.actionType === 'end-turn' || (who === humanId && !Object.keys(gains).length)) && !awards.length) return null
  return <div className={`said news ${brief ? 'brief' : ''}`} role="status"><p>{line} {goods}{awards.map((award) => <span key={award}>{award}</span>)}</p></div>
}

const toFirstSpot = () => requestAnimationFrame(() => requestAnimationFrame(() => { if (document.activeElement === document.body) document.querySelector<HTMLButtonElement>('.board-targets button')?.focus({ preventScroll: true }) }))

const takeIdleFocus = (button: HTMLButtonElement | null) => { if (button && document.activeElement === document.body) button.focus({ preventScroll: true }) }

type Cost = Partial<Record<Resource, number>>
type Act = { name: string; about?: string; spend?: Cost; short?: Cost; focus?: boolean; run?: () => void }

export function Hud(props: HudProps) {
  const { game, humanId, onDialog, onAction, onPlacementMode, placementMode, pendingAction, presentation, error, dialog } = props
  const faces = useFaces()
  const [about, setAbout] = useState<string>()
  const sound = useControlSound()
  const yours = currentActorId(game) === humanId
  const inAction = game.phase === 'action' && yours
  const viewer = game.players.find((player) => player.id === humanId)
  const held = viewer?.resources ?? emptyResources()
  const { who, what } = headline(props)
  const find = (...types: Array<GameAction['type']>) => yours ? game.legalActions.find((action) => types.includes(action.type)) : undefined
  const roll = find('roll-dice')
  const end = find('end-turn', 'finish-road-building')
  const buy = inAction ? find('buy-development') : undefined
  const priced = (name: string, cost: Cost, run: (() => void) | undefined, nowhere: string): Act[] => {
    if (!inAction) return []
    const short = Object.fromEntries(RESOURCES.flatMap((resource) => { const gap = (cost[resource] ?? 0) - held[resource]; return gap > 0 ? [[resource, gap]] : [] })) as Cost
    return [{ name, spend: cost, short, run, about: run ? `${name}: ${describeResources(cost)}.` : resourceTotal(short) ? `You need ${describeResources(short)} more.` : nowhere }]
  }
  const place = (kind: 'road' | 'settlement' | 'city', name: string, nowhere: string) => priced(name, BUILD_COSTS[kind], find(kind === 'road' ? 'build-road' : kind === 'settlement' ? 'build-settlement' : 'build-city') ? () => onPlacementMode(kind) : undefined, nowhere)
  const acts: Act[] = pendingAction
    ? [{ name: 'Build it', focus: true, run: props.onConfirmAction }, { name: 'Not yet', run: props.onCancelAction }]
    : placementMode && inAction ? [{ name: 'Not yet', run: () => onPlacementMode(null) }]
      : [
        ...place('road', 'Road', 'No free lane touches your roads.'), ...place('settlement', 'House', 'No free corner on your roads. Lay a road first.'), ...place('city', 'Town', 'You need a house to grow into a town.'),
        ...priced('Card', BUILD_COSTS.development, buy ? () => onAction(buy) : undefined, 'No cards left in the deck.'),
        ...(inAction && resourceTotal(held) ? [{ name: 'Trade', run: () => onDialog(dialog === 'trade' ? null : 'trade') }] : []),
        ...(find('play-development') || viewer?.development?.length ? [{ name: find('play-development') ? 'Play a card' : 'Your cards', run: () => onDialog('cards') }] : []),
      ]
  const point = (act?: Act) => { setAbout(act?.about); table.spend = act?.run && act.spend }
  const quiet = Boolean(pendingAction || (placementMode && inAction))
  return <div className="hud" {...sound} onKeyDown={(event) => { if (event.key === 'Escape' && pendingAction) { event.stopPropagation(); props.onCancelAction() } }}>
    <Frame>{(side) => <>
      <ul className="flags" aria-label="Players">
        {game.players.map((player) => {
          const award = [game.longestRoad?.playerId === player.id ? ', longest road' : '', game.largestArmy?.playerId === player.id ? ', largest army' : ''].join('')
          const status = player.controller === 'agent' ? props.agentStatuses[player.id]?.detail : undefined
          const score = visibleScore(game, player.id, humanId)
          const line = `${player.name}: ${score} points, ${player.resourceCount} goods, ${player.developmentCount} cards, ${player.playedKnights} knights played${award}`
          const turn = currentActorId(game) === player.id
          return <li key={player.id} className={`prop flag ${player.color === 'coral' || player.color === 'blue' ? 'light' : ''}`} data-prop="banner" data-tint={player.color} data-turn={turn || undefined} title={status ?? line}>
            <span className="crest" aria-hidden="true">{faces[player.id] ? <i><Person who={faces[player.id]} color={player.color} /></i> : null}<b>{score}</b></span><span aria-hidden="true">{player.id === humanId ? 'You' : player.name}</span><small aria-hidden="true">{player.resourceCount} goods</small>
            {[game.longestRoad?.playerId === player.id ? 'Longest road' : null, game.largestArmy?.playerId === player.id ? 'Largest army' : null].map((title) => title ? <em key={title} aria-hidden="true">{title}</em> : null)}
            <span className="sr-only">{line}{turn ? ', their turn' : ''}</span>
          </li>
        })}
      </ul>
      <nav className="homes" aria-label="Game"><Tag onClick={() => onDialog('rules')}>Notes</Tag><Tag data-walk onClick={() => voyage.go?.()}>Walk in</Tag></nav>
      <div className="prop turn" data-prop="slate">
        {error ? <p className="headline" role="alert">{error}</p> : <>
          <p className="headline" aria-live="polite" key={`line-${presentation?.revision ?? 0}`}><strong>{who}</strong> <span>{about ?? what}</span></p>
          {presentation ? <News key={`news-${presentation.revision}`} game={game} humanId={humanId} presentation={presentation} /> : null}
          <Theft game={game} humanId={humanId} presentation={presentation} />
        </>}
      </div>
      <ul className="goods" aria-label="Your goods">
        {pilesOf(held, side).map(({ resource, count, x }) => <li key={resource} className="price" style={{ left: x, top: lipAt(x) - 24 }}><b>{count}</b><span className="sr-only"> {RESOURCE_LABEL[resource].toLowerCase()}</span></li>)}
      </ul>
      <button className="reach" tabIndex={-1} aria-hidden="true" disabled={!roll} onClick={() => roll && onAction(roll)} style={{ left: bedAt(side).dice, width: 176, top: 846, height: 86 }} />
      <button className="reach" tabIndex={-1} aria-hidden="true" disabled={!end || quiet} onClick={() => end && onAction(end)} style={{ left: bedAt(side).bell, width: 104, top: 760, height: 168 }} />
      <div className="acts" role="toolbar" aria-label="What you can do">
        {acts.map((act) => <Tag key={act.name} className={act.spend ? 'priced' : ''} autoFocus={act.focus} aria-disabled={!act.run || undefined} aria-label={act.spend ? act.run ? `${act.name}, costs ${describeResources(act.spend)}` : `${act.name}. ${act.about}` : undefined} onClick={(event) => { if (!act.run) return point(act); point(); act.run(); if (act.spend && !event.detail) toFirstSpot() }} onPointerEnter={() => point(act)} onPointerLeave={() => point()} onFocus={() => point(act)} onBlur={() => point()}>
          {act.name}{act.spend ? <span className="cost" aria-hidden="true">{RESOURCES.flatMap((resource) => Array.from({ length: act.spend![resource] ?? 0 }, (_, index) => <i key={`${resource}${index}`} className="prop" data-prop="good" data-good={resource} data-short={index >= (act.spend![resource] ?? 0) - (act.short?.[resource] ?? 0) || undefined} />))}</span> : null}
        </Tag>)}
        {roll ? <Tag ref={takeIdleFocus} onClick={() => onAction(roll)}>Roll the dice</Tag> : null}
        {end && !quiet ? <Tag onClick={() => onAction(end)}>{end.type === 'finish-road-building' ? 'Done' : 'Ring to end'}</Tag> : null}
      </div>
    </>}</Frame>
  </div>
}
