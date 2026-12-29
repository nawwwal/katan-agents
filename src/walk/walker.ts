import { createRoute, STEEP } from './route'
import { readHeight, SPAN, WALLS, type Country } from './survey'
import type { View } from './view'

export type Wish = { ahead: number; turn: number; side: number; fast: boolean }
type Spot = { x: number; z: number }

const TALL = 1.68
const TURN = Math.PI * 2
const wrap = (angle: number) => angle - Math.round(angle / TURN) * TURN
const heading = (dx: number, dz: number) => Math.atan2(-dx, -dz)

export const createWalker = (country: Country, start: Spot & { yaw: number }) => {
  const at = { x: start.x, z: start.z, yaw: start.yaw, pitch: 0.02 }
  const want = { yaw: start.yaw, pitch: 0.02 }
  let ground = country
  let [vx, vz, stride, roll, rest, stuck] = [0, 0, 0, 0, 9, 0]
  let level = readHeight(country.heights, at.x, at.z)
  let goal: Spot[] | undefined
  let route = createRoute(country)
  let coast = 0

  const height = (x: number, z: number) => readHeight(ground.heights, x, z)
  const shut = (x: number, z: number) => {
    const [i, j] = [Math.floor((x / SPAN + 0.5) * WALLS), Math.floor((z / SPAN + 0.5) * WALLS)]
    return i < 0 || j < 0 || i >= WALLS || j >= WALLS || (ground.walls[j * WALLS + i] & 1) > 0
  }
  const open = (x: number, z: number) => {
    const y = height(x, z)
    const long = Math.hypot(x - at.x, z - at.z)
    if (y < 2.2 || Math.abs(y - height(at.x, at.z)) > 0.02 + long * STEEP * 1.25) return false
    if (long > 1e-4) for (const turn of [-0.7, 0, 0.7]) {
      const [c, s] = [Math.cos(turn), Math.sin(turn)]
      const [dx, dz] = [((x - at.x) * c - (z - at.z) * s) / long, ((x - at.x) * s + (z - at.z) * c) / long]
      if (height(x + dx * 1.3, z + dz * 1.3) - y > 1.25) return false
    }
    return !shut(x, z) || shut(at.x, at.z)
  }
  const incline = () => {
    const [x, z] = [at.x - Math.sin(at.yaw) * 14, at.z - Math.cos(at.yaw) * 14]
    return 0.02 + Math.max(-0.2, Math.min(0.42, Math.atan((height(x, z) - height(at.x, at.z)) / 14) * 0.8))
  }
  const laneAhead = () => {
    const [fx, fz] = [-Math.sin(want.yaw), -Math.cos(want.yaw)]
    let best: { score: number; x: number; z: number } | undefined
    for (const lane of ground.lanes) {
      let near = 0
      let gap = 1e9
      lane.forEach(([x, z], i) => { const far = Math.hypot(x - at.x, z - at.z); if (far < gap) { gap = far; near = i } })
      if (gap > 6) continue
      for (const way of [1, -1]) {
        const next = near + way * 3
        if (next < 0 || next >= lane.length) continue
        const [x, z] = lane[next]
        const [dx, dz] = [x - at.x, z - at.z]
        const score = (dx * fx + dz * fz) / (Math.hypot(dx, dz) || 1) - gap * 0.06
        if (!best || score > best.score) best = { score, x, z }
      }
    }
    return best && best.score > 0.35 ? best : undefined
  }

  return {
    get at() { return at },
    get moving() { return Math.hypot(vx, vz) > 0.05 || Boolean(goal) || coast > 0.05 },
    settle: (next: Country) => { ground = next; route = createRoute(next); goal = undefined },
    look: (dx: number, dy: number) => { want.yaw += dx; want.pitch = Math.max(-0.7, Math.min(0.75, want.pitch + dy)); rest = 0; if (goal) goal = undefined },
    walkTo: (spot: Spot) => { goal = route.find(at, spot); stuck = 0 },
    push: (metres: number) => { coast = Math.max(-16, Math.min(24, coast + metres)); goal = undefined },
    halt: () => { goal = undefined; coast = 0 },
    step: (dt: number, wish: Wish, calm: boolean): View => {
      rest += dt
      const keyed = wish.ahead || wish.side
      if (keyed) { goal = undefined; coast = 0 }
      want.yaw -= wish.turn * dt * 1.7
      let ahead = wish.ahead
      if (goal) {
        while (goal.length > 1 && Math.hypot(goal[0].x - at.x, goal[0].z - at.z) < 1.5) goal.shift()
        const [dx, dz] = goal.length ? [goal[0].x - at.x, goal[0].z - at.z] : [0, 0]
        const far = Math.hypot(dx, dz) + (goal.length > 1 ? 4 : 0)
        if (far < 1.2 || stuck > 0.8) goal = undefined
        else {
          const off = wrap(heading(dx, dz) - want.yaw)
          want.yaw += off * (1 - Math.exp(-dt * 3))
          want.pitch += (incline() - want.pitch) * (1 - Math.exp(-dt * 1.4))
          ahead = Math.max(0, Math.cos(off)) * Math.min(1, far / 2.5)
        }
      } else if (!keyed && Math.abs(coast) > 0.05) ahead = Math.max(-1, Math.min(1, coast / 2))
      if (ahead > 0 && !goal && !wish.turn && !wish.side && rest > 0.55) {
        const lane = laneAhead()
        if (lane) want.yaw += wrap(heading(lane.x - at.x, lane.z - at.z) - want.yaw) * (1 - Math.exp(-dt * 2.4))
        want.pitch += (incline() - want.pitch) * (1 - Math.exp(-dt * 0.8))
      }
      const pace = (wish.fast ? 10 : 5.2) * (ahead < 0 ? 0.6 : 1)
      const long = Math.max(1, Math.hypot(ahead, wish.side))
      const [s, c] = [Math.sin(at.yaw), Math.cos(at.yaw)]
      const [tx, tz] = [((-s * ahead + c * wish.side) / long) * pace, ((-c * ahead - s * wish.side) / long) * pace]
      const ease = 1 - Math.exp(-dt * (keyed || goal || ahead ? 7 : 9))
      vx += (tx - vx) * ease
      vz += (tz - vz) * ease
      const [ox, oz] = [at.x, at.z]
      if (open(at.x + vx * dt, at.z + vz * dt)) { at.x += vx * dt; at.z += vz * dt }
      else if (open(at.x + vx * dt, at.z)) { at.x += vx * dt; vz *= 0.5 }
      else if (open(at.x, at.z + vz * dt)) { at.z += vz * dt; vx *= 0.5 }
      else { vx *= 0.3; vz *= 0.3 }
      const moved = Math.hypot(at.x - ox, at.z - oz)
      const speed = dt > 0 ? moved / dt : 0
      if (goal || coast) stuck = speed < 0.4 ? stuck + dt : 0
      if (coast) { coast -= Math.sign(coast) * moved; if (Math.abs(coast) < 0.1 || stuck > 0.5) coast = 0 }
      const turning = wrap(want.yaw - at.yaw)
      const swing = 1 - Math.exp(-dt * (rest < 0.3 ? 22 : 9))
      at.yaw += turning * swing
      at.pitch += (want.pitch - at.pitch) * swing
      stride += moved * 1.32
      level += (height(at.x, at.z) - level) * (1 - Math.exp(-dt * 11))
      const lift = calm ? 0 : Math.min(1, speed / 5)
      roll += ((calm ? 0 : Math.max(-0.035, Math.min(0.035, turning * 0.22)) * lift) - roll) * (1 - Math.exp(-dt * 5))
      const sway = Math.sin(stride) * 0.018 * lift
      return {
        x: at.x + Math.cos(at.yaw) * sway, z: at.z - Math.sin(at.yaw) * sway,
        y: Math.max(level, height(at.x, at.z) - 0.4) + TALL + Math.abs(Math.sin(stride)) * 0.045 * lift,
        yaw: at.yaw, pitch: at.pitch, roll, fov: 1.06 + (wish.fast && !calm ? 0.07 * lift : 0),
      }
    },
  }
}
export type Walker = ReturnType<typeof createWalker>
