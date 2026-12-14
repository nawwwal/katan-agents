import assert from 'node:assert/strict'
import { applyAction, createGame, currentActorId, getPlayerView, scorePlayer } from '../../src/game/engine'
import { RESOURCES, type GameAction, type GameState } from '../../src/game/types'

const randomFor = (seed: number) => {
  let value = seed >>> 0
  return () => {
    value = Math.imul(value ^ value >>> 15, 1 | value)
    value ^= value + Math.imul(value ^ value >>> 7, 61 | value)
    return ((value ^ value >>> 14) >>> 0) / 4_294_967_296
  }
}

const oneOf = <T>(items: T[], random: () => number) => items[Math.floor(random() * items.length)]

const chooseAction = (state: GameState, random: () => number): GameAction => {
  const view = getPlayerView(state, currentActorId(state))
  const actions = view.legalActions
  assert.ok(actions.length, `revision ${state.revision} has no legal actions in ${state.phase}`)

  if (state.phase === 'action') {
    const builds = actions.filter((action) => ['build-city', 'build-settlement', 'build-road'].includes(action.type))
    const cards = actions.filter((action) => action.type === 'play-development')
    const purchases = actions.filter((action) => action.type === 'buy-development')
    const maritime = actions.filter((action) => action.type === 'maritime-trade')
    if (builds.length && random() < 0.78) return oneOf(builds, random)
    if (cards.length && random() < 0.42) return oneOf(cards, random)
    if (purchases.length && random() < 0.55) return oneOf(purchases, random)
    if (maritime.length && random() < 0.18) return oneOf(maritime, random)
    return actions.find((action) => action.type === 'end-turn') ?? oneOf(actions, random)
  }

  if (state.phase === 'trade-response') {
    const response = actions.find((action) => action.type === 'respond-trade' && action.accept === (random() < 0.5))
    if (response) return response
  }

  return oneOf(actions, random)
}

const validate = (state: GameState) => {
  for (const resource of RESOURCES) {
    const total = state.bank[resource] + state.players.reduce((sum, player) => sum + player.resources[resource], 0)
    assert.equal(total, 19, `${resource} conservation failed at revision ${state.revision}`)
    assert.ok(state.players.every((player) => player.resources[resource] >= 0))
  }

  for (const player of state.players) {
    assert.ok(player.roads.length <= 15)
    assert.ok(player.settlements.length <= 5)
    assert.ok(player.cities.length <= 4)
    assert.equal(new Set(player.roads).size, player.roads.length)
    assert.equal(new Set([...player.settlements, ...player.cities]).size, player.settlements.length + player.cities.length)
    assert.ok(player.roads.every((edgeId) => state.roadOwners[edgeId] === player.id))
    assert.ok(player.settlements.every((vertexId) => state.buildings[vertexId]?.playerId === player.id && state.buildings[vertexId]?.type === 'settlement'))
    assert.ok(player.cities.every((vertexId) => state.buildings[vertexId]?.playerId === player.id && state.buildings[vertexId]?.type === 'city'))
  }
}

let matches = 0
let actions = 0
const phases = new Set<string>()
const actionTypes = new Set<string>()

for (const playerCount of [3, 4] as const) {
  for (let seed = 1_000; seed < 1_100; seed += 1) {
    const random = randomFor(seed * 97 + playerCount)
    let state = createGame({
      seed,
      privateRandomSeed: seed * 7_919,
      controllers: Array(playerCount).fill('bot'),
    })
    for (let step = 0; step < 8_000 && state.phase !== 'game-over'; step += 1) {
      phases.add(state.phase)
      const action = chooseAction(state, random)
      actionTypes.add(action.type)
      const result = applyAction(state, action)
      assert.equal(result.ok, true, `seed ${seed} rejected ${action.type} in ${state.phase}`)
      if (!result.ok) break
      state = result.state
      actions += 1
      validate(state)
    }
    assert.equal(state.phase, 'game-over', `seed ${seed} did not finish`)
    assert.ok(state.winnerId)
    assert.ok(scorePlayer(state, state.winnerId!) >= 10)
    matches += 1
  }
}

console.log(JSON.stringify({ matches, actions, phases: [...phases].sort(), actionTypes: [...actionTypes].sort() }))
