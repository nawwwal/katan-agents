#!/usr/bin/env node
/**
 * Resume a saved live seat and play until the room finishes.
 * Credentials stay on disk / in memory only; never printed.
 *
 * Usage: node tmp/grok-play-seat.mjs [runner-state-path]
 */
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import WebSocket from 'ws'

const PIPS = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 }

const settlementValue = (state, vertexId) => {
  const vertex = state.board.vertices[vertexId]
  if (!vertex) return -1
  const resources = new Set()
  let score = 0
  for (const hexId of vertex.hexes ?? []) {
    const hex = state.board.hexes.find((tile) => tile.id === hexId)
    if (!hex || hex.terrain === 'desert') continue
    score += PIPS[hex.number ?? 0] ?? 0
    resources.add(hex.terrain)
  }
  return score + resources.size * 1.6 + (vertex.harborId ? 2 : 0)
}

/** Port of src/game/simulationPolicy.ts chooseSimulationAction */
const chooseAction = (view) => {
  const playerId = view.playerId
  const state = view.publicState
  const actions = view.legalActions ?? []
  if (!actions.length) return undefined

  const winning = actions.find((action) => {
    if (!['build-city', 'build-settlement'].includes(action.type)) return false
    const player = state.players.find((candidate) => candidate.id === playerId)
    if (!player) return false
    const hidden = (view.privateState?.development ?? []).filter((card) => card === 'victory-point').length
    return (player.publicScore ?? 0) + hidden + 1 >= 10
  })
  if (winning) return winning

  const setupSettlements = actions.filter((a) => a.type === 'place-settlement')
  if (setupSettlements.length) {
    return setupSettlements.toSorted((a, b) => settlementValue(state, b.vertexId) - settlementValue(state, a.vertexId))[0]
  }

  const discard = actions.find((a) => a.type === 'discard')
  if (discard) return discard

  const tradeResponse = actions.find((a) => a.type === 'respond-trade' && a.accept)
    ?? actions.find((a) => a.type === 'respond-trade')
  if (tradeResponse) return tradeResponse

  const roll = actions.find((a) => a.type === 'roll-dice')
  if (roll) return roll

  const robberMoves = actions.filter((a) => a.type === 'move-robber')
  if (robberMoves.length) {
    return robberMoves.toSorted((a, b) => {
      const pressure = (hexId) => {
        const hex = state.board.hexes.find((tile) => tile.id === hexId)
        if (!hex) return -100
        return (hex.vertices ?? []).reduce((score, vertexId) => {
          const owner = state.buildings[vertexId]?.playerId
          if (!owner) return score
          return score + (owner === playerId ? -6 : 4)
        }, PIPS[hex.number ?? 0] ?? 0)
      }
      return pressure(b.hexId) - pressure(a.hexId)
    })[0]
  }

  const victims = actions.filter((a) => a.type === 'steal-from')
  if (victims.length) {
    return victims.toSorted((a, b) =>
      (state.players.find((p) => p.id === b.playerId)?.resourceCount ?? 0)
      - (state.players.find((p) => p.id === a.playerId)?.resourceCount ?? 0),
    )[0]
  }

  const year = actions.filter((a) => a.type === 'choose-year-of-plenty')
  if (year.length) return year.find((a) => a.resources?.includes('ore') && a.resources?.includes('grain')) ?? year[0]

  const monopoly = actions.filter((a) => a.type === 'choose-monopoly')
  if (monopoly.length) {
    return monopoly.toSorted((a, b) =>
      (view.privateState?.resources?.[a.resource] ?? 0) - (view.privateState?.resources?.[b.resource] ?? 0),
    )[0]
  }

  const city = actions.find((a) => a.type === 'build-city')
  if (city) return city

  const settlement = actions
    .filter((a) => a.type === 'build-settlement')
    .toSorted((a, b) => settlementValue(state, b.vertexId) - settlementValue(state, a.vertexId))[0]
  if (settlement) return settlement

  const road = actions.find((a) => a.type === 'build-road' || a.type === 'place-road')
  if (road) return road

  const finishRoads = actions.find((a) => a.type === 'finish-road-building')
  if (finishRoads) return finishRoads

  const development = actions.find((a) => a.type === 'buy-development')
  if (development) return development

  const card = actions.find((a) => a.type === 'play-development')
  if (card) return card

  const trade = actions.find((a) => a.type === 'maritime-trade')
  if (trade) return trade

  return actions.find((a) => a.type === 'end-turn') ?? actions[0]
}

