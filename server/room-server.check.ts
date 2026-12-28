import assert from 'node:assert/strict'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import WebSocket from 'ws'
import { createRealtimeServer } from './realtime-server'
import { closeRoomStore } from './room-service'
import type { ServerRoomMessage } from '../src/game/room'

const server = createRealtimeServer()
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const port = (server.address() as AddressInfo).port
const baseUrl = `http://127.0.0.1:${port}`

const health = await fetch(`${baseUrl}/api/health`)
assert.equal(health.status, 200)
assert.deepEqual(await health.json(), { ok: true, storage: 'memory' })

const post = async (path: string, body: unknown) => fetch(`${baseUrl}${path}`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
})

const boardOptions = { balancedPips: true, desert: 'center', harbors: 'fixed' }
const rejectedSeed = await post('/api/rooms', { name: 'Aditya', seatsTotal: 3, boardSeed: -4 })
assert.equal(rejectedSeed.status, 400)
assert.equal((await rejectedSeed.json()).error.code, 'invalid_board_seed')

const create = await post('/api/rooms', { name: 'Aditya', seatsTotal: 3, boardSeed: 4_242, boardOptions, character: 'postie' })
assert.equal(create.status, 201)
const host = (await create.json()).data
assert.equal(host.room.boardSeed, 4_242)
assert.deepEqual(host.room.boardOptions, boardOptions)
const code = host.credentials.code as string
assert.match(code, /^[A-Z2-9]{6}$/)

const blueResponse = await post(`/api/rooms/${code}/seats`, { name: 'Mara', controller: 'human', character: 'postie' })
const recoverableJoin = { name: 'Ivo', controller: 'agent', joinId: 'runner-idempotency-1234', playerKey: 'A'.repeat(43) }
const amberResponse = await post(`/api/rooms/${code}/seats`, recoverableJoin)
assert.equal(blueResponse.status, 201)
assert.equal(amberResponse.status, 201)
const blue = (await blueResponse.json()).data
const amber = (await amberResponse.json()).data
const repeated = await post(`/api/rooms/${code}/seats`, recoverableJoin)
assert.equal(repeated.status, 201)
const repeatedData = (await repeated.json()).data
assert.equal(repeatedData.reused, true)
assert.equal(repeatedData.credentials.playerId, amber.credentials.playerId)
assert.equal(repeatedData.room.seats.length, 3)
assert.equal(JSON.stringify(repeatedData.room).includes('tokenHash'), false)
assert.equal(JSON.stringify(repeatedData.room).includes('joinIdHash'), false)
const conflictingRecovery = await post(`/api/rooms/${code}/seats`, { ...recoverableJoin, playerKey: 'B'.repeat(43) })
assert.equal(conflictingRecovery.status, 409)
assert.equal((await conflictingRecovery.json()).error.code, 'join_id_conflict')
const full = await post(`/api/rooms/${code}/seats`, { name: 'Overflow', controller: 'agent' })
assert.equal(full.status, 409)
assert.equal((await full.json()).error.code, 'room_full')

const unauthenticated = new WebSocket(`ws://127.0.0.1:${port}/api/ws`)
await once(unauthenticated, 'open')
const unauthenticatedMessages: ServerRoomMessage[] = []
unauthenticated.on('message', (data) => unauthenticatedMessages.push(JSON.parse(data.toString()) as ServerRoomMessage))
unauthenticated.send(JSON.stringify({ type: 'ping' }))
await once(unauthenticated, 'close')
const unauthenticatedError = unauthenticatedMessages.findLast((message): message is Extract<ServerRoomMessage, { type: 'error' }> => message.type === 'error')
assert.equal(unauthenticatedError?.error.code, 'hello_required')

