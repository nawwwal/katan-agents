import { useCallback, useRef, useState } from 'react'
import { currentActorId } from '../game/engine'
import { visibleScore } from '../game/room'
import type { AgentStatus, GameAction, GameDisplayState, Resource } from '../game/types'
import type { GamePresentation } from '../game/useGame'
import { RESOURCES, emptyResources } from '../game/types'
import { bedLayout } from '../village/bed'
import { table, TOOLS } from '../village/table'
import type { PlacementMode } from '../village/Village'
import { TradeWatch } from './Trade'
import { BUILD_COSTS, DEVELOPMENT_ART, DEVELOPMENT_NAME, DEVELOPMENT_SHORT, RESOURCE_LABEL, describeResources, inVillageWords } from './gameVisuals'
import { useControlSound } from './uiSound'
import { useRovingFocus } from './useRovingFocus'

export type DialogName = 'trade' | 'cards' | 'rules' | 'history' | null

type HudProps = {
  game: GameDisplayState
  humanId: string
  thinkingPlayerId?: string
  agentStatuses: Record<string, AgentStatus>
  presentation?: GamePresentation
  muted: boolean
  placementMode: PlacementMode
  dialog: DialogName
  pendingAction?: GameAction
  error?: string
  onDialog: (dialog: DialogName) => void
  onPlacementMode: (mode: PlacementMode) => void
  onAction: (action: GameAction) => void
  onConfirmAction: () => void
  onCancelAction: () => void
  onMuted: (value: boolean) => void
  onExitMatch: () => void
}

const PILES: Resource[] = ['grain', 'wool', 'lumber', 'brick', 'ore']

const ASK: Partial<Record<GameDisplayState['phase'], string>> = {
  'setup-settlement': 'Pick a corner for a house. More dots, more goods.',
  'setup-road': 'Lay a road from the house you just built.',
  'pre-roll': 'Roll the dice.',
  action: 'Build, trade, or ring the bell to end your turn.',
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

const headline = (props: HudProps) => {
  const { game, humanId, placementMode, thinkingPlayerId, agentStatuses } = props
  const actorId = currentActorId(game)
  const actor = game.players.find((player) => player.id === actorId)
  if (game.phase === 'trade-response' && game.pendingTrade?.fromPlayerId === humanId) return { who: 'Your offer is out', what: `Waiting for ${actor?.name ?? 'an answer'}.` }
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
  return <div className="prop theft" key={kept.revision} data-fleeting="true" data-prop="slate" role="alert" onAnimationEnd={() => setSeen(kept.revision)}>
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
    return <div className="prop news roll" data-fleeting="true" data-prop="slate" role="status">
      <strong>{sum}</strong>
      <p>{sum === 7 ? (game.phase === 'move-robber' && currentActorId(game) === humanId ? 'The giant is awake. Pick a field for it.' : 'The giant is awake.') : outcome}{sum !== 7 && others.length ? <span> {others.join('. ')}.</span> : null}</p>
    </div>
  }
  const claim = presentation.events.find((event) => event.type === 'monopoly')
  const claimed = claim?.message.match(/claimed every (\w+)/)?.[1]
  if (claim && claimed) {
    const name = claim.playerId === humanId ? 'You' : game.players.find((candidate) => candidate.id === claim.playerId)?.name
    const amount = Number(claim.publicData?.amount ?? 0)
    return <div className="prop news" data-fleeting="true" data-prop="slate" role="status"><p>{amount ? `${name} took everyone's ${claimed}, ${amount} in all.` : `${name} asked for ${claimed}, but nobody had any.`}</p></div>
  }
  const said = SAID[presentation.actionType]
  const who = presentation.events.at(-1)?.playerId
  const player = game.players.find((candidate) => candidate.id === who)
  const awards = presentation.awardChanges
  const drawn = presentation.actionType === 'buy-development' && who === humanId ? player?.boughtDevelopment?.at(-1) : undefined
  if (drawn) return <div className="prop news drawn" data-fleeting="true" data-prop="slate" role="status">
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
  return <div className={`prop news ${brief ? 'brief' : ''}`} data-fleeting="true" data-prop="slate" role="status"><p>{line} {goods}{awards.map((award) => <span key={award}>{award}</span>)}</p></div>
}

function Goods({ game, humanId, layout }: { game: GameDisplayState; humanId: string; layout: ReturnType<typeof bedLayout> }) {
  const held = game.players.find((player) => player.id === humanId)?.resources ?? emptyResources()
  const roving = useRovingFocus(PILES.length)
  return <div className="goods" role="group" aria-label="Your goods" ref={roving.listRef} onKeyDown={roving.onKeyDown}>
    {PILES.map((resource, index) => <button
      key={resource} type="button" data-roving="" tabIndex={index === roving.index ? 0 : -1} onFocus={() => roving.setActive(index)}
      className={`pile ${held[resource] ? '' : 'none'}`} style={{ left: layout.piles[index] - layout.pile / 2, width: layout.pile }}
      aria-label={`${held[resource]} ${RESOURCE_LABEL[resource].toLowerCase()}`}
    ><span className="prop hang tag" data-prop="tag"><b>{held[resource]}</b><i>{RESOURCE_LABEL[resource]}</i></span></button>)}
  </div>
}

