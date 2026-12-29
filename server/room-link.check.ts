import assert from 'node:assert/strict'
import { once } from 'node:events'
import net from 'node:net'
import { createRealtimeServer } from './realtime-server'
import { closeRoomStore } from './room-service'
import { openRoomLink } from '../src/game/roomLink'
import type { RoomCredentials, RoomView } from '../src/game/room'

const server = createRealtimeServer()
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const port = (server.address() as net.AddressInfo).port

type Pipe = { up: boolean; down: boolean; ends: net.Socket[] }
const pipes: Pipe[] = []
const proxy = net.createServer((near) => {
  const far = net.connect(port, '127.0.0.1')
  const pipe: Pipe = { up: true, down: true, ends: [near, far] }
  pipes.push(pipe)
  near.on('data', (chunk) => { if (pipe.up) far.write(chunk) })
  far.on('data', (chunk) => { if (pipe.down) near.write(chunk) })
  near.on('error', () => undefined)
  far.on('error', () => undefined)
})
proxy.listen(0, '127.0.0.1')
await once(proxy, 'listening')
const proxyPort = (proxy.address() as net.AddressInfo).port

const post = async (path: string, body: unknown) => (await (await fetch(`http://127.0.0.1:${port}${path}`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
})).json()).data as { credentials: RoomCredentials }

const until = async (what: string, test: () => boolean, ms = 6_000) => {
  const end = Date.now() + ms
  while (!test()) {
    if (Date.now() > end) throw new Error(`Timed out: ${what}`)
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
}

const errors: string[] = []
const sit = (credentials: RoomCredentials, through: number) => {
  const seat = { room: undefined as RoomView | undefined, submitting: false, state: 'idle', link: undefined as unknown as ReturnType<typeof openRoomLink> }
  seat.link = openRoomLink({
    url: `ws://127.0.0.1:${through}/api/ws`,
    credentials,
    hidden: () => false,
    onRoom: (room) => { seat.room = room },
    onState: (state) => { seat.state = state },
    onError: (message) => { if (message) errors.push(message) },
    onSubmitting: (submitting) => { seat.submitting = submitting },
    onGone: () => errors.push('gone'),
    answerMs: 200,
    helloMs: 1_000,
    beatMs: 300,
  })
  return seat
}

const host = await post('/api/rooms', { name: 'Ada', seatsTotal: 3 })
const code = host.credentials.code
const others = [await post(`/api/rooms/${code}/seats`, { name: 'Bo', controller: 'human' }), await post(`/api/rooms/${code}/seats`, { name: 'Cy', controller: 'human' })]
const seats = [host, ...others].map(({ credentials }) => sit(credentials, proxyPort))
await until('everyone connects', () => seats.every((seat) => seat.state === 'connected'))

const silence = (way: 'up' | 'down') => { for (const pipe of pipes) pipe[way] = false }

silence('up')
assert.equal(seats[0].link.ask({ type: 'start', requestId: 'start' }), true)
await until('a start sent into silence still lands', () => seats.every((seat) => seat.room?.status === 'playing'))

for (const [turn, way] of (['up', 'down', 'up', 'down'] as const).entries()) {
  await until('someone can move', () => seats.every((seat) => seat.state === 'connected') && seats.some((seat) => seat.room?.game?.legalActions.length))
  const seat = seats.find((candidate) => candidate.room?.game?.legalActions.length)!
  const before = seat.room!.game!.revision
  silence(way)
  const action = { type: 'action', requestId: `move-${turn}`, expectedRevision: before, action: seat.room!.game!.legalActions[0] } as const
  assert.equal(seat.link.ask(action), true)
  assert.equal(seat.link.ask({ ...action, requestId: 'second-tap' }), false)
  await until(`move ${turn} lands once, silent ${way}`, () => seats.every((candidate) => candidate.room?.game?.revision === before + 1))
  await until('the table is released', () => !seat.submitting)
}

const quiet = seats[0].room!.game!.revision
const opened = pipes.length
silence('down')
await until('idle seats notice silence by themselves', () => pipes.length >= opened + 3 && seats.every((seat) => seat.state === 'connected'))
assert.equal(seats[0].room!.game!.revision, quiet)
assert.deepEqual(errors, [])

for (const seat of seats) seat.link.close()
for (const pipe of pipes) for (const end of pipe.ends) end.destroy()
proxy.close()
server.closeAllConnections()
server.close()
await closeRoomStore()
console.log('Room link checks passed: moves sent into a silent connection land once, and idle seats reconnect.')
process.exit(0)