const summarizeAction = (action) => {
  if (!action) return 'none'
  const { type, ...rest } = action
  const bits = Object.entries(rest).map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`)
  return bits.length ? `${type}(${bits.join(' ')})` : type
}

const log = (line) => process.stdout.write(`${line}\n`)

const statePath = process.argv[2] ?? join(homedir(), '.katan/agents/codex--zekn9e.json')
const state = JSON.parse(await readFile(statePath, 'utf8'))
const serverUrl = (state.server ?? 'http://127.0.0.1:8787').replace(/\/$/, '')
const code = state.roomCode
const token = state.playerKey
const name = state.name ?? 'Grok'

if (!code || !token) {
  console.error('State file missing roomCode or playerKey')
  process.exit(1)
}

log(`Grok taking over seat ${name} (${state.playerId ?? '?'}) in ${code}`)
log(`Server ${serverUrl}`)

let room
let socket
let reconnectDelay = 250
let stopped = false
const pending = new Map()

const actorId = (r) => {
  const s = r?.game?.publicState
  if (!s) return undefined
  return s.actingPlayerId
    ?? (s.phase === 'discard' ? s.discardQueue?.[0] : s.players?.[s.activePlayerIndex]?.id)
}

const isMyTurn = (r) => {
  if (!r?.game) return false
  const me = r.viewerPlayerId ?? r.game.playerId
  return actorId(r) === me && (r.game.legalActions?.length ?? 0) > 0
}

const scoresLine = (r) => {
  const players = r?.game?.publicState?.players ?? []
  return players.map((p) => `${p.name}:${p.publicScore ?? 0}vp/${p.resourceCount ?? 0}r`).join(' · ')
}

const playOnce = async () => {
  if (!room?.game || !isMyTurn(room)) return false
  const expectedRevision = room.game.revision
  const action = chooseAction(room.game)
  if (!action) {
    log(`My turn at rev ${expectedRevision} but no choosable action`)
    return false
  }
  log(`Play rev ${expectedRevision} · ${summarizeAction(action)}`)
  await sendAction(expectedRevision, action)
  return true
}

const sendAction = (expectedRevision, action) => new Promise((resolve, reject) => {
  if (!socket || socket.readyState !== WebSocket.OPEN) {
    reject(new Error('Socket not open'))
    return
  }
  const requestId = randomUUID()
  const timeout = setTimeout(() => {
    pending.delete(requestId)
    reject(new Error('Action timeout'))
  }, 12_000)
  pending.set(requestId, { resolve, reject, timeout, expectedRevision })
  socket.send(JSON.stringify({ type: 'action', requestId, expectedRevision, action }))
})

const handleMessage = (raw) => {
  let message
  try {
    message = JSON.parse(raw)
  } catch {
    return
  }
  if (message.type === 'snapshot') {
    room = message.room
    for (const [id, p] of pending) {
      if ((room.game?.revision ?? -1) > p.expectedRevision) {
        clearTimeout(p.timeout)
        pending.delete(id)
        p.resolve(room)
      }
    }
    void onRoom()
  } else if (message.type === 'ack') {
    // wait for snapshot to advance revision
  } else if (message.type === 'error') {
    if (message.requestId && pending.has(message.requestId)) {
      const p = pending.get(message.requestId)
      clearTimeout(p.timeout)
      pending.delete(message.requestId)
      p.reject(new Error(message.error?.message ?? 'action error'))
    } else if (message.error?.message) {
      log(`Server: ${message.error.message}`)
    }
  }
}

let lastLoggedUpdatedAt = 0
let acting = false

const onRoom = async () => {
  if (!room) return
  if (room.updatedAt !== lastLoggedUpdatedAt) {
    lastLoggedUpdatedAt = room.updatedAt
    const phase = room.game?.phase ?? room.game?.publicState?.phase ?? room.status
    const rev = room.game?.revision ?? 0
    const events = room.game?.publicState?.events ?? []
    const recent = events.slice(-3).map((e) => e.message).filter(Boolean)
    if (recent.length) log(`Table · ${recent[recent.length - 1]}`)
    log(`State · ${room.status} · ${phase} · rev ${rev} · actor ${actorId(room) ?? '-'} · ${scoresLine(room)}`)
  }

  if (room.status === 'finished' || room.game?.phase === 'game-over' || room.game?.publicState?.phase === 'game-over') {
    const winner = room.game?.publicState?.winnerId
    const winnerName = room.game?.publicState?.players?.find((p) => p.id === winner)?.name
    log(`Game over. Winner: ${winnerName ?? winner ?? 'unknown'}`)
    log(`Final · ${scoresLine(room)}`)
    stopped = true
    socket?.close()
    process.exit(0)
  }

  if (acting) return
  if (!isMyTurn(room)) return
  acting = true
  try {
    // Drain sequential forced actions (settlement then road, etc.)
    for (let i = 0; i < 12; i += 1) {
      if (!isMyTurn(room)) break
      const before = room.game.revision
      try {
        await playOnce()
      } catch (error) {
        log(`Action failed: ${error.message}`)
        // refresh via reconnect if needed
        break
      }
      // wait briefly for snapshot
      const start = Date.now()
      while (room.game?.revision === before && Date.now() - start < 8_000) {
        await new Promise((r) => setTimeout(r, 50))
      }
      if (room.game?.revision === before) {
        log('No revision advance after action; will wait for next snapshot')
        break
      }
    }
  } finally {
    acting = false
  }
}

const connect = () => new Promise((resolve, reject) => {
  const wsUrl = `${serverUrl.replace(/^http/, 'ws')}/api/ws`
  const s = new WebSocket(wsUrl)
  socket = s
  const timeout = setTimeout(() => {
    s.close()
    reject(new Error('auth timeout'))
  }, 10_000)
  s.once('open', () => {
    s.send(JSON.stringify({ type: 'hello', code, token }))
  })
  s.on('message', (data) => {
    handleMessage(data.toString())
    if (room && timeout) {
      clearTimeout(timeout)
      resolve()
    }
  })
  s.once('error', (err) => {
    clearTimeout(timeout)
    reject(err)
  })
  s.once('close', () => {
    clearTimeout(timeout)
    if (stopped) return
    log(`Socket closed; reconnecting in ${reconnectDelay}ms`)
    setTimeout(() => {
      connect().then(() => {
        reconnectDelay = 250
      }).catch(() => {
        reconnectDelay = Math.min(reconnectDelay * 2, 5_000)
        setTimeout(() => connect().catch(() => {}), reconnectDelay)
      })
    }, reconnectDelay)
  })
})

// keepalive ping
setInterval(() => {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'ping' }))
}, 20_000)

await connect()
log('Live room connected. Playing until the game ends.')
await onRoom()

// Stay alive; snapshots drive play
await new Promise(() => {})
