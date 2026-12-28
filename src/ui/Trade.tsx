import { useState } from 'react'
import type { GameAction, GameDisplayState, Resource, Resources } from '../game/types'
import { RESOURCES, emptyResources } from '../game/types'
import { Goods, Place, Slab, Tag } from './Slate'
import { RESOURCE_LABEL, describeResources, resourceTotal } from './gameVisuals'

type TradeProps = {
  game: GameDisplayState
  humanId: string
  onClose: () => void
  onAction: (action: GameAction) => boolean
}

const fill = (values: Partial<Resources>): Resources => ({ ...emptyResources(), ...values })
const step = (resource: Resource, by: number) => (current: Resources) => ({ ...current, [resource]: Math.max(0, Math.min(19, current[resource] + by)) })
const only = (values: Resources) => { const chosen = RESOURCES.filter((resource) => values[resource] > 0); return chosen.length === 1 ? chosen[0] : undefined }

export function TradeTable({ game, humanId, onClose, onAction }: TradeProps) {
  const player = game.players.find((candidate) => candidate.id === humanId)!
  const rivals = game.players.filter((candidate) => candidate.id !== humanId)
  const [give, setGive] = useState<Resources>(emptyResources)
  const [get, setGet] = useState<Resources>(emptyResources)
  const [read, setRead] = useState(game.tradeResolution?.id)
  const nameOf = (id?: string) => game.players.find((candidate) => candidate.id === id)?.name ?? 'They'
  const held = player.resources
  const outgoing = game.tradeOffer?.fromPlayerId === humanId ? game.tradeOffer : undefined
  const answer = !outgoing && game.tradeResolution && game.tradeResolution.id !== read && game.tradeResolution.fromPlayerId === humanId ? game.tradeResolution : undefined
  const accepted = answer?.outcome === 'accepted'
  const refused = outgoing?.declinedBy ?? answer?.declinedBy ?? []
  const [sent, setSent] = useState<{ revision: number; line: string }>()
  const swapped = sent && game.revision > sent.revision ? sent.line : undefined
  const edit = (change: () => void) => { setRead(game.tradeResolution?.id); setSent(undefined); change() }

  const swaps = game.legalActions.filter((action): action is Extract<GameAction, { type: 'maritime-trade' }> => action.type === 'maritime-trade')
  const rate = (resource: Resource) => swaps.filter((action) => action.give === resource).map((action) => action.ratio).sort((a, b) => a - b)[0]
  const from = only(give)
  const to = only(get)
  const swap = from && to && get[to] === 1 ? swaps.find((action) => action.give === from && action.receive === to && action.ratio === rate(from)) : undefined
  const swapReady = Boolean(swap && from && give[from] === swap.ratio)
  const giving = resourceTotal(give)
  const getting = resourceTotal(get)
  const ready = giving > 0 && getting > 0 && RESOURCES.every((resource) => give[resource] <= held[resource])
  const legalTo = (id: string) => game.legalActions.some((action) => action.type === 'offer-trade' && action.trade.toPlayerId === id)
  const legalAll = game.legalActions.some((action) => action.type === 'broadcast-trade')
  const offer = (id: string) => { edit(() => {}); onAction({ type: 'offer-trade', trade: { fromPlayerId: humanId, toPlayerId: id, give, receive: get } }) }
  const offerAll = () => { edit(() => {}); onAction({ type: 'broadcast-trade', trade: { fromPlayerId: humanId, give, receive: get } }) }
  const doSwap = () => { if (swap && onAction(swap)) edit(() => { setGive(emptyResources()); setGet(emptyResources()); setSent({ revision: game.revision, line: `Swapped. You have 1 more ${RESOURCE_LABEL[swap.receive].toLowerCase()}.` }) }) }

  const line = outgoing ? outgoing.toPlayerIds.length > 1 ? 'Everyone is thinking about it.' : `${nameOf(outgoing.toPlayerIds[0])} is thinking about it.`
    : accepted ? `Done. ${nameOf(answer.acceptedBy)} said yes.`
      : answer?.outcome === 'no-takers' ? 'Nobody wants that. Change it, or use the harbour.'
        : answer?.outcome === 'declined' ? `${nameOf(answer.declinedBy.at(-1))} said no. Try someone else, or change it.`
          : swapped ? swapped
          : !resourceTotal(held) ? 'You have nothing to trade yet.'
            : swapReady && swap ? `The harbour gives 1 ${RESOURCE_LABEL[swap.receive].toLowerCase()} for ${swap.ratio} ${RESOURCE_LABEL[swap.give].toLowerCase()}.`
              : swap && from ? `The harbour wants ${swap.ratio} ${RESOURCE_LABEL[from].toLowerCase()}. Players can say yes to anything.`
                : ready ? `${describeResources(give)} for ${describeResources(get)}.`
                  : giving || getting ? 'Now put something on the other cloth.' : 'Put goods on both cloths.'

  const seat = (id: string) => game.players.find((candidate) => candidate.id === id)?.color
  return <Place title="Trade" className="trading" onClose={outgoing ? undefined : onClose} closeLabel={swapped ? 'Done' : 'Never mind'} acts={outgoing
    ? outgoing.toPlayerIds.map((id) => <Tag key={id} tint={seat(id)} disabled>{nameOf(id)}{refused.includes(id) ? ' said no' : ' is thinking'}</Tag>)
    : <>
      <Tag disabled={!ready || !legalAll || accepted} onClick={offerAll}>Ask everyone</Tag>
      {rivals.map((rival) => <Tag key={rival.id} tint={seat(rival.id)} disabled={!ready || !legalTo(rival.id) || accepted || refused.includes(rival.id)} onClick={() => offer(rival.id)} aria-label={`Ask ${rival.name}, who holds ${rival.resourceCount}`}>{refused.includes(rival.id) ? `${rival.name} said no` : `Ask ${rival.name}`}</Tag>)}
      <Tag tint={swapReady ? 'berry' : undefined} disabled={!swapReady} onClick={doSwap}>Swap at the harbour</Tag>
    </>}>
    <Goods label="You give" tint={player.color} values={outgoing ? fill(outgoing.give) : give}
      note={outgoing ? undefined : (resource) => `${held[resource] - give[resource]} left`}
      canAdd={(resource) => !accepted && give[resource] < held[resource] && !get[resource]}
      onAdd={outgoing ? undefined : (resource) => edit(() => setGive(step(resource, 1)))} onTake={outgoing ? undefined : (resource) => edit(() => setGive(step(resource, -1)))} />
    <Slab className="between">
      <p className={accepted ? 'done' : ''} role="status" key={line} onAnimationEnd={accepted ? onClose : undefined}>{line}</p>
      <dl className="rates" aria-label="Harbour rates">
        <dt>Harbour</dt>
        {RESOURCES.map((resource) => <dd key={resource} className={rate(resource) ? 'open' : ''}><span>{RESOURCE_LABEL[resource]}</span> {rate(resource) ?? bankRate(game, humanId, resource)} for 1</dd>)}
      </dl>
    </Slab>
    <Goods label="You get" values={outgoing ? fill(outgoing.receive) : get}
      canAdd={(resource) => !accepted && !give[resource]}
      onAdd={outgoing ? undefined : (resource) => edit(() => setGet(step(resource, 1)))} onTake={outgoing ? undefined : (resource) => edit(() => setGet(step(resource, -1)))} />
  </Place>
}

