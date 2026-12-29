import { useState } from 'react'
import { currentActorId } from '../game/engine'
import { visibleScore } from '../game/room'
import type { AgentStatus, DevelopmentCard, GameAction, GameDisplayState, Resource, Resources } from '../game/types'
import { emptyResources } from '../game/types'
import type { DialogName } from './Hud'
import { Neighbours } from './Cast'
import { Goods, Place, Slab, Still, Tag } from './Slate'
import { TradeResponse, TradeTable } from './Trade'
import { BUILD_COSTS, DEVELOPMENT_ART, DEVELOPMENT_CARDS, DEVELOPMENT_NAME, DEVELOPMENT_SHORT, describeResources, resourceTotal } from './gameVisuals'

type DialogProps = {
  game: GameDisplayState
  humanId: string
  dialog: DialogName
  agentStatuses?: Record<string, AgentStatus>
  muted: boolean
  onMuted: (value: boolean) => void
  onLeave: () => void
  onDialog: (dialog: DialogName) => void
  onClose: () => void
  onAction: (action: GameAction) => boolean
}

const step = (resource: Resource, by: number) => (current: Resources) => ({ ...current, [resource]: Math.max(0, current[resource] + by) })

const waiting = (game: GameDisplayState, humanId: string) => currentActorId(game) !== humanId ? 'Cards are played on your own turn.'
  : game.phase === 'move-robber' ? 'Move the robber first.'
    : game.phase === 'setup-settlement' || game.phase === 'setup-road' ? 'Cards wait until everyone has settled.'
      : game.playedDevelopmentThisTurn ? 'You have played a card this turn.'
        : game.phase !== 'pre-roll' && game.phase !== 'action' ? 'Finish this first.'
          : 'A new card waits until your next turn.'

function CardsDialog({ game, humanId, onClose, onAction }: Pick<DialogProps, 'game' | 'humanId' | 'onClose' | 'onAction'>) {
  const player = game.players.find((candidate) => candidate.id === humanId)!
  const playable = game.legalActions.filter((action): action is Extract<GameAction, { type: 'play-development' }> => action.type === 'play-development')
  const kinds = DEVELOPMENT_CARDS.flatMap((card: DevelopmentCard) => { const count = player.development.filter((held) => held === card).length; return count ? [{ card, count }] : [] })
  return <Place title="Your cards" className={`drying n${kinds.length}`} onClose={onClose} acts={kinds.length ? <p className="painted">Your cards</p> : null}>
    {kinds.length ? <>
      <i className="prop post left" data-prop="rail" /><i className="prop post right" data-prop="rail" /><i className="prop line" data-prop="cord" />
      <ul className="cards">{kinds.map(({ card, count }) => {
        const action = playable.find((candidate) => candidate.card === card)
        return <li key={card}>
          <div className="prop postcard" data-prop="sheet" data-tint="bright" data-peg="true">
            <img src={DEVELOPMENT_ART[card]} alt="" draggable={false} />
            <h3>{DEVELOPMENT_NAME[card]}{count > 1 ? <b> ×{count}</b> : null}</h3>
            <p>{DEVELOPMENT_SHORT[card]}</p>
          </div>
          {action ? <Tag cords={2} onClick={() => { if (onAction(action)) onClose() }}>Play it</Tag> : null}
        </li>
      })}</ul>
      {kinds.some(({ card }) => card !== 'victory-point') && !playable.length ? <Slab className="aside"><p>{waiting(game, humanId)}</p></Slab> : null}
    </> : <Slab title="Your cards"><p>None yet. One costs {describeResources(BUILD_COSTS.development)}.</p></Slab>}
  </Place>
}

function DiscardDialog({ game, humanId, required, onAction }: Pick<DialogProps, 'game' | 'humanId' | 'onAction'> & { required: number }) {
  const player = game.players.find((candidate) => candidate.id === humanId)!
  const [chosen, setChosen] = useState<Resources>(emptyResources)
  const left = required - resourceTotal(chosen)
  const others = game.discardQueue.filter((id) => id !== humanId).flatMap((id) => game.players.find((candidate) => candidate.id === id)?.name ?? [])
  return <Place title={`Put back ${required}`} bench acts={left ? null : <Tag onClick={() => onAction({ type: 'discard', resources: chosen })}>Put {required} back</Tag>}>
    <Slab className="between" framed title={`Put back ${required}`}><p>A seven, and you hold {player.resourceCount}. Over seven, half goes back.{left ? ` Choose ${left} more.` : ''}{others.length ? ` ${others.join(' and ')} too.` : ''}</p></Slab>
    <Goods label="Goes back" side="wide" values={chosen} held={player.resources} canAdd={(resource) => left > 0 && chosen[resource] < player.resources[resource]}
      onAdd={(resource) => setChosen(step(resource, 1))} onTake={(resource) => setChosen(step(resource, -1))} />
  </Place>
}