const connect = async (token: string) => {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/api/ws`)
  await once(socket, 'open')
  const messages: ServerRoomMessage[] = []
  socket.on('message', (data) => messages.push(JSON.parse(data.toString()) as ServerRoomMessage))
  socket.send(JSON.stringify({ type: 'hello', code, token }))
  while (!messages.some((message) => message.type === 'snapshot')) await new Promise((resolve) => setTimeout(resolve, 5))
  return { socket, messages }
}

const clients = await Promise.all([host, blue, amber].map((entry) => connect(entry.credentials.token)))
const latest = (client: typeof clients[number]) => client.messages.filter((message): message is Extract<ServerRoomMessage, { type: 'snapshot' }> => message.type === 'snapshot').at(-1)!.room
const facesNow = (client: typeof clients[number]) => latest(client).seats.map((seat) => seat.character)
const refusedWith = async (client: typeof clients[number], requestId: string) => {
  while (!client.messages.some((message) => message.type === 'error' && message.requestId === requestId)) await new Promise((resolve) => setTimeout(resolve, 5))
  return client.messages.find((message): message is Extract<ServerRoomMessage, { type: 'error' }> => message.type === 'error' && message.requestId === requestId)!.error.code
}
assert.equal(facesNow(clients[0])[0], 'postie')
assert.equal(new Set(facesNow(clients[0])).size, 3, 'nobody shares a face, even when two people ask for the same one')
clients[1].socket.send(JSON.stringify({ type: 'character', requestId: 'face-1', character: 'farmer' }))
while (!clients.every((client) => facesNow(client)[1] === 'farmer')) await new Promise((resolve) => setTimeout(resolve, 5))
clients[2].socket.send(JSON.stringify({ type: 'character', requestId: 'face-2', character: 'farmer' }))
assert.equal(await refusedWith(clients[2], 'face-2'), 'character_taken')

clients[0].socket.send(JSON.stringify({ type: 'start', requestId: 'start-1' }))
while (!clients.every((client) => client.messages.some((message) => message.type === 'snapshot' && message.room.status === 'playing'))) await new Promise((resolve) => setTimeout(resolve, 5))

const replayAfterStart = await post(`/api/rooms/${code}/seats`, recoverableJoin)
assert.equal(replayAfterStart.status, 201)
assert.equal((await replayAfterStart.json()).data.credentials.playerId, amber.credentials.playerId)

clients[1].socket.send(JSON.stringify({ type: 'character', requestId: 'face-3', character: 'student' }))
assert.equal(await refusedWith(clients[1], 'face-3'), 'room_started')
assert.equal(facesNow(clients[0])[1], 'farmer')

const views = clients.map(latest)
assert.deepEqual(views[0].seats.map((seat) => seat.controller), ['human', 'human', 'agent'])
assert.ok(views.every((view) => view.game?.privateState && view.game.playerId === view.viewerPlayerId))

// The host previewed one island while creating the room; that is the island being played.
const playedBoard = views[0].game!.publicState.board
assert.equal(playedBoard.generation.seed, 4_242)
assert.deepEqual(playedBoard.generation.options, boardOptions)
assert.deepEqual(playedBoard.generation.relaxed, [])
const desert = playedBoard.hexes.find((hex) => hex.terrain === 'desert')!
assert.equal(Math.max(Math.abs(desert.q), Math.abs(desert.r), Math.abs(desert.q + desert.r)), 0)

const actorId = views[0].game!.publicState.actingPlayerId
const actorIndex = views.findIndex((view) => view.viewerPlayerId === actorId)
const actor = clients[actorIndex]
const actorView = latest(actor)
const action = actorView.game!.legalActions[0]
actor.socket.send(JSON.stringify({ type: 'action', requestId: 'action-1', expectedRevision: 0, action }))
while (!clients.every((client) => latest(client).game?.revision === 1)) await new Promise((resolve) => setTimeout(resolve, 5))

actor.socket.send(JSON.stringify({ type: 'action', requestId: 'stale-1', expectedRevision: 0, action }))
while (!actor.messages.some((message) => message.type === 'error' && message.requestId === 'stale-1')) await new Promise((resolve) => setTimeout(resolve, 5))
const stale = actor.messages.find((message): message is Extract<ServerRoomMessage, { type: 'error' }> => message.type === 'error' && message.requestId === 'stale-1')
assert.equal(stale?.error.code, 'stale_revision')

const invalid = await fetch(`${baseUrl}/api/rooms/${code}`, { headers: { authorization: 'Bearer wrong-token' } })
assert.equal(invalid.status, 403)

// A live socket answers its heartbeat for the seat, not for the socket, so a
// client can tell a quiet room from one that is no longer there.
clients[0].socket.send(JSON.stringify({ type: 'ping' }))
while (!clients[0].messages.some((message) => message.type === 'pong')) await new Promise((resolve) => setTimeout(resolve, 5))

/**
 * The intended way to play is a human host plus several agent seats on one
 * machine, so every seat shares one address. Charging the address for every
 * connection meant those seats spent each other's budget and locked the host
 * out of their own room after forty reconnects between them. A seat that proves
 * it holds a credential this server minted stops being charged to the address,
 * so the whole table can reconnect well past that ceiling.
 */
const reconnect = async (token: string) => {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/api/ws`)
  // Listen before opening. A refusal can arrive in the same batch as the
  // handshake, and a listener attached after `open` misses it.
  const messages: ServerRoomMessage[] = []
  socket.on('message', (data) => messages.push(JSON.parse(data.toString()) as ServerRoomMessage))
  await once(socket, 'open')
  socket.send(JSON.stringify({ type: 'hello', code, token }))
  while (!messages.some((message) => message.type === 'snapshot' || message.type === 'error')) await new Promise((resolve) => setTimeout(resolve, 2))
  socket.close()
  // A refused socket is already gone by now, and `once` on a closed socket waits forever.
  while (socket.readyState !== WebSocket.CLOSED) await new Promise((resolve) => setTimeout(resolve, 2))
  return messages.findLast((message): message is Extract<ServerRoomMessage, { type: 'error' }> => message.type === 'error')?.error.code
}

const seats = [host, blue, amber].map((entry) => entry.credentials.token as string)
const refusals: (string | undefined)[] = []
for (let round = 0; round < 14; round += 1) {
  for (const token of seats) refusals.push(await reconnect(token))
}
assert.deepEqual(refusals.filter(Boolean), [], `forty-two seated reconnects from one address must all land, refused: ${refusals.filter(Boolean).join(', ')}`)

// One seat's storm is charged to that seat and reaches no further. The host has
// spent fourteen of its thirty, so sixteen more puts it over on its own.
const stormed: (string | undefined)[] = []
for (let attempt = 0; attempt < 20; attempt += 1) stormed.push(await reconnect(seats[0]))
assert.equal(stormed.at(-1), 'rate_limited', 'a seat that storms the socket must be throttled on its own credential')
assert.equal(await reconnect(seats[1]), undefined, 'a throttled seat must not cost the seat beside it its connection')
assert.equal(await reconnect(seats[2]), undefined, 'a throttled seat must not cost the seat beside it its connection')

for (const client of clients) client.socket.close()
await Promise.all(clients.map((client) => once(client.socket, 'close')))
await new Promise<void>((resolve) => server.close(() => resolve()))
await closeRoomStore()

console.log('room server check passed: health, create, join, board seed and options plumbed into the played island, no bots, pre-auth rejection, private views, a face each, realtime action fanout, stale revision, seat auth, seat heartbeat, seats sharing one address, per-seat throttling')
