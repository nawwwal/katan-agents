import type { Pose } from './cast'
import { createTrail, hold, TWO, wrap, type Lane, type Spot } from './trail'
import { grid, on, type View } from './view'

const DRAWINGS = 12
const PACE = 3.4
const SIZE = 0.86
const TYRE = 0.395 * SIZE
const HUBS = [-0.545 * SIZE, 0.565 * SIZE]
const CRANK = { x: -0.062 * SIZE, y: 0.392 * SIZE, long: 0.17 }
const TURN = 12
const WAVE = 12
const LIFT = 34
const DROP = 35
const STAND = 24
const REST = 30
const LEVEL = -0.35
const TILT = -0.12
const SIDES = [0.95, 0.3, 1.5, -0.5, -1.2]

export const createRider = (under: (x: number, z: number) => number, shut: (x: number, z: number) => boolean, lanes: () => Lane[]) => {
  const trail = createTrail(shut, lanes)
  let out = false
  let [gone, speed, aside, clock, since, rolled, yaw, roll, turn, rest] = [0, 0, 0.95, 0, 0, 0, 0, 0, 0, 0]
  let [drawn, waving] = [-1, false]

  const track = (far: number, side = aside) => {
    const [a, b, c] = [-0.9, 0, 0.9].map((by) => trail.along(far + by, side))
    return { x: (a.x + b.x + c.x) / 3, z: (a.z + b.z + c.z) / 3, yaw: Math.atan2(a.z - c.z, c.x - a.x) }
  }

  const meet = (view: View, ahead = 40) => {
    const from = trail.toward(view, ahead)
    out = from !== undefined
    gone = Math.max(1, from ?? 0)
    ;[speed, aside, clock, since, roll, turn, drawn, waving] = [PACE, 0.95, 0, 0, 0, 0, -1, false]
    yaw = track(gone).yaw
  }

  const step = (dt: number, view: View, others: Array<Spot | undefined>): Pose[] => {
    if (!out) {
      rest -= dt
      if (dt && rest < 0 && view.y - under(view.x, view.z) < 5) meet(view, 75)
      return []
    }
    const here = track(gone)
    const [vx, vz] = [view.x - here.x, view.z - here.z]
    const far = Math.hypot(vx, vz)
    const walking = view.y - under(view.x, view.z) < 5
    const seen = vx * Math.sin(view.yaw) + vz * Math.cos(view.yaw) > -3
    if (dt && walking && (far > 95 || (far > 42 && !seen))) { out = false; rest = 6; return [] }
    const coming = vx * Math.cos(yaw) - vz * Math.sin(yaw) > 0

    const crowd = [walking ? view : undefined, ...others].filter((one) => one !== undefined).filter((one) => Math.hypot(one.x - here.x, one.z - here.z) < 9)
    const open = (side: number) => [1.2, 2.2, 3.4, 4.8].every((ahead) => {
      const spot = track(gone + ahead, side)
      return !shut(spot.x, spot.z) && crowd.every((one) => Math.hypot(one.x - spot.x, one.z - spot.z) > 0.85)
    })
    const keep = SIDES.toSorted((a, b) => Math.abs(a - aside) * 0.4 - Math.abs(b - aside) * 0.4 + (SIDES.indexOf(a) - SIDES.indexOf(b)) * 0.3).find(open)
    const blocked = keep === undefined
    if (keep !== undefined) aside += hold(keep - aside, -dt * speed * 0.3, dt * speed * 0.3)
    speed = blocked ? Math.max(0, speed - dt * 5.5) : Math.min(PACE, speed + dt * 2.2)
    if (gone + 9 > trail.total() && !trail.lengthen(coming ? { x: vx / far, z: vz / far } : { x: Math.cos(yaw), z: -Math.sin(yaw) }) && gone + 1 > trail.total()) { out = false; rest = 6; return [] }
    gone += speed * dt
    rolled += speed * dt
    since = speed ? 0 : since + dt

    const now = track(gone)
    const swing = wrap(now.yaw - yaw) * (1 - Math.exp(-dt * 7))
    yaw += swing
    const lean = speed ? hold(dt ? (-swing / dt) * speed * 0.09 : 0, -0.22, 0.22) : TILT
    roll += (lean - roll) * (1 - Math.exp(-dt * (speed ? 6 : 9)))

    clock += dt * hold(speed / PACE, blocked ? 0 : 0.5, 1)
    const drawing = Math.floor(clock * DRAWINGS)
    if (drawing !== drawn && !(blocked && turn === 0)) {
      if (drawn >= 0) turn = (turn + 1) % TURN
      if (!turn) waving = walking && coming && far < 17 && far > 2
    }
    drawn = drawing
    const beat = Math.floor(since * DRAWINGS)
    const stopped = !speed
    const pose = stopped ? beat < 2 ? DROP : beat < 32 ? STAND + (beat - 2) % 6 : REST + (beat >> 2) % 4
      : waving ? turn ? WAVE + turn : LIFT
        : turn
    const crank = stopped ? LEVEL : (-turn / TURN) * TWO

    const [fx, fz] = [Math.cos(yaw), -Math.sin(yaw)]
    const [back, front] = HUBS.map((hub) => under(now.x + fx * hub, now.z + fz * hub))
    const middle = back + (front - back) * (-HUBS[0] / (HUBS[1] - HUBS[0]))
    const base = grid(now.x, middle, now.z, { yaw, tip: Math.atan2(front - back, HUBS[1] - HUBS[0]), roll })
    const lit = { shade: true, lean: [0, 0, 0, middle] as [number, number, number, number] }
    const pedal = (way: number, side: number) => on(base, grid(CRANK.x + Math.cos(crank) * CRANK.long * way, CRANK.y + Math.sin(crank) * CRANK.long * way, side))
    return [
      { part: `rider${pose}`, at: base, ...lit },
      { part: 'bike0', at: base, ...lit },
      ...HUBS.map((hub): Pose => ({ part: 'wheel0', at: on(base, grid(hub, TYRE, 0, { tip: -rolled / TYRE })), ...lit })),
      { part: 'crank0', at: on(base, grid(CRANK.x, CRANK.y, 0, { tip: crank })), ...lit },
      { part: 'pedal0', at: pedal(1, 0.1), ...lit },
      { part: 'pedal0', at: pedal(-1, -0.16), ...lit },
    ]
  }
  return { meet, step }
}
