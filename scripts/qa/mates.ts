import WebSocket from 'ws'
import { chooseSimulationAction } from '../../src/game/simulationPolicy'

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
  const connect = () => {
    const socket = new WebSocket(`${base.replace(/^http/, 'ws')}/api/ws`)
    const beat = setInterval(() => socket.send(JSON.stringify({ type: 'ping' })), 15000)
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
        console.log('The game is over.')
        process.exit(0)
      }
      if (message.room.status !== 'playing' || !view.legalActions.length || view.publicState.revision === seen) return
      seen = view.publicState.revision
      const action = chooseSimulationAction(view)
      if (action) setTimeout(() => socket.readyState === WebSocket.OPEN && socket.send(JSON.stringify({ type: 'action', requestId: crypto.randomUUID(), expectedRevision: view.publicState.revision, action })), Number(pause))
    })
  }
  connect()
}
console.log(`${names.join(' and ')} are in ${code.toUpperCase()}. Start the game; press Ctrl+C here when you are done.`)