function VictimDialog({ game, onAction }: Pick<DialogProps, 'game' | 'onAction'>) {
  const actions = game.legalActions.filter((action): action is Extract<GameAction, { type: 'steal-from' }> => action.type === 'steal-from')
  return <Place title="Take one from" className="low" bench acts={actions.map((action) => {
    const player = game.players.find((candidate) => candidate.id === action.playerId)!
    return <Tag key={action.playerId} tint={player.color} onClick={() => onAction(action)} aria-label={`Take one card from ${player.name}, who holds ${player.resourceCount}`}>{player.name}, {player.resourceCount} in hand</Tag>
  })}>
    <Neighbours people={actions.map((action) => ({ id: action.playerId, color: game.players.find((candidate) => candidate.id === action.playerId)!.color, onPick: () => onAction(action) }))} />
    <Slab className="between" framed><p className="deal">Take a card from someone.</p></Slab>
  </Place>
}

function PlentyDialog({ game, onAction }: Pick<DialogProps, 'game' | 'onAction'>) {
  const [chosen, setChosen] = useState<Resources>(emptyResources)
  const options = game.legalActions.filter((action): action is Extract<GameAction, { type: 'choose-year-of-plenty' }> => action.type === 'choose-year-of-plenty')
  const count = (pair: readonly Resource[], resource: Resource) => pair.filter((item) => item === resource).length
  const fits = (values: Resources) => options.filter((action) => (Object.keys(values) as Resource[]).every((resource) => count(action.resources, resource) >= values[resource]))
  const total = resourceTotal(chosen)
  const action = total === 2 ? fits(chosen)[0] : undefined
  return <Place title="Take any two" bench acts={action ? <Tag onClick={() => onAction(action)}>Take them</Tag> : null}>
    <Slab className="between" framed title="Take any two"><p>Two goods from the bank, the same or different.</p></Slab>
    <Goods label="From the bank" side="wide" values={chosen} canAdd={(resource) => total < 2 && fits(step(resource, 1)(chosen)).length > 0} onAdd={(resource) => setChosen(step(resource, 1))} onTake={(resource) => setChosen(step(resource, -1))} />
  </Place>
}

function MonopolyDialog({ game, humanId, onAction }: Pick<DialogProps, 'game' | 'humanId' | 'onAction'>) {
  const others = game.players.filter((player) => player.id !== humanId).reduce((sum, player) => sum + player.resourceCount, 0)
  return <Place title="Name one good" bench>
    <Slab className="between" framed title="Name one good"><p>Everyone hands you all of theirs. The others hold {others} between them.</p></Slab>
    <Goods label="All of" side="wide" values={emptyResources()} onAdd={(resource) => onAction({ type: 'choose-monopoly', resource })} />
  </Place>
}

