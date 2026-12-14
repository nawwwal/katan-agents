import WebSocket from 'ws'
import assert from 'node:assert/strict'
import { chooseSimulationAction } from '/Users/aditya.nawal/projects/katan-agents/src/game/simulationPolicy.js'
import { currentActorId } from '/Users/aditya.nawal/projects/katan-agents/src/game/engine.js'
import type { GameAction, PlayerView } from '/Users/aditya.nawal/projects/katan-agents/src/game/types.js'
import { RESOURCES } from '/Users/aditya.nawal/projects/katan-agents/src/game/types.js'

const BASE = 'http://127.0.0.1:8787'
const post = async (path: string, body: unknown) => {
  const r = await fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const j = await r.json() as any
  if (!r.ok) throw new Error(JSON.stringify(j))
  return j.data
}

const host = await post('/api/rooms', { name: 'You', seatsTotal: 3 })
const code = host.credentials.code
const marlow = await post(`/api/rooms/${code}/seats`, { name: 'Marlow', controller: 'agent' })
const ansel = await post(`/api/rooms/${code}/seats`, { name: 'Ansel', controller: 'agent' })
console.log('room', code)

type Seat = { ws: WebSocket; view?: PlayerView; creds: any; auto: boolean; decline: boolean }
const seats: Seat[] = []
const waiters: Array<() => void> = []

const connect = (creds: any, auto: boolean) => new Promise<Seat>((resolve) => {
  const ws = new WebSocket('ws://127.0.0.1:8787/api/ws')
  const seat: Seat = { ws, creds, auto, decline: false }
  ws.on('open', () => ws.send(JSON.stringify({ type: 'hello', code, token: creds.token })))
  ws.on('message', (raw) => {
    const msg = JSON.parse(String(raw))
    if (msg.type === 'error') { console.log(`[${creds.playerId}] ERR`, msg.error.code, msg.error.message); return }
    if (msg.type !== 'snapshot') return
    seat.view = msg.room.game
    if (msg.room.status === 'lobby' && creds.playerId === 'p0' && msg.room.seats.length === 3) ws.send(JSON.stringify({ type: 'start', requestId: 's1' }))
    for (const w of waiters.splice(0)) w()
    if (seat.auto && seat.view) void step(seat)
    resolve(seat)
  })
})

const sent = new Map<string, number>()
const step = async (seat: Seat) => {
  const view = seat.view!
  if (view.phase === 'game-over') return
  const mine = view.legalActions.length > 0
  if (!mine) return
  if (sent.get(seat.creds.playerId) === view.revision) return
  let action: GameAction | undefined = chooseSimulationAction(view)
  if (!action) return
  if (seat.decline && (action.type === 'respond-trade' || action.type === 'accept-trade')) {
    action = view.legalActions.find((a) => a.type === 'decline-trade') ?? { type: 'respond-trade', accept: false }
  }
  sent.set(seat.creds.playerId, view.revision)
  seat.ws.send(JSON.stringify({ type: 'action', requestId: `r${Math.random()}`, expectedRevision: view.revision, action }))
}

const settle = () => new Promise<void>((resolve) => { waiters.push(resolve); setTimeout(resolve, 400) })

const p0 = await connect(host.credentials, false)
const p1 = await connect(marlow.credentials, true)
const p2 = await connect(ansel.credentials, true)

const play = async (action: GameAction, label: string) => {
  const before = p0.view!.revision
  p0.ws.send(JSON.stringify({ type: 'action', requestId: `h${Math.random()}`, expectedRevision: before, action }))
  for (let i = 0; i < 40 && p0.view!.revision === before; i += 1) await settle()
  assert.notEqual(p0.view!.revision, before, `${label} was refused`)
}

// walk the human seat through setup and up to its own action phase
for (let guard = 0; guard < 400; guard += 1) {
  await settle()
  const view = p0.view
  if (!view) continue
  if (view.phase === 'action' && currentActorId(view.publicState as any) === 'p0') break
  if (view.legalActions.length) await step({ ...p0, auto: true })
}

let view = p0.view!
console.log('reached action phase at revision', view.revision, 'hand', JSON.stringify(view.privateState.resources))

