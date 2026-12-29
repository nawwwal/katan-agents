import { currentActorId } from '../../src/game/engine'
import { chooseSimulationAction } from '../../src/game/simulationPolicy'
import { DEVELOPMENT_NAME, RESOURCES, type GameAction, type GameDisplayState, type PlayerView, type Resource } from '../../src/game/types'

type Seat = { game: GameDisplayState; humanId: string }
type Line = { revision: number; did: string; went: string }

export const log: Line[] = []
export const counts: Record<string, number> = {}
export const say: { stop?: boolean; status: string } = { status: 'idle' }

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))
export const seat = (): Seat | undefined => {
  const root = document.querySelector('.hud') ?? document.querySelector('.journey')
  const key = root && Object.keys(root).find((name) => name.startsWith('__reactFiber'))
  let fiber = key ? (root as unknown as Record<string, { memoizedProps?: Partial<Seat>; return?: unknown }>)[key] : undefined
  while (fiber && !(fiber.memoizedProps?.game && fiber.memoizedProps?.humanId)) fiber = fiber.return as typeof fiber
  const [now, other] = [fiber?.memoizedProps, (fiber as { alternate?: typeof fiber } | undefined)?.alternate?.memoizedProps]
  return ((other?.game?.revision ?? -1) > (now?.game?.revision ?? -1) ? other : now) as Seat | undefined
}
const until = async <T>(find: () => T | undefined | null | false, wait = 4000) => {
  for (const end = performance.now() + wait; performance.now() < end; await pause(40)) { const found = find(); if (found) return found }
  return undefined
}
const nameOf = (button: Element) => button.getAttribute('aria-label') ?? (button as HTMLElement).innerText.trim()
const shown = (button: HTMLButtonElement) => !button.disabled && button.getAttribute('aria-disabled') !== 'true' && button.getClientRects().length > 0
const press = async (name: RegExp, wait?: number) => {
  const button = await until(() => [...document.querySelectorAll('button')].find((one) => shown(one) && name.test(nameOf(one))), wait)
  if (!button) throw new Error(`no button ${name}`)
  button.click()
  await pause(60)
}
const target = async (id: string) => {
  const button = await until(() => document.querySelector<HTMLButtonElement>(`.board-targets [data-target="${id}"]`))
  if (!button) throw new Error(`no target ${id}`)
  button.click()
  await pause(60)
}
const add = async (cloth: string, goods: Partial<Record<Resource, number>>) => {
  for (const resource of RESOURCES) for (let i = 0; i < (goods[resource] ?? 0); i += 1) await press(new RegExp(`^${cloth}: add ${resource}`, 'i'))
}

const perform = async (action: GameAction, game: GameDisplayState) => {
  const player = (id: string) => game.players.find((one) => one.id === id)!.name
  switch (action.type) {
    case 'roll-dice': return press(/^Roll the dice$/i)
    case 'end-turn': return press(/^Ring to end$/i)
    case 'finish-road-building': return press(/^Done$/i)
    case 'place-settlement': case 'build-settlement':
      if (action.type === 'build-settlement') await press(/^House, costs/i)
      await target(action.vertexId)
      return press(/^Build it$/i)
    case 'build-city':
      await press(/^Town, costs/i)
      await target(action.vertexId)
      return press(/^Build it$/i)
    case 'place-road': case 'build-road':
      if (action.type === 'build-road' && game.phase === 'action') await press(/^Road, costs/i)
      await target(action.edgeId)
      return press(/^Build it$/i)
    case 'move-robber': return target(action.hexId)
    case 'steal-from': return press(new RegExp(`^Take one card from ${player(action.playerId)}`))
    case 'discard':
      await add('Goes back', action.resources)
      return press(/^Put \d+ back$/i)
    case 'buy-development': return press(/^Card, costs/i)
    case 'play-development': {
      await press(/^Play a card$/i)
      const card = await until(() => [...document.querySelectorAll('.cards li')].find((one) => one.querySelector('h3')?.textContent?.startsWith(DEVELOPMENT_NAME[action.card])))
      const button = card?.querySelector('button')
      if (!button) throw new Error(`no card ${action.card}`)
      return button.click()
    }
    case 'choose-year-of-plenty':
      for (const resource of action.resources) await add('From the bank', { [resource]: 1 })
      return press(/^Take them$/i)
    case 'choose-monopoly': return add('All of', { [action.resource]: 1 })
    case 'maritime-trade':
      await press(/^Trade$/i)
      await add('You give', { [action.give]: action.ratio })
      await add('You get', { [action.receive]: 1 })
      return press(/^Swap at the harbour$/i)
    case 'broadcast-trade': case 'offer-trade':
      await press(/^Trade$/i)
      await add('You give', action.trade.give)
      await add('You get', action.trade.receive)
      return press(action.type === 'offer-trade' ? new RegExp(`^Ask ${player(action.trade.toPlayerId)}`) : /^Ask everyone$/i)
    case 'accept-trade': return press(/^Accept$/i)
    case 'decline-trade': return press(/^No thanks$/i)
    case 'withdraw-trade': return press(/^Take it back$/i)
    case 'counter-trade': {
      await press(/^Change it$/i)
      for (let less = 0; less < 20; less += 1) {
        const button = [...document.querySelectorAll<HTMLButtonElement>('.good-less')].find(shown)
        if (!button) break
        button.click()
        await pause(40)
      }
      await add('You give', action.trade.give)
      await add('You get', action.trade.receive)
      return press(/^Send to/i)
    }
    default: throw new Error(`no control for ${action.type}`)
  }
}