const takeIdleFocus = (button: HTMLButtonElement | null) => { if (button && document.activeElement === document.body) button.focus({ preventScroll: true }) }

const TOOL_NAME = ['Road', 'House', 'Town', 'Card', 'Trade']
const costLine = (kind: keyof typeof BUILD_COSTS) => describeResources(BUILD_COSTS[kind])

export function Hud(props: HudProps) {
  const { game, humanId, muted, onMuted, onExitMatch, onDialog, onAction, onPlacementMode, placementMode, pendingAction, presentation, error, dialog } = props
  const { size, ref } = useScreen()
  const layout = bedLayout(size.width, size.height)
  const [about, setAbout] = useState<number>()
  const sound = useControlSound()
  const menu = useRef<HTMLDetailsElement>(null)
  const yours = currentActorId(game) === humanId
  const inAction = game.phase === 'action' && yours
  const viewer = game.players.find((player) => player.id === humanId)
  const { who, what } = headline(props)
  const find = (...types: Array<GameAction['type']>) => game.legalActions.find((action) => types.includes(action.type))
  const roll = yours ? find('roll-dice') : undefined
  const end = yours ? find('end-turn', 'finish-road-building') : undefined
  const buy = inAction ? find('buy-development') : undefined
  const spots = [find('build-road'), find('build-settlement'), find('build-city')].map((action) => Boolean(inAction && action))
  const held = viewer?.development.length ?? 0
  const point = (index?: number) => {
    setAbout(index)
    const kind = index === undefined ? undefined : TOOLS[index]
    table.spend = kind && kind !== 'trade' ? BUILD_COSTS[kind] : undefined
  }
  const use = (index: number) => {
    const kind = TOOLS[index]
    if (kind === 'development') { if (buy) onAction(buy); return }
    if (kind === 'trade') { onDialog(dialog === 'trade' ? null : 'trade'); return }
    onPlacementMode(placementMode === kind ? null : kind)
  }
  const ready = [...spots, Boolean(buy), inAction]
  const built = Object.values(game.buildings).filter((building) => building.playerId === humanId)
  const houses = built.filter((building) => building.type === 'settlement').length
  const blocked = (index: number) => {
    const kind = TOOLS[index]
    if (!inAction || ready[index] || kind === 'trade' || RESOURCES.some((resource) => (viewer?.resources?.[resource] ?? 0) < (BUILD_COSTS[kind][resource] ?? 0))) return undefined
    if (kind === 'development') return 'There are no cards left.'
    if (kind === 'city') return houses ? 'All your towns are built.' : 'You have no house to grow.'
    if (kind === 'settlement') return houses >= 5 ? 'All your houses are built.' : 'No free corner on your roads.'
    return 'No free lane next to you.'
  }
  const shown = about ?? (placementMode ? TOOLS.indexOf(placementMode) : undefined)
  const bell = end?.type === 'finish-road-building' ? 'Finish' : 'End turn'
  const marks = <>
    <button onClick={() => { table.home = true }}>Whole island</button>
    <button onClick={() => { table.enter = humanId }}>Walk in</button>
    <button onClick={() => onDialog('cards')} disabled={!held}>Cards{held ? ` ${held}` : ''}</button>
    <button onClick={() => onDialog('history')}>Log</button>
    <button onClick={() => onDialog('rules')}>Rules</button>
    <button onClick={() => onMuted(!muted)} aria-pressed={!muted}>{muted ? 'Sound off' : 'Sound on'}</button>
    <button onClick={onExitMatch}>Leave</button>
  </>
  return <div className={`hud ${layout.phone ? 'phone' : ''} ${pendingAction ? 'asking' : ''} ${yours ? 'yours' : ''}`} ref={ref} {...sound}>
    <ul className="flags" aria-label="Players" style={{ left: layout.flags.left, top: layout.flags.top, gap: layout.flags.gap }}>
      {game.players.map((player) => {
        const award = [game.longestRoad?.playerId === player.id ? ', longest road' : '', game.largestArmy?.playerId === player.id ? ', largest army' : ''].join('')
        const status = player.controller === 'agent' ? props.agentStatuses[player.id]?.detail : undefined
        return <li key={player.id}><button
          style={{ width: layout.flags.width, height: layout.flags.height }} title={status}
          onClick={() => { table.visit = player.id }}
          aria-label={`${player.name}: ${visibleScore(game, player.id, humanId)} points, ${player.resourceCount} goods, ${player.developmentCount} cards, ${player.playedKnights} knights played${award}${currentActorId(game) === player.id ? ', their turn' : ''}. Go to their village`}
        /></li>
      })}
    </ul>
    {layout.phone
      ? <details className="menu" ref={menu} onClick={(event) => { if ((event.target as HTMLElement).closest('button')) menu.current?.removeAttribute('open') }}><summary className="prop" data-prop="finger" data-cords={2} data-cord={60} aria-label="Menu"><i /><i /><i /></summary><nav className="prop marks" data-prop="finger">{marks}</nav></details>
      : <nav className="prop marks" data-prop="finger" data-cords={2} data-cord={30} aria-label="Game">{marks}</nav>}
    <div className="words">
      <p className="prop headline" data-fleeting="true" data-prop="banner" data-tint="bright" data-cords={2} data-cord={26} aria-live="polite" key={`line-${presentation?.revision ?? 0}`}><strong>{who}</strong> {what}</p>
      {presentation ? <News key={`news-${presentation.revision}`} game={game} humanId={humanId} presentation={presentation} /> : null}
      <Theft game={game} humanId={humanId} presentation={presentation} />
    </div>
    <TradeWatch game={game} humanId={humanId} />
    {pendingAction ? <div className="ask" style={{ top: size.height - layout.height + 26 }} role="group" aria-label="Confirm this spot" onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); props.onCancelAction() } }}>
      <i className="prop stake" data-prop="rail" /><i className="prop stake" data-prop="rail" />
      <button className="prop board yes" data-prop="tag" data-cords={0} data-tint="berry" data-weight="deep" autoFocus={!layout.phone} onClick={props.onConfirmAction}>Build it</button>
      <button className="prop board" data-prop="tag" data-cords={0} data-weight="deep" onClick={props.onCancelAction}>Not yet</button>
    </div> : null}
    <div className="bed" style={{ height: layout.height }} onPointerEnter={() => { table.open = true }} onPointerLeave={() => { table.open = false }} onFocus={() => { table.open = true }} onBlur={() => { table.open = false }}>
      <Goods game={game} humanId={humanId} layout={layout} />
      <div className="tools" role="toolbar" aria-label="Build and trade">
        {TOOLS.map((kind, index) => {
          const cost = kind === 'trade' ? undefined : costLine(kind)
          return <button
            key={kind} type="button" className={`tool ${placementMode === kind ? 'chosen' : ''}`} disabled={!ready[index]} data-weight="soft"
            style={layout.phone ? undefined : { left: layout.tools[index] - layout.tool / 2, width: layout.tool }}
            aria-pressed={kind === 'trade' || kind === 'development' ? undefined : placementMode === kind}
            aria-label={`${TOOL_NAME[index]}${cost ? `, costs ${cost}` : ''}${blocked(index) ? `. ${blocked(index)}` : ''}`}
            onClick={() => use(index)} onPointerEnter={() => point(index)} onPointerLeave={() => point()} onFocus={() => point(index)} onBlur={() => point()}
          ><span className="prop hang tag" data-prop="tag" data-tint={placementMode === kind ? 'bright' : undefined}>{TOOL_NAME[index]}</span></button>
        })}
        {!layout.phone && shown !== undefined && TOOLS[shown] !== 'trade' ? <span className="prop cost" data-prop="slate" style={{ left: layout.tools[shown] }}>{blocked(shown) ?? costLine(TOOLS[shown] as keyof typeof BUILD_COSTS)}</span> : null}
      </div>
      <button ref={roll ? takeIdleFocus : null} className={`dice ${roll ? 'live' : ''}`} data-weight="deep" disabled={!roll} onClick={() => roll && onAction(roll)} style={{ left: layout.dice - (layout.phone ? 34 : 58), width: layout.phone ? 68 : 116 }} aria-label={roll ? 'Roll the dice' : game.lastRoll ? `Last roll ${game.lastRoll[0] + game.lastRoll[1]}` : 'Dice'}><span className="prop hang tag" data-prop="tag" data-tint={roll ? 'berry' : undefined}>Roll</span></button>
      <button className={`bell ${end ? 'live' : ''}`} data-weight="deep" disabled={!end} onClick={() => end && onAction(end)} style={{ left: layout.bell - (layout.phone ? 28 : 54), width: layout.phone ? 54 : 108 }}><span className="prop hang tag" data-prop="tag" data-tint={end ? 'berry' : undefined}>{layout.phone ? (end?.type === 'finish-road-building' ? 'Done' : 'End') : bell}</span></button>
    </div>
    {error ? <div className="prop toast" data-prop="slate" role="alert">{inVillageWords(error)}</div> : null}
  </div>
}
