import { applyAction, createGame, getPlayerView } from '/Users/aditya.nawal/projects/katan-agents/src/game/engine.js'
import type { GameState } from '/Users/aditya.nawal/projects/katan-agents/src/game/types.js'

const table = () => {
  const state = createGame({ seed: 301, controllers: ['human', 'agent', 'agent'] })
  state.phase = 'action'
  state.activePlayerIndex = 0
  state.actingPlayerId = 'p0'
  state.lastRoll = [3, 4]
  state.players[0].resources = { brick: 2, lumber: 0, ore: 0, grain: 0, wool: 0 }
  state.players[1].resources = { brick: 0, lumber: 0, ore: 2, grain: 0, wool: 0 }
  return state
}
const size = (state: GameState, who: string = 'p0') => Buffer.byteLength(JSON.stringify(getPlayerView(state, who)), 'utf8')
const ok = (r: ReturnType<typeof applyAction>) => { if (!r.ok) throw new Error(r.message); return r.state }

const clean = table()
console.log('action-phase view, no trade has happened      ', size(clean))

const offered = ok(applyAction(clean, { type: 'offer-trade', trade: { fromPlayerId: 'p0', toPlayerId: 'p1', give: { brick: 1 }, receive: { ore: 1 } } }))
console.log('while an offer is live (p1 view)              ', size(offered, 'p1'), ' tradeOffer present:', Boolean(getPlayerView(offered, 'p1').publicState.tradeOffer))

const settled = ok(applyAction(offered, { type: 'respond-trade', accept: true }))
console.log('right after it settles                        ', size(settled, 'p0'), ' tradeResolution present:', Boolean(getPlayerView(settled, 'p0').publicState.tradeResolution))

let later = ok(applyAction(settled, { type: 'end-turn' }))
console.log('next seat, one turn later                     ', size(later, 'p1'), ' tradeResolution present:', Boolean(getPlayerView(later, 'p1').publicState.tradeResolution))
for (let i = 0; i < 6; i += 1) {
  later.phase = 'action'
  later.lastRoll = [3, 4]
  later.actingPlayerId = later.players[later.activePlayerIndex].id
  later = ok(applyAction(later, { type: 'end-turn' }))
}
const view = getPlayerView(later, 'p2')
console.log('seven turns later                             ', size(later, 'p2'), ' tradeResolution present:', Boolean(view.publicState.tradeResolution))
console.log('  tradeResolution bytes                       ', Buffer.byteLength(JSON.stringify(view.publicState.tradeResolution ?? null), 'utf8'))
const broadcastActions = getPlayerView(clean, 'p0').legalActions.filter((a) => a.type === 'broadcast-trade')
console.log('  broadcast-trade entries in an action view   ', broadcastActions.length, Buffer.byteLength(JSON.stringify(broadcastActions), 'utf8'), 'bytes')
const offerActions = getPlayerView(clean, 'p0').legalActions.filter((a) => a.type === 'offer-trade')
console.log('  offer-trade entries for comparison          ', offerActions.length, Buffer.byteLength(JSON.stringify(offerActions), 'utf8'), 'bytes')

const fat = table()
fat.players[0].resources = { brick: 2, lumber: 2, ore: 2, grain: 2, wool: 2 }
const fatView = getPlayerView(fat, 'p0')
const fatBroadcast = fatView.legalActions.filter((a) => a.type === 'broadcast-trade')
const fatOffer = fatView.legalActions.filter((a) => a.type === 'offer-trade')
console.log('worst case, a hand of every resource:')
console.log('  broadcast-trade                             ', fatBroadcast.length, Buffer.byteLength(JSON.stringify(fatBroadcast), 'utf8'), 'bytes')
console.log('  offer-trade                                 ', fatOffer.length, Buffer.byteLength(JSON.stringify(fatOffer), 'utf8'), 'bytes')