const ids: number[] = []
const rich = () => RESOURCES.filter((r) => p0.view!.privateState.resources[r] > 0)

// 1..3: three directed player trades in a row, in one turn
for (let round = 0; round < 3; round += 1) {
  const give = rich()[0]
  const want = RESOURCES.find((r) => r !== give)!
  assert.ok(give, 'the seat needs something to trade')
  await play({ type: 'offer-trade', trade: { fromPlayerId: 'p0', toPlayerId: round % 2 ? 'p2' : 'p1', give: { [give]: 1 }, receive: { [want]: 1 } } }, `offer ${round}`)
  for (let i = 0; i < 20 && p0.view!.phase === 'trade-response'; i += 1) await settle()
  const resolution = p0.view!.publicState.tradeResolution
  assert.ok(resolution, `offer ${round} produced no resolution`)
  ids.push(resolution!.id)
  console.log(`  trade ${round + 1}: offer ${resolution!.id} -> ${resolution!.outcome}${resolution!.acceptedBy ? ` by ${resolution!.acceptedBy}` : ''}`)
  assert.equal(p0.view!.phase, 'action', 'the turn comes straight back')
  assert.equal(p0.view!.legalActions.some((a) => a.type === 'offer-trade'), true, `trade ${round + 1} must not be the last`)
}

// 4: a bank trade between player trades, then another player trade
const bank = p0.view!.legalActions.find((a) => a.type === 'maritime-trade')
if (bank) {
  await play(bank, 'bank trade')
  console.log('  bank trade accepted, phase', p0.view!.phase)
}
{
  const give = rich()[0]
  const want = RESOURCES.find((r) => r !== give)!
  await play({ type: 'offer-trade', trade: { fromPlayerId: 'p0', toPlayerId: 'p1', give: { [give]: 1 }, receive: { [want]: 1 } } }, 'offer after bank')
  for (let i = 0; i < 20 && p0.view!.phase === 'trade-response'; i += 1) await settle()
  ids.push(p0.view!.publicState.tradeResolution!.id)
  console.log('  trade after a bank trade:', p0.view!.publicState.tradeResolution!.outcome)
}

// 5: an offer to the whole table
{
  const give = rich()[0]
  const want = RESOURCES.find((r) => r !== give)!
  await play({ type: 'broadcast-trade', trade: { fromPlayerId: 'p0', give: { [give]: 1 }, receive: { [want]: 1 } } }, 'broadcast')
  assert.equal(p0.view!.publicState.tradeOffer!.toPlayerIds.length, 2, 'a broadcast offer reaches both rivals')
  for (let i = 0; i < 20 && p0.view!.phase === 'trade-response'; i += 1) await settle()
  const resolution = p0.view!.publicState.tradeResolution!
  ids.push(resolution.id)
  console.log('  broadcast:', resolution.outcome, resolution.acceptedBy ?? resolution.declinedBy.join(','))
}

// 6: nobody wants it
{
  p1.decline = true
  p2.decline = true
  const give = rich()[0]
  const want = RESOURCES.find((r) => r !== give)!
  await play({ type: 'broadcast-trade', trade: { fromPlayerId: 'p0', give: { [give]: 1 }, receive: { [want]: 1 } } }, 'broadcast nobody wants')
  for (let i = 0; i < 30 && p0.view!.phase === 'trade-response'; i += 1) await settle()
  const resolution = p0.view!.publicState.tradeResolution!
  ids.push(resolution.id)
  console.log('  no-takers run:', resolution.outcome, 'declinedBy', resolution.declinedBy.join(','))
  assert.equal(resolution.outcome, 'no-takers', 'every rival refusing is a no-takers, said by the engine')
}

assert.deepEqual(ids, [...ids].toSorted((a, b) => a - b))
assert.equal(new Set(ids).size, ids.length, 'every answer in the turn has its own id')
assert.equal(p0.view!.legalActions.some((a) => a.type === 'end-turn'), true, 'the turn is still the seat’s own')
console.log('marathon passed:', ids.length, 'trades in one turn, resolution ids', ids.join(' '))
process.exit(0)
