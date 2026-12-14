#!/usr/bin/env node
/**
 * Manual seat driver: plays an existing Katan agent seat via hosted MCP
 * until the room finishes. Uses the same heuristic policy as simulation.
 *
 * Usage:
 *   KATAN_PLAYER_KEY=... node work/qa/manual-play.mjs --code 24GUX6 --server http://127.0.0.1:8787
 *   node work/qa/manual-play.mjs --resume-file ~/.katan/agents/codex-r4nbsem.json
 */
import { readFile } from 'node:fs/promises'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

const PIPS = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 }

const parseArgs = () => {
  const args = process.argv.slice(2)
  const out = { server: 'http://127.0.0.1:8787', code: '', playerKey: process.env.KATAN_PLAYER_KEY || '' }
  while (args.length) {
    const flag = args.shift()
    if (flag === '--server') out.server = args.shift()
    else if (flag === '--code') out.code = String(args.shift() || '').toUpperCase()
    else if (flag === '--player-key') out.playerKey = args.shift()
    else if (flag === '--resume-file') out.resumeFile = args.shift()
    else throw new Error(`unknown flag ${flag}`)
  }
  return out
}

const settlementValue = (state, vertexId) => {
  const vertex = state.board.vertices[vertexId]
  if (!vertex) return -1
  const resources = new Set()
  let score = 0
  for (const hexId of vertex.hexes) {
    const hex = state.board.hexes.find((tile) => tile.id === hexId)
    if (!hex || hex.terrain === 'desert') continue
    score += PIPS[hex.number ?? 0] ?? 0
    resources.add(hex.terrain)
  }
  return score + resources.size * 1.6 + (vertex.harborId ? 2 : 0)
}