function RulesDialog({ game, humanId, muted, onMuted, onLeave, onDialog, onClose }: Pick<DialogProps, 'game' | 'humanId' | 'muted' | 'onMuted' | 'onLeave' | 'onDialog' | 'onClose'>) {
  const held = game.players.find((player) => player.id === humanId)?.development.length ?? 0
  return <Place title="Notes" className="noticing" onClose={onClose} acts={<>
    <Tag onClick={() => onDialog('history')}>What happened</Tag>
    {held ? <Tag onClick={() => onDialog('cards')}>Your cards</Tag> : null}
    <Tag onClick={() => onMuted(!muted)} aria-pressed={!muted}>{muted ? 'Sound is off' : 'Sound is on'}</Tag>
    <Tag onClick={onLeave}>Leave the game</Tag>
  </>}>
    <Still name="roof" />
    <i className="prop stake left" data-prop="rail" /><i className="prop stake right" data-prop="rail" />
    <div className="prop notice" data-prop="plank" data-clip="true">
      <section className="prop" data-prop="sheet" data-tint="bright"><h3>Win</h3><p>First to 10 points. A house is 1, a town is 2. The longest road (five or more) and the largest army (three knights or more) are 2 each. Some cards hide a point.</p></section>
      <section className="prop" data-prop="sheet" data-tint="bright"><h3>Your turn</h3><p>Roll the dice. Every field with that number pays the houses around it: 1 each, 2 to a town. Then trade and build as much as you like, and ring the bell.</p></section>
      <section className="prop" data-prop="sheet" data-tint="bright"><h3>What things cost</h3><dl>
        <dt>Road</dt><dd>{describeResources(BUILD_COSTS.road)}</dd>
        <dt>House</dt><dd>{describeResources(BUILD_COSTS.settlement)}</dd>
        <dt>Town</dt><dd>{describeResources(BUILD_COSTS.city)}, on a house of yours</dd>
        <dt>Card</dt><dd>{describeResources(BUILD_COSTS.development)}</dd>
      </dl></section>
      <section className="prop" data-prop="sheet" data-tint="bright"><h3>Seven</h3><p>Nobody gets paid. Anyone holding more than seven puts half back. You send the robber to a new field, which stops paying, and take a card from someone living beside it.</p></section>
      <section className="prop" data-prop="sheet" data-tint="bright"><h3>Building</h3><p>Houses need two empty lanes between them and one of your roads. Roads start from your own roads or houses.</p><p>A house on a corner roped to a boat trades there: 2 or 3 of a good for any 1. Everyone else pays 4.</p></section>
      <section className="prop" data-prop="sheet" data-tint="bright"><h3>Getting around</h3><p>Drag to move, scroll or pinch to go closer, double tap to walk in. Keys: arrows move, plus and minus go closer or back, comma and full stop turn, 0 shows the whole island.</p></section>
    </div>
  </Place>
}

function HistoryDialog({ game, onClose }: Pick<DialogProps, 'game' | 'onClose'>) {
  const events = game.events.slice(-60).toReversed()
  return <Place title="What happened" onClose={onClose}>
    <Slab title="What happened" className="logbook">
      {events.length ? <ol className="log" tabIndex={0} aria-label="Events, newest first">{events.map((event) => <li key={event.id} className={game.players.find((player) => player.id === event.playerId)?.color ?? ''}>{event.message}</li>)}</ol> : <p>Nothing yet.</p>}
    </Slab>
  </Place>
}

function VictoryDialog({ game, humanId }: Pick<DialogProps, 'game' | 'humanId'>) {
  const [seen, setSeen] = useState(false)
  const winner = game.players.find((player) => player.id === game.winnerId)
  if (seen) return null
  const line = winner ? winner.id === humanId ? 'You win' : `${winner.name} wins` : 'The game is over'
  return <Place title="The game is over" closeLabel="Look around" className="won" bare onClose={() => setSeen(true)}>
    <Slab className="tally"><p><strong>{line}</strong> with {winner ? visibleScore(game, winner.id) : 10} points.</p></Slab>
  </Place>
}

export function Dialogs(props: DialogProps) {
  const { game, humanId, onAction, onClose, dialog } = props
  const mine = currentActorId(game) === humanId
  const owed = game.discardRemaining[humanId] ?? 0
  if (mine && game.phase === 'discard') return <DiscardDialog key={owed} game={game} humanId={humanId} required={owed} onAction={onAction} />
  if (game.phase === 'trade-response' && game.legalActions.some((action) => action.type === 'decline-trade')) return <TradeResponse key={`${game.pendingTrade?.fromPlayerId}-${game.tradeOffer?.id}`} game={game} humanId={humanId} onAction={onAction} />
  if (mine && game.phase === 'choose-victim') return <VictimDialog game={game} onAction={onAction} />
  if (mine && game.phase === 'year-of-plenty') return <PlentyDialog key={game.revision} game={game} onAction={onAction} />
  if (mine && game.phase === 'monopoly') return <MonopolyDialog game={game} humanId={humanId} onAction={onAction} />
  if (game.phase === 'game-over') return <VictoryDialog game={game} humanId={humanId} />
  if (dialog === 'trade') return <TradeTable game={game} humanId={humanId} onClose={onClose} onAction={onAction} />
  if (dialog === 'cards') return <CardsDialog game={game} humanId={humanId} onClose={onClose} onAction={onAction} />
  if (dialog === 'rules') return <RulesDialog {...props} />
  if (dialog === 'history') return <HistoryDialog game={game} onClose={onClose} />
  return null
}