const viewOf = ({ game, humanId }: Seat): PlayerView => {
  const own = game.players.find((player) => player.id === humanId)!
  const players = game.players.map((player) => ({ ...player, publicScore: player.settlements.length + player.cities.length * 2 + (game.longestRoad?.playerId === player.id ? 2 : 0) + (game.largestArmy?.playerId === player.id ? 2 : 0) }))
  return { v: 1, revision: game.revision, playerId: humanId, phase: game.phase, publicState: { ...game, players }, privateState: { resources: own.resources, development: own.development, boughtDevelopment: own.boughtDevelopment }, resourceCounts: {}, legalActions: game.legalActions } as unknown as PlayerView
}

let traded = -1
let answers = 0
const choose = (seated: Seat): GameAction | undefined => {
  const { game, humanId } = seated
  const own = game.players.find((player) => player.id === humanId)!
  const kinds = (type: GameAction['type']) => game.legalActions.filter((action) => action.type === type)
  if (game.phase === 'trade-response' && kinds('decline-trade').length) {
    answers += 1
    return (answers % 3 === 0 ? kinds('counter-trade')[0] : answers % 3 === 1 ? kinds('accept-trade')[0] : undefined) ?? kinds('decline-trade')[0]
  }
  if (kinds('withdraw-trade').length) return undefined
  const best = chooseSimulationAction(viewOf(seated))
  const cards = kinds('play-development')
  if (cards.length && (game.phase === 'action' || own.playedKnights < 3)) return cards[0]
  if (game.phase !== 'action' || !best || !['end-turn', 'maritime-trade', 'buy-development'].includes(best.type)) return best
  const turn = game.events.length
  const plenty = RESOURCES.toSorted((a, b) => own.resources[b] - own.resources[a])[0]
  const scarce = RESOURCES.toSorted((a, b) => own.resources[a] - own.resources[b])[0]
  if (own.resources[plenty] > 1 && !own.resources[scarce] && turn - traded > 14) {
    traded = turn
    const offers = game.legalActions.filter((action): action is Extract<GameAction, { type: 'offer-trade' }> => action.type === 'offer-trade' && Boolean(action.trade.give[plenty]) && Boolean(action.trade.receive[scarce]))
    if (offers.length && counts['offer-trade'] !== undefined && counts['offer-trade'] <= (counts['broadcast-trade'] ?? 0)) return offers[0]
    if (offers.length) return { type: 'broadcast-trade', trade: { fromPlayerId: humanId, give: { [plenty]: 1 }, receive: { [scarce]: 1 } } }
  }
  if (own.settlements.length) {
    const short = (['ore', 'grain'] as const).toSorted((a, b) => own.resources[a] - (a === 'ore' ? 3 : 2) - own.resources[b] + (b === 'ore' ? 3 : 2))[0]
    const swap = game.legalActions.find((action) => action.type === 'maritime-trade' && action.receive === short && !['ore', 'grain'].includes(action.give))
    return swap ?? kinds('end-turn')[0] ?? best
  }
  return best
}

export const play = async ({ turns = 2000, gap = 120, only }: { turns?: number; gap?: number; only?: (action: GameAction) => boolean } = {}) => {
  say.stop = false
  for (let step = 0; step < turns && !say.stop; step += 1) {
    const seated = await until(() => { const now = seat(); return now && now.game.legalActions.length && (now.game.phase === 'trade-response' ? now.game.legalActions.some((action) => action.type === 'decline-trade') : currentActorId(now.game) === now.humanId) ? now : undefined }, 60000)
    if (!seated) { say.status = 'waited a minute for my turn'; return }
    if (seated.game.phase === 'game-over') { say.status = 'game over'; return }
    const action = choose(seated)
    if (!action) { await pause(200); continue }
    if (only && !only(action)) { say.status = `held before ${action.type}`; return }
    say.status = action.type
    const { revision } = seated.game
    const line: Line = { revision, did: JSON.stringify(action).slice(0, 160), went: 'ok' }
    log.push(line)
    try {
      if (!/trade|withdraw/.test(action.type)) for (const button of document.querySelectorAll<HTMLButtonElement>('.scene-dialog button')) if (/^(Never mind|Done|Close)$/i.test(nameOf(button))) button.click()
      await perform(action, seated.game)
      counts[action.type] = (counts[action.type] ?? 0) + 1
      if (!await until(() => { const now = seat(); return !now || now.game.revision > revision }, 5000)) throw new Error('nothing happened')
    } catch (error) {
      line.went = String((error as Error).message)
      if (seat()?.game.revision === revision) { say.status = `stuck: ${line.went} on ${line.did}`; return }
    }
    if (action.type === 'maritime-trade') await press(/^(Done|Never mind)$/i, 1500).catch(() => undefined)
    if (/^(offer|broadcast)/.test(action.type)) {
      await until(() => seat()?.game.phase !== 'trade-response', 9000)
      await pause(1700)
      await press(/^Never mind$/i, 400).catch(() => undefined)
    }
    await pause(gap)
  }
  say.status = 'stopped'
}
