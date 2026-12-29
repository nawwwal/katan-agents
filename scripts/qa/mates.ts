import WebSocket from 'ws'
import { chooseSimulationAction } from '../../src/game/simulationPolicy'
import { RESOURCES, type GameAction, type PlayerView, type Resource } from '../../src/game/types'

const total = (goods: Partial<Record<Resource, number>>) => Object.values(goods).reduce((sum, count) => sum + count, 0)

const haggle = (view: PlayerView, asked: { turn: string }): GameAction | undefined => {
  const { publicState: state, privateState: { resources }, playerId, legalActions } = view
  const plenty = RESOURCES.toSorted((a, b) => resources[b] - resources[a])[0]
  const scarce = RESOURCES.toSorted((a, b) => resources[a] - resources[b])[0]
  const offer = state.tradeOffer
  if (state.phase === 'trade-response' && offer && offer.fromPlayerId !== playerId) {
    const yes = legalActions.find((action) => action.type === 'accept-trade')
    const no = legalActions.find((action) => action.type === 'decline-trade')
    const wanted = RESOURCES.some((resource) => (offer.give[resource] ?? 0) > 0 && resources[resource] < 2)
    if (yes && wanted && total(offer.give) >= total(offer.receive)) return yes
    const counter = legalActions.some((action) => action.type === 'counter-trade')
    if (counter && offer.id % 3 === 0 && resources[plenty] > 1 && plenty !== scarce) return { type: 'counter-trade', trade: { fromPlayerId: playerId, toPlayerId: offer.fromPlayerId, give: { [plenty]: 1 }, receive: { [scarce]: 1 } } }
    return no
  }
  const turn = `${state.activePlayerIndex}:${state.lastRoll}`
  if (state.phase !== 'action' || asked.turn === turn || resources[plenty] < 2 || resources[scarce] > 0) return
  asked.turn = turn
  const rivals = state.players.filter((player) => player.id !== playerId && player.resourceCount > 0)
  if (!rivals.length) return
  const deal = { fromPlayerId: playerId, give: { [plenty]: 1 }, receive: { [scarce]: 1 } }
  return state.revision % 2 ? { type: 'broadcast-trade', trade: deal } : { type: 'offer-trade', trade: { ...deal, toPlayerId: rivals[state.revision % rivals.length].id } }
}

const [code, count = '2', pause = '1600'] = process.argv.slice(2)
const base = process.env.KATAN_SERVER_URL ?? 'http://127.0.0.1:8787'
const names = ['Marlow', 'Ansel', 'Ivo'].slice(0, Number(count))

if (!code) {
  console.log('Usage: npm run mates -- ROOMCODE [how many] [pause in ms]')
  process.exit(1)
}

for (const name of names) {
  const answer = await fetch(`${base}/api/rooms/${code.toUpperCase()}/seats`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, controller: 'human' }) }).then((reply) => reply.json(), () => undefined)
  if (!answer?.data) {
    console.log(`${name} could not sit down: ${answer?.error?.message ?? `no room server at ${base}`}`)
    process.exit(1)
  }
  const { token } = answer.data.credentials
  let seen = -1
  const asked = { turn: '' }
  const connect = () => {
    const socket = new WebSocket(`${base.replace(/^http/, 'ws')}/api/ws`)
    const beat = setInterval(() => { if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'ping' })) }, 15000)
    socket.on('open', () => socket.send(JSON.stringify({ type: 'hello', code: code.toUpperCase(), token })))
    socket.on('error', () => undefined)
    socket.on('close', () => {
      clearInterval(beat)
      seen = -1
      setTimeout(connect, 1000)
    })
    socket.on('message', (raw) => {
      const message = JSON.parse(raw.toString())
      const view = message.type === 'snapshot' ? message.room.game : undefined
      if (!view) return
      if (view.publicState.winnerId) {
        seen = -1
        return
      }
      if (message.room.status !== 'playing' || !view.legalActions.length || view.publicState.revision === seen) return
      seen = view.publicState.revision
      const action = haggle(view, asked) ?? chooseSimulationAction(view)
      if (action) setTimeout(() => socket.readyState === WebSocket.OPEN && socket.send(JSON.stringify({ type: 'action', requestId: crypto.randomUUID(), expectedRevision: view.publicState.revision, action })), Number(pause))
    })
  }
  connect()
}
console.log(`${names.join(' and ')} are in ${code.toUpperCase()}. Start the game; press Ctrl+C here when you are done.`)