const chooseAction = (view) => {
  const playerId = view.you
  const actions = view.legalActions || []
  if (!actions.length) return undefined

  const state = {
    ...view.publicState,
    board: view.board || view.publicState?.board,
  }
  if (!state.board && actions.some((a) =>
    ['place-settlement', 'build-settlement', 'place-road', 'build-road', 'move-robber', 'build-city'].includes(a.type))) {
    // Caller should re-fetch with board.
    return { __needBoard: true }
  }

  const winning = actions.find((action) => {
    if (!['build-city', 'build-settlement'].includes(action.type)) return false
    const player = state.players.find((candidate) => candidate.id === playerId)
    if (!player) return false
    const hiddenVictoryPoints = (view.privateState?.development || []).filter((card) => card === 'victory-point').length
    return player.publicScore + hiddenVictoryPoints + 1 >= 10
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
        return hex.vertices.reduce((score, vertexId) => {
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
  if (year.length) return year.find((a) => a.resources.includes('ore') && a.resources.includes('grain')) ?? year[0]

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

  // Prefer free/setup roads that expand toward high-value open vertices when possible.
  const roads = actions.filter((a) => a.type === 'build-road' || a.type === 'place-road')
  if (roads.length && state.board?.edges) {
    const scored = roads.map((action) => {
      const edge = state.board.edges[action.edgeId]
      if (!edge) return { action, score: 0 }
      let score = 0
      for (const vertexId of edge.vertices) {
        if (state.buildings[vertexId]) continue
        score = Math.max(score, settlementValue(state, vertexId))
      }
      return { action, score }
    }).toSorted((a, b) => b.score - a.score)
    return scored[0].action
  }
  if (roads.length) return roads[0]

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

const toolJson = async (client, name, args) => {
  const result = await client.callTool({ name, arguments: args })
  const block = result.content?.find((entry) => entry.type === 'text')
  if (!block?.text) throw new Error(`${name} returned no text`)
  let body
  try { body = JSON.parse(block.text) } catch { body = { text: block.text } }
  if (result.isError) {
    const err = new Error(typeof body === 'object' ? (body.message || body.text || JSON.stringify(body)) : String(body))
    err.body = body
    err.isError = true
    throw err
  }
  return body
}

const summarize = (view, action) => {
  const me = view.publicState?.players?.find((p) => p.id === view.you)
  const scores = (view.publicState?.players || []).map((p) => `${p.name}:${p.publicScore}`).join(' ')
  const phase = view.phase || view.room?.status
  const act = action ? action.type + (action.vertexId ? ` ${action.vertexId}` : '') + (action.edgeId ? ` ${action.edgeId}` : '') + (action.hexId ? ` ${action.hexId}` : '') : 'wait'
  return `r${view.revision ?? 0} ${phase} ${act} | ${scores}${me ? ` hand=${Object.values(view.privateState?.resources || {}).reduce((a, b) => a + b, 0)}` : ''}`
}

const main = async () => {
  const opts = parseArgs()
  if (opts.resumeFile) {
    const state = JSON.parse(await readFile(opts.resumeFile, 'utf8'))
    opts.server = state.server || opts.server
    opts.code = state.roomCode || opts.code
    opts.playerKey = state.playerKey || opts.playerKey
    console.log(`Resuming seat ${state.name || state.playerId} in ${opts.code} as Grok (no Codex).`)
  }
  if (!opts.code || !opts.playerKey) throw new Error('need --code and --player-key (or --resume-file)')

  const base = opts.server.replace(/\/$/, '')
  const client = new Client({ name: 'katan-manual-play', version: '1.0.0' })
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/api/mcp`)))

  let afterRevision = 0
  let afterUpdatedAt = 0
  let moves = 0
  let stalls = 0

  try {
    while (true) {
      let view = await toolJson(client, 'get_view', {
        code: opts.code,
        playerKey: opts.playerKey,
        afterRevision,
        includeBoard: true,
      })

      if (view.room?.status === 'finished' || view.phase === 'game-over') {
        const winner = view.publicState?.players?.find((p) => p.id === view.publicState?.winnerId)
          || view.publicState?.players?.find((p) => p.publicScore >= 10)
        console.log(`GAME OVER. winner=${winner?.name || view.publicState?.winnerId || '?'} moves=${moves}`)
        for (const p of view.publicState?.players || []) {
          console.log(`  ${p.name}: public ${p.publicScore} resources ${p.resourceCount}`)
        }
        process.exitCode = 0
        break
      }

      afterRevision = view.revision ?? afterRevision
      afterUpdatedAt = view.cursor?.updatedAt ?? afterUpdatedAt

      for (const event of view.eventsSinceRevision || []) {
        console.log(`Table · ${event.message}`)
      }

      if (view.actionRequired && (view.legalActions || []).length) {
        let action = chooseAction(view)
        if (action?.__needBoard) {
          view = await toolJson(client, 'get_view', {
            code: opts.code,
            playerKey: opts.playerKey,
            afterRevision: Math.max(0, (view.revision || 1) - 1),
            includeBoard: true,
          })
          action = chooseAction(view)
        }
        if (!action || action.__needBoard) {
          console.error('No choosable action despite actionRequired')
          stalls += 1
          if (stalls > 5) throw new Error('stalled choosing actions')
          await new Promise((r) => setTimeout(r, 500))
          continue
        }

        console.log(`Play · ${summarize(view, action)}`)
        try {
          view = await toolJson(client, 'play_action', {
            code: opts.code,
            playerKey: opts.playerKey,
            expectedRevision: view.revision,
            action,
            includeBoard: true,
          })
          moves += 1
          stalls = 0
          afterRevision = view.revision ?? afterRevision
          afterUpdatedAt = view.cursor?.updatedAt ?? afterUpdatedAt
          for (const event of view.eventsSinceRevision || []) {
            console.log(`Table · ${event.message}`)
          }
          // Drain multi-step decisions immediately (settlement→road, robber→steal, etc.)
          continue
        } catch (error) {
          const msg = String(error.message || error)
          console.error(`play_action failed: ${msg}`)
          // Stale revision: re-read and retry
          stalls += 1
          if (stalls > 10) throw error
          await new Promise((r) => setTimeout(r, 200))
          continue
        }
      }

      // Not our decision — wait for the table
      const wait = await toolJson(client, 'wait_for_event', {
        code: opts.code,
        playerKey: opts.playerKey,
        afterUpdatedAt: afterUpdatedAt || 0,
        afterRevision: afterRevision || 0,
        timeoutSeconds: 20,
        includeBoard: false,
      })
      if (wait.timedOut) {
        process.stdout.write('.')
      } else {
        afterRevision = wait.revision ?? afterRevision
        afterUpdatedAt = wait.cursor?.updatedAt ?? afterUpdatedAt
      }
    }
  } finally {
    await client.close().catch(() => {})
  }
}

main().catch((error) => {
  console.error(error.message || error)
  process.exitCode = 1
})