const bankRate = (game: GameDisplayState, humanId: string, resource: Resource) => {
  const mine = Object.entries(game.buildings).filter(([, building]) => building.playerId === humanId).map(([vertexId]) => vertexId)
  const harbors = mine.flatMap((vertexId) => { const id = game.board.vertices[vertexId]?.harborId; const harbor = id && game.board.harbors.find((item) => item.id === id); return harbor ? [harbor] : [] })
  return harbors.some((harbor) => harbor.resource === resource) ? 2 : harbors.some((harbor) => !harbor.resource) ? 3 : 4
}

export function TradeResponse({ game, humanId, onAction }: Omit<TradeProps, 'onClose'>) {
  const trade = game.pendingTrade
  const [countering, setCountering] = useState(false)
  const [give, setGive] = useState<Resources>(() => fill(trade?.receive ?? {}))
  const [get, setGet] = useState<Resources>(() => fill(trade?.give ?? {}))
  if (!trade) return null
  const held = game.players.find((candidate) => candidate.id === humanId)!.resources
  const from = game.players.find((candidate) => candidate.id === trade.fromPlayerId)
  const name = from?.name ?? 'A player'
  const reply = (accept: boolean) => game.legalActions.find((action) => action.type === 'respond-trade' && action.accept === accept)
  const yes = reply(true)
  const no = reply(false)
  const fair = game.legalActions.some((action) => action.type === 'counter-trade') && resourceTotal(give) > 0 && resourceTotal(get) > 0 && RESOURCES.every((resource) => give[resource] <= held[resource] && !(give[resource] && get[resource]))
  const line = countering ? fair ? `${describeResources(give)} for ${describeResources(get)}.` : 'Change either cloth.' : yes ? `${name} gives you ${describeResources(trade.give)} for ${describeResources(trade.receive)}.` : RESOURCES.every((resource) => held[resource] >= (trade.receive[resource] ?? 0)) ? `${name} can’t cover ${describeResources(trade.give)} any more.` : `You don’t have ${describeResources(trade.receive)} to give.`
  const color = game.players.find((candidate) => candidate.id === humanId)?.color
  return <Place title={countering ? `Offer ${name} something else` : `${name} wants to trade`} className="trading" acts={countering ? <>
    <Tag tint="berry" disabled={!fair} onClick={() => from && onAction({ type: 'counter-trade', trade: { fromPlayerId: humanId, toPlayerId: from.id, give, receive: get } })}>Send to {name}</Tag>
    <Tag onClick={() => setCountering(false)}>Back</Tag>
  </> : <>
    <Tag tint="berry" disabled={!yes} onClick={() => yes && onAction(yes)}>Accept</Tag>
    <Tag onClick={() => setCountering(true)}>Change it</Tag>
    <Tag onClick={() => no && onAction(no)}>No thanks</Tag>
  </>}>
    <Goods label="You give" tint={color} values={countering ? give : fill(trade.receive)} note={countering ? (resource) => `${held[resource] - give[resource]} left` : (resource) => `you have ${held[resource]}`}
      canAdd={(resource) => give[resource] < held[resource] && !get[resource]} onAdd={countering ? (resource) => setGive(step(resource, 1)) : undefined} onTake={countering ? (resource) => setGive(step(resource, -1)) : undefined} />
    <Slab className="between" title={countering ? undefined : name}><p role="status">{line}</p></Slab>
    <Goods label="You get" tint={countering ? undefined : from?.color} values={countering ? get : fill(trade.give)}
      canAdd={(resource) => !give[resource]} onAdd={countering ? (resource) => setGet(step(resource, 1)) : undefined} onTake={countering ? (resource) => setGet(step(resource, -1)) : undefined} />
  </Place>
}

export function TradeWatch({ game, humanId }: { game: GameDisplayState; humanId: string }) {
  const trade = game.pendingTrade
  if (!trade || game.phase !== 'trade-response' || trade.fromPlayerId === humanId || trade.toPlayerId === humanId) return null
  const name = (id: string) => game.players.find((candidate) => candidate.id === id)?.name ?? 'a player'
  return <p className="prop trade-watch" data-prop="banner" data-cords={2} role="status">{name(trade.fromPlayerId)} offers {name(trade.toPlayerId)} {describeResources(trade.give)} for {describeResources(trade.receive)}.</p>
}
