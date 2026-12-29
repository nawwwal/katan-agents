import { useState } from 'react'
import type { GameAction, GameDisplayState, Resource, Resources } from '../game/types'
import { RESOURCES, emptyResources } from '../game/types'
import { Neighbours } from './Cast'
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
  const [facing, setFacing] = useState(rivals[0]?.id)
  const [read, setRead] = useState(game.tradeResolution?.id)
  const nameOf = (id?: string) => game.players.find((candidate) => candidate.id === id)?.name ?? 'They'
  const held = player.resources
  const outgoing = game.tradeOffer?.fromPlayerId === humanId ? game.tradeOffer : undefined
  const answer = !outgoing && game.tradeResolution && game.tradeResolution.id !== read && game.tradeResolution.fromPlayerId === humanId ? game.tradeResolution : undefined
  const accepted = answer?.outcome === 'accepted'
  const set = outgoing ?? (accepted ? { give, receive: get } : undefined)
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

  const takeBack = game.legalActions.find((action) => action.type === 'withdraw-trade')

  const line = outgoing ? outgoing.toPlayerIds.length > 1 ? 'Everyone is thinking about it.' : `${nameOf(outgoing.toPlayerIds[0])} is thinking about it.`
    : accepted ? `Done. ${nameOf(answer.acceptedBy)} said yes.`
      : answer?.outcome === 'no-takers' ? 'Nobody wants that. Change it, or use the harbour.'
        : answer?.outcome === 'declined' ? `${nameOf(answer.declinedBy.at(-1))} said no. Try someone else, or change it.`
          : swapped ? swapped
          : !resourceTotal(held) ? 'You have nothing to trade yet.'
            : swapReady && swap ? `The harbour gives 1 ${RESOURCE_LABEL[swap.receive].toLowerCase()} for ${swap.ratio} ${RESOURCE_LABEL[swap.give].toLowerCase()}.`
              : swap && from ? `The harbour wants ${swap.ratio} ${RESOURCE_LABEL[from].toLowerCase()}. Players can say yes to anything.`
                : ready ? `${describeResources(give)} for ${describeResources(get)}.`
                  : giving || getting ? 'Now the other cloth.' : 'Put goods on both cloths.'

  const across = outgoing?.toPlayerIds.find((id) => !refused.includes(id)) ?? answer?.acceptedBy ?? facing
  const seat = (id?: string) => game.players.find((candidate) => candidate.id === id)?.color
  return <Place title="Trade" className="trading" bench onClose={set ? undefined : onClose} closeLabel={swapped ? 'Done' : 'Never mind'} acts={set
    ? takeBack && !accepted ? <Tag onClick={() => onAction(takeBack)}>Take it back</Tag> : null
    : <>
      {ready && legalAll ? <Tag onClick={offerAll}>Ask everyone</Tag> : null}
      {rivals.map((rival) => ready && legalTo(rival.id) && !refused.includes(rival.id) ? <Tag key={rival.id} tint={seat(rival.id)} onClick={() => offer(rival.id)} onPointerEnter={() => setFacing(rival.id)} onFocus={() => setFacing(rival.id)} aria-label={`Ask ${rival.name}, who holds ${rival.resourceCount}`}>Ask {rival.name}</Tag> : null)}
      {swapReady ? <Tag onClick={doSwap}>Swap at the harbour</Tag> : null}
    </>}>
    <Neighbours people={rivals.map((rival) => ({ id: rival.id, color: rival.color, mood: refused.includes(rival.id) ? 'no' : outgoing && !outgoing.toPlayerIds.includes(rival.id) || accepted && rival.id !== across ? 'dusk' : 'bright', onFace: outgoing || accepted ? undefined : () => setFacing(rival.id), onPick: ready && legalTo(rival.id) && !accepted && !refused.includes(rival.id) ? () => offer(rival.id) : undefined }))} />
    <Goods label="You give" side="left" values={set ? fill(set.give) : give} held={set ? undefined : held}
      canAdd={(resource) => give[resource] < held[resource] && !get[resource]}
      onAdd={set ? undefined : (resource) => edit(() => setGive(step(resource, 1)))} onTake={set ? undefined : (resource) => edit(() => setGive(step(resource, -1)))} />
    <Slab className="between" framed>
      <p className={`deal ${accepted ? 'done' : ''}`} role="status" key={line} onAnimationEnd={accepted ? onClose : undefined}>{line}</p>
      {swaps.length && !ready && !outgoing && !accepted && !answer ? <p className="quiet">Harbour: {RESOURCES.filter(rate).map((resource) => `${rate(resource)} ${RESOURCE_LABEL[resource].toLowerCase()}`).join(' or ')} for any 1.</p> : null}
    </Slab>
    <Goods label="You get" side="right" tint={seat(across)} values={set ? fill(set.receive) : get}
      canAdd={(resource) => !give[resource]}
      onAdd={set ? undefined : (resource) => edit(() => setGet(step(resource, 1)))} onTake={set ? undefined : (resource) => edit(() => setGet(step(resource, -1)))} />
  </Place>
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
  const yes = game.legalActions.find((action) => action.type === 'accept-trade')
  const no = game.legalActions.find((action) => action.type === 'decline-trade')
  const open = game.legalActions.some((action) => action.type === 'counter-trade')
  const fair = open && resourceTotal(give) > 0 && resourceTotal(get) > 0 && RESOURCES.every((resource) => give[resource] <= held[resource] && !(give[resource] && get[resource]))
  const line = countering ? fair ? `${describeResources(give)} for ${describeResources(get)}.` : 'Change either cloth.' : yes ? `${name} gives ${describeResources(trade.give)} for your ${describeResources(trade.receive)}.` : RESOURCES.every((resource) => held[resource] >= (trade.receive[resource] ?? 0)) ? `${name} can’t cover ${describeResources(trade.give)} any more.` : `You don’t have ${describeResources(trade.receive)} to give.`
  return <Place title={countering ? `Offer ${name} something else` : `${name} wants to trade`} className="trading" bench acts={countering ? <>
    {fair && from ? <Tag onClick={() => onAction({ type: 'counter-trade', trade: { fromPlayerId: humanId, toPlayerId: from.id, give, receive: get } })}>Send to {name}</Tag> : null}
    <Tag onClick={() => setCountering(false)}>Back</Tag>
  </> : <>
    {yes ? <Tag onClick={() => onAction(yes)}>Accept</Tag> : null}
    {open ? <Tag onClick={() => setCountering(true)}>Change it</Tag> : null}
    <Tag onClick={() => no && onAction(no)}>No thanks</Tag>
  </>}>
    {from ? <Neighbours people={[{ id: from.id, color: from.color }]} /> : null}
    <Goods label="You give" side="left" values={countering ? give : fill(trade.receive)} held={held}
      canAdd={(resource) => give[resource] < held[resource] && !get[resource]} onAdd={countering ? (resource) => setGive(step(resource, 1)) : undefined} onTake={countering ? (resource) => setGive(step(resource, -1)) : undefined} />
    <Slab className="between" framed><p className="deal" role="status">{line}</p></Slab>
    <Goods label="You get" side="right" tint={from?.color} values={countering ? get : fill(trade.give)}
      canAdd={(resource) => !give[resource]} onAdd={countering ? (resource) => setGet(step(resource, 1)) : undefined} onTake={countering ? (resource) => setGet(step(resource, -1)) : undefined} />
  </Place>
}
