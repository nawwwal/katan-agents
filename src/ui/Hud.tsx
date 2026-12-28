import { useCallback, useState } from 'react'
import { currentActorId } from '../game/engine'
import { visibleScore } from '../game/room'
import type { AgentStatus, GameAction, GameDisplayState } from '../game/types'
import type { GamePresentation } from '../game/useGame'
import { RESOURCES, emptyResources } from '../game/types'
import { bedLayout, ORDER, pileStops } from '../village/bed'
import { table } from '../village/table'
import type { PlacementMode } from '../village/Village'
import { Tag } from './Slate'
import { BUILD_COSTS, DEVELOPMENT_ART, DEVELOPMENT_NAME, DEVELOPMENT_SHORT, RESOURCE_LABEL, describeResources, inVillageWords, resourceTotal } from './gameVisuals'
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
  'move-robber': 'Pick a field for the giant. That field stops paying.',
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

const useScreen = () => {
  const [size, setSize] = useState(() => ({ width: innerWidth, height: innerHeight }))
  const ref = useCallback((node: HTMLElement | null) => {
    if (!node) return
    const watcher = new ResizeObserver(([entry]) => setSize({ width: Math.round(entry.contentRect.width), height: Math.round(entry.contentRect.height) }))
    watcher.observe(node)
    return () => watcher.disconnect()
  }, [])
  return { size, ref }
}

const name = (game: GameDisplayState, id?: string) => game.players.find((player) => player.id === id)?.name ?? 'someone'

const headline = (props: HudProps) => {
  const { game, humanId, placementMode, thinkingPlayerId, agentStatuses } = props
  const actorId = currentActorId(game)
  const actor = game.players.find((player) => player.id === actorId)
  if (game.phase === 'trade-response' && game.pendingTrade?.fromPlayerId === humanId) return { who: 'Your offer is out', what: `Waiting for ${actor?.name ?? 'an answer'}.` }
  const trade = game.phase === 'trade-response' ? game.pendingTrade : undefined
  if (trade && actorId !== humanId) return { who: `${name(game, trade.fromPlayerId)} asks ${name(game, trade.toPlayerId)}`, what: `${describeResources(trade.give)} for ${describeResources(trade.receive)}.` }
  if (actorId !== humanId) return { who: `${actor?.name ?? 'Someone'}’s turn`, what: thinkingPlayerId === actorId && agentStatuses[actorId ?? '']?.state === 'thinking' ? 'Thinking it over.' : 'Have a look around.' }
  if (placementMode && game.phase === 'action') return { who: 'Your turn', what: PLACING[placementMode] }
  return { who: 'Your turn', what: ASK[game.phase] ?? 'Your move.' }
}

const SAID: Partial<Record<GameAction['type'], string>> = {
  'place-settlement': 'built a house', 'build-settlement': 'built a house', 'place-road': 'laid a road', 'build-road': 'laid a road', 'build-city': 'grew a town',
  'buy-development': 'bought a card', 'maritime-trade': 'traded at the harbour', 'offer-trade': 'made an offer', 'counter-trade': 'made a counter offer', 'move-robber': 'moved the giant',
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
    const outcome = stopped ? `${won} The giant is on your ${won ? 'other ' : ''}field, so it pays nothing.` : won || 'Nothing for you.'
    const others = game.players.filter((player) => player.id !== humanId).flatMap((player) => {
      const won = Object.fromEntries(RESOURCES.filter((resource) => (presentation.resourceDeltas[player.id]?.[resource] ?? 0) > 0).map((resource) => [resource, presentation.resourceDeltas[player.id]?.[resource]]))
      return Object.keys(won).length ? [`${player.name} gets ${describeResources(won)}`] : []
    })
    return <div className="said news roll" role="status">
      <strong>{sum}</strong>
      <p>{sum === 7 ? (game.phase === 'move-robber' && currentActorId(game) === humanId ? 'The giant is awake. Pick a field for it.' : 'The giant is awake.') : outcome}{sum !== 7 && others.length ? <span> {others.join('. ')}.</span> : null}</p>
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
  const told = spoken && inVillageWords(spoken)
  const line = said && player ? `${player.id === humanId ? 'You' : player.name} ${said}.` : who === humanId && told?.startsWith(`${you} `) ? `You${told.slice(you.length)}` : told?.replace(` from ${you}.`, ' from you.').replace(` ${you}'s `, ' your ')
  const brief = who !== humanId && currentActorId(game) === humanId && !Object.keys(gains).length && !Object.keys(losses).length && !awards.length
  const goods = Object.keys(gains).length ? `You get ${describeResources(gains)}.` : Object.keys(losses).length && who !== humanId ? `You lose ${describeResources(losses)}.` : ''
  if ((!line || presentation.actionType === 'end-turn' || (who === humanId && !Object.keys(gains).length)) && !awards.length) return null
  return <div className={`said news ${brief ? 'brief' : ''}`} role="status"><p>{line} {goods}{awards.map((award) => <span key={award}>{award}</span>)}</p></div>
}

