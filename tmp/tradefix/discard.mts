import { applyAction, createGame, getPlayerView, currentActorId } from '/Users/aditya.nawal/projects/katan-agents/src/game/engine.js'
import type { GameState, Resources } from '/Users/aditya.nawal/projects/katan-agents/src/game/types.js'

const hand = (n: number): Resources => {
  const r: Resources = { brick: 0, lumber: 0, ore: 0, grain: 0, wool: 0 }
  const keys = ['brick','lumber','ore','grain','wool'] as const
  for (let i = 0; i < n; i += 1) r[keys[i % 5]] += 1
  return r
}
const rollSeven = (counts: number[]) => {
  const g: GameState = createGame({ seed: 7, controllers: ['human', 'agent', 'agent'] })
  g.phase = 'pre-roll'
  g.activePlayerIndex = 0
  g.actingPlayerId = 'p0'
  counts.forEach((c, i) => { g.players[i].resources = hand(c) })
  // force a 7: dice random source returns values that sum to 7 (3 + 4)
  let call = 0
  const rnd = () => { call += 1; return call === 1 ? 2 / 6 + 0.01 : 3 / 6 + 0.01 }
  const out = applyAction(g, { type: 'roll-dice' }, rnd)
  if (!out.ok) throw new Error(out.message)
  return out.state
}

// 1. every player over the limit, roller included
let s = rollSeven([9, 8, 7])
console.log('roll:', s.lastRoll, 'phase:', s.phase)
console.log('discardRemaining:', JSON.stringify(s.discardRemaining), 'queue:', s.discardQueue)

// 2. thresholds and rounding
for (const n of [7, 8, 9, 10, 11, 12, 13]) {
  const t = rollSeven([n, 0, 0])
  console.log(`hand ${n} -> discard ${t.discardRemaining['p0'] ?? 0}`)
}

// 3. only the robber victim? no: check a case where p1 is nowhere near the robber
s = rollSeven([9, 12, 3])
console.log('two over limit:', JSON.stringify(s.discardRemaining))

// 4. discards resolve before the robber moves
let cur = s
console.log('phase while discards pending:', cur.phase, 'actor:', currentActorId(cur))
const badRobber = applyAction(cur, { type: 'move-robber', hexId: cur.board.hexes.find((h) => h.id !== cur.board.robberHexId)!.id })
console.log('move-robber during discard rejected:', badRobber.ok === false, badRobber.ok === false ? badRobber.message : '')
while (cur.phase === 'discard') {
  const actor = currentActorId(cur)
  const view = getPlayerView(cur, actor)
  const action = view.legalActions.find((a) => a.type === 'discard')!
  const out = applyAction(cur, action)
  if (!out.ok) throw new Error(out.message)
  cur = out.state
  console.log('  discarded for', actor, '->', cur.phase, currentActorId(cur))
}
console.log('phase after discards:', cur.phase, 'robber actor:', currentActorId(cur), '(should be the roller p0)')

// 5. knight-triggered robber must NOT trigger discards
const k = createGame({ seed: 11, controllers: ['human', 'agent', 'agent'] })
k.phase = 'action'
k.activePlayerIndex = 0
k.actingPlayerId = 'p0'
k.lastRoll = [3, 5]
k.players[0].development = ['knight']
k.players[0].resources = hand(12)
k.players[1].resources = hand(12)
const knight = applyAction(k, { type: 'play-development', card: 'knight' })
if (!knight.ok) throw new Error(knight.message)
console.log('knight robber phase:', knight.state.phase, 'discardRemaining:', JSON.stringify(knight.state.discardRemaining))

// 6. steal takes exactly one card from one adjacent player
const st = createGame({ seed: 13, controllers: ['human', 'agent', 'agent'] })
st.phase = 'choose-victim'
st.activePlayerIndex = 0
st.actingPlayerId = 'p0'
st.lastRoll = [3, 5]
st.robberVictims = ['p1']
st.players[1].resources = hand(6)
const before = Object.values(st.players[1].resources).reduce((a, b) => a + b, 0)
const stole = applyAction(st, { type: 'steal-from', playerId: 'p1' }, () => 0.4)
if (!stole.ok) throw new Error(stole.message)
const after = Object.values(stole.state.players[1].resources).reduce((a, b) => a + b, 0)
const gained = Object.values(stole.state.players[0].resources).reduce((a, b) => a + b, 0)
console.log('steal: victim', before, '->', after, ' thief gained', gained)
console.log('discard narration:', JSON.stringify(cur.events.filter((e) => e.type === 'discard').map((e) => e.message)))
