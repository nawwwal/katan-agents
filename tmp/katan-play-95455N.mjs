#!/usr/bin/env node
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

const CODE = '95455N'
const creds = JSON.parse(await readFile(join(homedir(), '.katan/agents/grok-95455N.json'), 'utf8'))
const playerKey = creds.playerKey
if (!playerKey) throw new Error('missing playerKey')

const PIPS = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 }

const boardOf = (view) => view.board ?? view.publicState?.board

const settlementValue = (view, vertexId) => {
  const board = boardOf(view)
  const vertex = board?.vertices?.[vertexId]
  if (!vertex) return -1
  const resources = new Set()
  let score = 0
  for (const hexId of vertex.hexes ?? []) {
    const hex = board.hexes?.find((tile) => tile.id === hexId)
    if (!hex || hex.terrain === 'desert') continue
    score += PIPS[hex.number ?? 0] ?? 0
    resources.add(hex.terrain)
  }
  return score + resources.size * 1.6 + (vertex.harborId ? 2 : 0)
}

const chooseAction = (view) => {
  const playerId = view.playerId
  const state = view.publicState
  const board = boardOf(view)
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
    return setupSettlements.toSorted((a, b) => settlementValue(view, b.vertexId) - settlementValue(view, a.vertexId))[0]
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
        const hex = board?.hexes?.find((tile) => tile.id === hexId)
        if (!hex) return -100
        return (hex.vertices ?? []).reduce((score, vertexId) => {
          const owner = state.buildings?.[vertexId]?.playerId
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
    .toSorted((a, b) => settlementValue(view, b.vertexId) - settlementValue(view, a.vertexId))[0]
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

const scoresLine = (view) => {
  if (view.publicState?.players) {
    return view.publicState.players.map((p) => `${p.name}:${p.publicScore ?? 0}vp/${p.resourceCount ?? 0}r`).join(' · ')
  }
  return (view.room?.seats ?? []).map((s) => s.name).join(' · ')
}

const log = (line) => process.stdout.write(`${new Date().toISOString().slice(11, 19)} ${line}\n`)

const callTool = async (client, name, args) => {
  const result = await client.callTool({ name, arguments: args })
  const text = result.content?.find((c) => c.type === 'text')?.text
  if (!text) throw new Error(`${name}: empty result`)
  let body
  try { body = JSON.parse(text) } catch { body = { text } }
  if (result.isError) {
    const msg = typeof body === 'object' ? (body.message || body.error || text) : text
    const err = new Error(`${name}: ${msg}`)
    err.body = body
    throw err
  }
  return body
}

const connect = async () => {
  const client = new Client({ name: 'grok-katan-player', version: '1.0.0' })
  await client.connect(new StreamableHTTPClientTransport(new URL('https://katan-agents.vercel.app/api/mcp')))
  return client
}

let client = await connect()
let afterRevision = 0
let afterUpdatedAt = 0
let moves = 0
let lastPhase = ''
const started = Date.now()
const MAX_MS = 50 * 60 * 1000

// wrap chooseAction so policy bugs never stall the seat
const safeChoose = (view) => {
  try {
    return chooseAction(view)
  } catch (err) {
    log(`policy error: ${err.message}; fallback legal[0]`)
    return (view.legalActions ?? [])[0]
  }
}

while (Date.now() - started < MAX_MS) {
  let view
  try {
    view = await callTool(client, 'get_view', {
      code: CODE,
      playerKey,
      afterRevision,
      includeBoard: true,
    })
  } catch (err) {
    log(`get_view error: ${err.message}; reconnecting`)
    try { await client.close() } catch {}
    await new Promise((r) => setTimeout(r, 1200))
    client = await connect()
    continue
  }

  const status = view.room?.status ?? view.status ?? '?'
  const revision = view.revision ?? 0
  const phase = view.publicState?.phase
  const legal = view.legalActions ?? []
  afterRevision = revision
  afterUpdatedAt = view.cursor?.updatedAt ?? afterUpdatedAt

  if (phase !== lastPhase) {
    log(`status=${status} phase=${phase ?? '-'} rev=${revision} scores=[${scoresLine(view)}] legal=${legal.length} actionRequired=${view.actionRequired}`)
    lastPhase = phase
  }

  const finished = status === 'finished' || status === 'ended' || view.publicState?.winnerId
    || phase === 'finished' || phase === 'game-over'
  if (finished) {
    const winner = view.publicState?.players?.find((p) => p.id === view.publicState?.winnerId)
    log(`GAME OVER rev=${revision} scores=[${scoresLine(view)}] winner=${winner?.name ?? view.publicState?.winnerId ?? '?'}`)
    break
  }

  if (legal.length > 0) {
    while (true) {
      const action = safeChoose(view)
      if (!action) break
      const expectedRevision = view.revision
      log(`play rev=${expectedRevision} · ${summarizeAction(action)}`)
      try {
        view = await callTool(client, 'play_action', {
          code: CODE,
          playerKey,
          expectedRevision,
          action,
          includeBoard: true,
        })
        moves += 1
        afterRevision = view.revision ?? expectedRevision
        afterUpdatedAt = view.cursor?.updatedAt ?? afterUpdatedAt
        log(`  ok rev=${view.revision} phase=${view.publicState?.phase} scores=[${scoresLine(view)}] legal=${(view.legalActions ?? []).length}`)
      } catch (err) {
        log(`  play_action failed: ${err.message}`)
        try {
          view = await callTool(client, 'get_view', { code: CODE, playerKey, afterRevision: 0, includeBoard: true })
          afterRevision = view.revision ?? afterRevision
          afterUpdatedAt = view.cursor?.updatedAt ?? afterUpdatedAt
          log(`  refreshed rev=${view.revision} phase=${view.publicState?.phase} legal=${(view.legalActions ?? []).length}`)
        } catch (e2) {
          log(`  refresh failed: ${e2.message}`)
        }
        break
      }

      if (view.room?.status === 'finished' || view.publicState?.winnerId) {
        const winner = view.publicState?.players?.find((p) => p.id === view.publicState?.winnerId)
        log(`GAME OVER after move rev=${view.revision} scores=[${scoresLine(view)}] winner=${winner?.name ?? '?'}`)
        try { await client.close() } catch {}
        process.exit(0)
      }
      if (!(view.legalActions ?? []).length) break
    }
    continue
  }

  try {
    const waited = await callTool(client, 'wait_for_event', {
      code: CODE,
      playerKey,
      afterUpdatedAt: afterUpdatedAt || (view.cursor?.updatedAt ?? 0),
      afterRevision,
      timeoutSeconds: 20,
      includeBoard: false,
    })
    afterRevision = waited.revision ?? afterRevision
    afterUpdatedAt = waited.cursor?.updatedAt ?? afterUpdatedAt
    if (!waited.timedOut) {
      const ev = (waited.eventsSinceRevision ?? []).slice(-4).map((e) => e.type || e.kind || '?')
      log(`event rev=${waited.revision} recent=${ev.join('|') || '-'} legal=${(waited.legalActions ?? []).length} phase=${waited.publicState?.phase}`)
    }
  } catch (err) {
    log(`wait_for_event error: ${err.message}; backoff`)
    try { await client.close() } catch {}
    await new Promise((r) => setTimeout(r, 1500))
    client = await connect()
  }
}

log(`Exiting moves=${moves} elapsed_s=${Math.round((Date.now() - started) / 1000)}`)
try { await client.close() } catch {}