const takeIdleFocus = (button: HTMLButtonElement | null) => { if (button && document.activeElement === document.body) button.focus({ preventScroll: true }) }

type Act = { name: string; short?: string; about?: string; spend?: Partial<Record<(typeof RESOURCES)[number], number>>; pressed?: boolean; focus?: boolean; run: () => void }

export function Hud(props: HudProps) {
  const { game, humanId, onDialog, onAction, onPlacementMode, placementMode, pendingAction, presentation, error, dialog } = props
  const { size, ref } = useScreen()
  const layout = bedLayout(size.width, size.height)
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
  const place = (kind: 'road' | 'settlement' | 'city', name: string): Act[] => inAction && find(kind === 'road' ? 'build-road' : kind === 'settlement' ? 'build-settlement' : 'build-city')
    ? [{ name, about: `${name}: ${describeResources(BUILD_COSTS[kind])}.`, spend: BUILD_COSTS[kind], run: () => onPlacementMode(kind) }] : []
  const acts: Act[] = pendingAction
    ? [{ name: 'Build it', focus: !layout.phone, run: props.onConfirmAction }, { name: 'Not yet', run: props.onCancelAction }]
    : placementMode && inAction ? [{ name: 'Not yet', run: () => onPlacementMode(null) }]
      : [
        ...place('road', 'Road'), ...place('settlement', 'House'), ...place('city', 'Town'),
        ...(buy ? [{ name: 'Buy a card', short: 'Card', about: `A card: ${describeResources(BUILD_COSTS.development)}.`, spend: BUILD_COSTS.development, run: () => onAction(buy) }] : []),
        ...(inAction && resourceTotal(held) ? [{ name: 'Trade', run: () => onDialog(dialog === 'trade' ? null : 'trade') }] : []),
        ...(find('play-development') ? [{ name: 'Play a card', short: 'Play', run: () => onDialog('cards') }] : []),
      ]
  const point = (act?: Act) => { setAbout(act?.about); table.spend = act?.spend }
  const quiet = Boolean(pendingAction || (placementMode && inAction))
  const stops = pileStops(layout, held)
  const { slate } = layout
  return <div className={`hud ${layout.phone ? 'phone' : ''}`} ref={ref} {...sound} onKeyDown={(event) => { if (event.key === 'Escape' && pendingAction) { event.stopPropagation(); props.onCancelAction() } }}>
    <ul className="flags" aria-label="Players" style={{ left: layout.flags.left, top: layout.flags.top, gap: layout.flags.gap }}>
      {game.players.map((player) => {
        const award = [game.longestRoad?.playerId === player.id ? ', longest road' : '', game.largestArmy?.playerId === player.id ? ', largest army' : ''].join('')
        const status = player.controller === 'agent' ? props.agentStatuses[player.id]?.detail : undefined
        const line = `${player.name}: ${visibleScore(game, player.id, humanId)} points, ${player.resourceCount} goods, ${player.developmentCount} cards, ${player.playedKnights} knights played${award}`
        return <li key={player.id}><button style={{ width: layout.flags.width, height: layout.flags.height }} title={status ?? line} onClick={() => { table.visit = player.id }} aria-label={`${line}${currentActorId(game) === player.id ? ', their turn' : ''}. Go to their village`} /></li>
      })}
    </ul>
    <nav className="homes" aria-label="Game">
      <button className="prop finger to-island" data-prop="finger" data-cords={2} data-cord={34} onClick={() => { table.home = true }}>{layout.phone ? 'Island' : 'Whole island'}</button>
      <button className="prop finger to-village" data-prop="finger" data-cords={2} data-cord={34} onClick={() => { table.enter = humanId }}>Walk in</button>
      <button className="prop notes" data-prop="sheet" data-tint="bright" data-cord={34} data-cords={1} onClick={() => onDialog('rules')}>Notes</button>
    </nav>
    <div className="bed" style={{ height: layout.lip + layout.floor + 24 }} onPointerEnter={() => { table.open = true }} onPointerLeave={() => { table.open = false }} onFocus={() => { table.open = true }} onBlur={() => { table.open = false }}>
      <div className="prop turn" data-prop="slate" data-behind={layout.phone || undefined} style={{ left: slate.left, width: slate.width, bottom: slate.bottom }}>
        {error ? <p className="headline" role="alert">{inVillageWords(error)}</p> : <>
          <p className="headline" aria-live="polite" key={`line-${presentation?.revision ?? 0}`}><strong>{who}</strong> <span>{about ?? what}</span></p>
          {presentation ? <News key={`news-${presentation.revision}`} game={game} humanId={humanId} presentation={presentation} /> : null}
          <Theft game={game} humanId={humanId} presentation={presentation} />
        </>}
      </div>
      <ul className="goods" aria-label="Your goods">
        {ORDER.map((resource) => held[resource] ? <li key={resource} style={{ left: stops[resource], bottom: layout.lip }}><span className="prop price" data-prop="slate"><b>{held[resource]}</b><span className="sr-only"> {RESOURCE_LABEL[resource].toLowerCase()}</span></span></li> : null)}
      </ul>
      <button className="reach" tabIndex={-1} aria-hidden="true" disabled={!roll} onClick={() => roll && onAction(roll)} style={{ left: layout.dice, width: layout.die * 2.7, bottom: layout.lip, height: 74 }} />
      <button className="reach" tabIndex={-1} aria-hidden="true" disabled={!end || quiet} onClick={() => end && onAction(end)} style={{ left: layout.bell, width: layout.die * 1.9, bottom: layout.lip, height: 100 }} />
      <div className="acts" role="toolbar" aria-label="What you can do" style={{ top: layout.floor + 24, left: layout.first - 6, right: layout.phone ? 8 : size.width - layout.right + 6 }}>
        {acts.map((act) => <Tag key={act.name} cord={16} autoFocus={act.focus} aria-label={act.about ? `${act.name}, costs ${act.about.split(': ')[1]}` : undefined} onClick={() => { point(); act.run() }} onPointerEnter={() => point(act)} onPointerLeave={() => point()} onFocus={() => point(act)} onBlur={() => point()}>{layout.phone ? act.short ?? act.name : act.name}</Tag>)}
        {roll ? <Tag ref={takeIdleFocus} cord={16} onClick={() => onAction(roll)}>{layout.phone ? 'Roll' : 'Roll the dice'}</Tag> : null}
        {end && !quiet ? <Tag cord={16} className="ring" onClick={() => onAction(end)}>{end.type === 'finish-road-building' ? 'Done' : layout.phone ? 'End' : 'Ring to end'}</Tag> : null}
      </div>
    </div>
  </div>
}
