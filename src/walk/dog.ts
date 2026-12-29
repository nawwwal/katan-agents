import type { Friend } from './boy'
import type { Lean, Pose } from './cast'
import { grid, type View } from './view'

const DRAWINGS = 12
const GALLOP = { from: 0, step: 4.4 / DRAWINGS }
const WALK = { from: 6, count: 8, step: 1.2 / DRAWINGS }
const SKID = 14
const WAG = 16
const HOP = 22
const DIP = 33
const SNIFF = 35
const BESIDE = 0.85
const TWO = Math.PI * 2
const wrap = (angle: number) => angle - Math.round(angle / TWO) * TWO
const hold = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))

type Mood = 'gallop' | 'spin' | 'skid' | 'walk' | 'greet' | 'rest'
type Spot = { x: number; z: number }

export const createDog = (under: (x: number, z: number) => number) => {
  let [last, here, next]: Spot[] = [{ x: 0, z: 0 }, { x: 0, z: 0 }, { x: 0, z: 0 }]
  let [yaw, coming, part, haste, beat, pose] = [0, 0, 0, 1, 0, WAG]
  let mood: Mood = 'rest'
  let there = false
  let puffs: Array<{ x: number; y: number; z: number; age: number }> = []

  const place = (friend: Friend, ahead: number) => ({
    x: friend.x + Math.cos(friend.yaw) * ahead - Math.sin(friend.yaw) * BESIDE,
    z: friend.z - Math.sin(friend.yaw) * ahead - Math.cos(friend.yaw) * BESIDE,
  })
  const facing = (from: Spot, to: Spot) => Math.atan2(from.z - to.z, to.x - from.x)

  const meet = (view: View, friend?: Friend) => {
    if (!friend) return
    last = here = next = place(friend, 0.25)
    yaw = coming = facing(here, view)
    ;[part, haste, beat, pose, mood, puffs] = [0, 1, 0, friend.running ? GALLOP.from : WAG, friend.running ? 'gallop' : 'greet', []]
  }

  const tick = (view: View, friend: Friend) => {
    last = here
    here = next
    yaw = coming
    beat += 1
    const change = (to: Mood) => { mood = to; beat = 0; there = false }
    const spot = place(friend, friend.running ? 0.6 : 0.25)
    const [dx, dz] = [spot.x - here.x, spot.z - here.z]
    const gap = Math.hypot(dx, dz)
    const near = Math.hypot(view.x - here.x, view.z - here.z) < 24 && view.y - under(view.x, view.z) < 5

    if (friend.running && mood !== 'gallop') {
      if (mood !== 'spin') change('spin')
    }
    if (mood === 'spin' && !friend.running) change('walk')
    if (mood === 'spin' && Math.abs(wrap(friend.yaw - yaw)) < 0.7) change('gallop')
    if (!friend.running && mood === 'gallop' && gap < 1.6) change('skid')
    if (mood === 'skid' && beat > 3) change('walk')
    if (mood === 'walk' && there && Math.abs(wrap(facing(here, view) - yaw)) < 0.5) change('greet')
    if (mood === 'greet' && !near) beat = 0
    if (mood === 'greet' && beat > 40) change('rest')

    let reach = 0
    haste = 1
    if (mood === 'gallop') {
      const [fx, fz] = [Math.cos(friend.yaw), -Math.sin(friend.yaw)]
      const lag = friend.running ? dx * fx + dz * fz : gap
      haste = (friend.running ? friend.haste : 1) * hold(1 + lag * 0.35, 0.72, 1.55)
      const lead = friend.running ? 1.7 : 0
      coming = yaw + hold(wrap(facing(here, { x: spot.x + fx * lead, z: spot.z + fz * lead }) - yaw), -0.34, 0.34)
      reach = GALLOP.step
      pose = GALLOP.from + beat % 6
    } else if (mood === 'spin') {
      const round = wrap(friend.yaw - yaw)
      const inside = wrap(facing(here, friend) - yaw)
      coming = yaw + (Math.abs(round) > 2 ? Math.sign(inside) * 0.75 : hold(round, -0.75, 0.75))
      haste = 1.25
      reach = 0.06
      pose = WALK.from + beat % WALK.count
    } else if (mood === 'skid') {
      reach = [0.22, 0.13, 0.05, 0][beat] ?? 0
      pose = SKID + Math.min(1, beat >> 1)
    } else if (mood === 'walk') {
      there ||= gap < 0.24
      coming = yaw + hold(wrap(facing(here, there ? view : spot) - yaw), -0.42, 0.42)
      reach = there ? 0 : Math.min(WALK.step, gap) * (Math.abs(wrap(facing(here, spot) - yaw)) > 1.2 ? 0.5 : 1)
      haste = gap > 0.9 && !there ? 1.4 : 1
      pose = WALK.from + beat % WALK.count
    } else if (mood === 'greet') {
      const leap = [8, 24].map((from) => beat - from).find((into) => into >= 0 && into < 11)
      pose = leap === undefined ? WAG + beat % 6 : HOP + leap
    } else {
      const turn = beat % 72 - 26
      pose = turn < 0 || turn > 27 ? WAG + (beat >> 1) % 6 : turn < 2 ? DIP + turn : turn > 25 ? DIP + 27 - turn : SNIFF + ((turn - 2) >> 1) % 6
    }
    next = { x: here.x + Math.cos(coming) * reach, z: here.z - Math.sin(coming) * reach }
    if (mood === 'skid' && beat < 3) puffs = [...puffs.slice(-5), ...[-1, 1].map((side) => ({ x: here.x + Math.cos(yaw) * 0.2 - Math.sin(yaw) * 0.08 * side, y: under(here.x, here.z), z: here.z - Math.sin(yaw) * 0.2 - Math.cos(yaw) * 0.08 * side, age: 0 }))]
    puffs = puffs.flatMap((puff) => puff.age < 6 ? [{ ...puff, age: puff.age + 1 }] : [])
  }

  const step = (dt: number, view: View, friend?: Friend): Pose[] => {
    if (!friend) return []
    if (Math.hypot(friend.x - here.x, friend.z - here.z) > 16) meet(view, friend)
    part += dt * DRAWINGS * haste
    for (let i = 0; part >= 1 && i < 3; i += 1) { part -= 1; tick(view, friend) }
    part = Math.min(part, 1)
    const now = { x: (last.x + here.x) / 2 * (1 - part) + (here.x + next.x) / 2 * part, z: (last.z + here.z) / 2 * (1 - part) + (here.z + next.z) / 2 * part }
    const [low, high] = [under(here.x, here.z), under(now.x, now.z)]
    const [fx, fz] = [Math.cos(yaw), -Math.sin(yaw)]
    const at = grid(here.x, low, here.z, { yaw })
    const slope = hold((under(here.x + fx * 0.3, here.z + fz * 0.3) - under(here.x - fx * 0.3, here.z - fz * 0.3)) / 0.6, -0.4, 0.4)
    at[1] = slope
    const lean: Lean = [now.x - here.x, high - low, now.z - here.z, low]
    return [
      { part: `dog${pose}`, at, shade: true, lean, rise: 0.24 },
      ...puffs.map(({ x, y, z, age }): Pose => ({ part: 'puff', at: grid(x, y + 0.03 + age * 0.02, z, { size: [0.05, 0.1, 0.12, 0.11, 0.08, 0.04][age - 1] ?? 0.04, yaw: x * 9 }) })),
    ]
  }
  return { meet, step }
}
