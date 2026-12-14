import WebSocket from 'ws'
import { writeFileSync, readFileSync } from 'node:fs'
import { chooseSimulationAction } from '/Users/aditya.nawal/projects/katan-agents/src/game/simulationPolicy.js'
import { currentActorId } from '/Users/aditya.nawal/projects/katan-agents/src/game/engine.js'
import type { PlayerView } from '/Users/aditya.nawal/projects/katan-agents/src/game/types.js'

const BASE = 'http://127.0.0.1:8787'
const DIR = '/private/tmp/claude-502/-Users-aditya-nawal-projects-katan-agents/410d80a4-9a49-48b5-9853-042ca20d416d/scratchpad'
const HOST_TURNS = Number(process.env.HOST_TURNS ?? 2)

const post = async (path: string, body: unknown) => {
  const r = await fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const j = await r.json() as any
  if (!r.ok) throw new Error(JSON.stringify(j))
  return j.data
}

const ctl = () => { try { return JSON.parse(readFileSync(`${DIR}/tradectl.json`, 'utf8')) } catch { return {} as any } }

const host = await post('/api/rooms', { name: 'You', seatsTotal: 3 })
const code = host.credentials.code
const marlow = await post(`/api/rooms/${code}/seats`, { name: 'Marlow', controller: 'agent' })
const ansel = await post(`/api/rooms/${code}/seats`, { name: 'Ansel', controller: 'agent' })
writeFileSync(`${DIR}/tradecreds.json`, JSON.stringify(host.credentials))
console.log('ROOM', code)

let hostTurns = 0
let handedOver = false

const drive = (credentials: any, isHost: boolean) => {
  const ws = new WebSocket('ws://127.0.0.1:8787')
  let lastRev = -1
  let busy = false
  ws.on('open', () => ws.send(JSON.stringify({ type: 'hello', code, token: credentials.token })))
  ws.on('message', async (raw: any) => {
    const msg = JSON.parse(String(raw))
    if (msg.type === 'error') { console.log(`[${credentials.playerId}] ERR`, JSON.stringify(msg.error)); busy = false; return }
    if (msg.type !== 'snapshot') return
    if (isHost && msg.room.status === 'lobby' && msg.room.seats.length === 3) {
      ws.send(JSON.stringify({ type: 'start', requestId: 'start-1' }))
      return
    }
    const view: PlayerView | undefined = msg.room.game
    if (!view || view.phase === 'game-over') return
    if (currentActorId(view.publicState as any) !== credentials.playerId) return
    if (view.revision === lastRev) return
    void busy
    const control = ctl()
    if (isHost && !view.phase.startsWith('setup') && hostTurns >= HOST_TURNS) {
      if (!handedOver) { handedOver = true; console.log('HANDOVER rev', view.revision, 'phase', view.phase, JSON.stringify(view.privateState.resources)) }
      return
    }
    let action: any = chooseSimulationAction(view)
    if (!action) return
    if (!isHost && action.type === 'respond-trade' && control.decline) action = { type: 'respond-trade', accept: false }
    if (isHost && action.type === 'end-turn') hostTurns += 1
    lastRev = view.revision
    await new Promise((r) => setTimeout(r, 60))
    ws.send(JSON.stringify({ type: 'action', requestId: `r${Date.now()}${Math.random()}`, expectedRevision: view.revision, action }))
  })
  setInterval(() => ws.readyState === 1 && ws.send(JSON.stringify({ type: 'ping' })), 15000)
}

drive(marlow.credentials, false)
drive(ansel.credentials, false)
drive(host.credentials, true)
