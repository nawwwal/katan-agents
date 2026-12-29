import type { Lean, Pose } from './cast'
import { grid, type View } from './view'

type Lane = Array<[number, number]>
type Spot = { x: number; z: number }
export type Friend = { x: number; z: number; yaw: number; running: boolean; haste: number }

const DRAWINGS = 12
const PACE = 4.4
const FOOTING = [0.062, -0.005, -0.039, -0.002, 0.035, -0.062, -0.012, 0.025]
const ASIDE = 0.95
const RUN = 0
const REST = 8
const WAVE = 16
const BRAKE = [22, 23]
const RAISE = 24
const TWO = Math.PI * 2
const wrap = (angle: number) => angle - Math.round(angle / TWO) * TWO

export const createBoy = (under: (x: number, z: number) => number, shut: (x: number, z: number) => boolean, lanes: () => Lane[]) => {
  let path: Lane = []
  let [gone, clock, since, face, drawn] = [0, 0, 0, 0, -1]
  let mood: 'away' | 'wait' | 'run' | 'brake' | 'start' = 'away'
  let rush = 1
  let puffs: Array<{ x: number; y: number; z: number; age: number }> = []

  const lengthen = (toward: Spot) => {
    const [tail, before] = [path[path.length - 1], path[path.length - 2]]
    const [hx, hz] = [tail[0] - before[0], tail[1] - before[1]]
    const long = Math.hypot(hx, hz) || 1
    const [bx, bz] = [(hx / long) + toward.x * 0.35, (hz / long) + toward.z * 0.35]
    let best: { score: number; lane: Lane } | undefined
    for (const lane of lanes()) for (const way of [lane, [...lane].reverse()]) {
      if (Math.hypot(way[0][0] - tail[0], way[0][1] - tail[1]) > 1) continue
      const [dx, dz] = [way[6][0] - way[0][0], way[6][1] - way[0][1]]
      const score = (dx * bx + dz * bz) / (Math.hypot(dx, dz) || 1) - Number(shut(way[12][0], way[12][1])) * 2
      if ((dx * hx + dz * hz) / long < -0.6 * Math.hypot(dx, dz)) continue
      if (!best || score > best.score) best = { score, lane: way }
    }
    if (best) path = [...path, ...best.lane.slice(1)]
    return Boolean(best)
  }
  const along = (far: number) => {
    let left = Math.max(0, far)
    for (let i = 1; i < path.length; i += 1) {
      const [[ax, az], [bx, bz]] = [path[i - 1], path[i]]
      const long = Math.hypot(bx - ax, bz - az)
      if (left <= long || i === path.length - 1) {
        const [px, pz] = path[Math.min(path.length - 1, i + 1)]
        const u = Math.min(1, left / (long || 1))
        const [dx, dz] = [(bx - ax) * (1 - u) + (px === bx && pz === bz ? bx - ax : px - bx) * u, (bz - az) * (1 - u) + (px === bx && pz === bz ? bz - az : pz - bz) * u]
        const size = Math.hypot(dx, dz) || 1
        return { x: ax + (bx - ax) * u - (dz / size) * ASIDE, z: az + (bz - az) * u + (dx / size) * ASIDE, yaw: Math.atan2(-dz, dx) }
      }
      left -= long
    }
    return { x: 0, z: 0, yaw: 0 }
  }
  const total = () => path.reduce((sum, [x, z], i) => i ? sum + Math.hypot(x - path[i - 1][0], z - path[i - 1][1]) : 0, 0)

  const meet = (view: View, ahead = 6.4) => {
    const [fx, fz] = [-Math.sin(view.yaw), -Math.cos(view.yaw)]
    let best: { gap: number; lane: Lane; at: number } | undefined
    for (const lane of lanes()) for (const way of [lane, [...lane].reverse()]) way.forEach(([x, z], at) => {
      const next = way[Math.min(way.length - 1, at + 1)]
      const last = way[Math.max(0, at - 1)]
      const [dx, dz] = [next[0] - last[0], next[1] - last[1]]
      const gap = Math.hypot(x - view.x - fx * ahead, z - view.z - fz * ahead) - ((dx * fx + dz * fz) / (Math.hypot(dx, dz) || 1)) * 5
      if (!best || gap < best.gap) best = { gap, lane: way, at }
    })
    if (!best) return
    path = best.lane
    gone = path.slice(1, best.at + 1).reduce((sum, [x, z], i) => sum + Math.hypot(x - path[i][0], z - path[i][1]), 0)
    mood = 'wait'
    since = clock = 0
    drawn = -1
    const { x, z } = along(gone)
    face = Math.atan2(-(view.z - z), view.x - x)
  }

  const step = (dt: number, view: View): Pose[] => {
    if (mood === 'away') return []
    since += dt
    let here = along(gone)
    const far = Math.hypot(here.x - view.x, here.z - view.z)
    const level = Math.abs(view.y - under(here.x, here.z))
    const toViewer = Math.atan2(-(view.z - here.z), view.x - here.x)
    const seen = (here.x - view.x) * -Math.sin(view.yaw) + (here.z - view.z) * -Math.cos(view.yaw) > -2
    if (dt && far > 46 && level < 20 && !seen) { meet(view, -11); mood = 'run'; here = along(gone) }
    if (mood === 'wait' && level >= 5) since = 0
    const change = (next: typeof mood) => { mood = next; since = 0 }
    if (mood === 'wait' && dt && level < 5 && ((far < 6.8 && since > 3.4) || (far < 5.4 && since > 0.4))) change('start')
    if (mood === 'start' && since > 3 / DRAWINGS) change('run')
    if (mood === 'run' && since > 0.9 && far > 9.6 && (here.x - view.x) * -Math.sin(view.yaw) + (here.z - view.z) * -Math.cos(view.yaw) > 0) change('brake')
    if (mood === 'brake' && since > 4 / DRAWINGS) change('wait')
    const haste = mood === 'run' ? 1 + Math.max(0, Math.min(1, (7.5 - far) / 3)) * 0.4 : 1
    rush = haste
    clock += dt * haste
    const speed = PACE * (mood === 'run' ? 1 : mood === 'brake' ? Math.max(0, 1 - since * 5) : mood === 'start' ? since * 3 : 0)
    if (speed && gone + 9 > total() && !lengthen({ x: -Math.sin(view.yaw), z: -Math.cos(view.yaw) }) && gone + 1 > total() && mood === 'run') change('brake')
    gone += speed * haste * dt

    const drawing = Math.floor(clock * DRAWINGS + 1e-6)
    const fresh = drawing !== drawn
    drawn = drawing
    const running = mood === 'run' || mood === 'start'
    const goal = running || (mood === 'brake' && since < 1 / DRAWINGS) ? here.yaw : toViewer
    if (fresh) face += wrap(goal - face) * (mood === 'run' ? 1 : 0.5)
    const held = speed ? along(gone - speed * (clock - (drawing + 0.5) / DRAWINGS) + (mood === 'run' ? FOOTING[drawing % 8] : 0)) : here
    const now = along(gone)
    const [low, high] = [under(held.x, held.z), under(now.x, now.z)]
    const beat = Math.floor(since * DRAWINGS)
    const turn = beat % 78
    const calling = turn >= 5 && turn < 36
    const pose = mood === 'run' ? RUN + drawing % 8
      : mood === 'brake' ? BRAKE[Math.min(1, beat >> 1)]
        : mood === 'start' ? BRAKE[Math.max(0, 1 - beat)]
          : calling ? (turn === 5 || turn === 35 ? RAISE : WAVE + (turn - 6) % 6)
            : REST + (beat >> 2) % 8
    const [fx, fz] = [Math.cos(face), -Math.sin(face)]
    const at = grid(held.x, low, held.z, { yaw: face })
    if (running) at[1] = Math.max(-0.4, Math.min(0.4, (under(held.x + fx * 0.6, held.z + fz * 0.6) - under(held.x - fx * 0.6, held.z - fz * 0.6)) / 1.2))
    if (fresh && dt && ((mood === 'run' && drawing % 4 === 1) || (mood === 'brake' && beat < 3))) puffs = [...puffs.slice(-6), ...[-1, 1].map((side) => ({ x: held.x - fx * 0.25 + fz * 0.13 * side, y: low, z: held.z - fz * 0.25 - fx * 0.13 * side, age: 0 }))]
    if (fresh) puffs = puffs.flatMap((puff) => puff.age < 6 ? [{ ...puff, age: puff.age + 1 }] : [])
    const lean: Lean = [now.x - held.x, high - low, now.z - held.z, low]
    return [
      { part: `boy${pose}`, at, shade: true, lean },
      ...puffs.map(({ x, y, z, age }): Pose => ({ part: 'puff', at: grid(x, y + 0.03 + age * 0.02, z, { size: [0.05, 0.1, 0.12, 0.11, 0.08, 0.04][age - 1] ?? 0.04, yaw: x * 9 }) })),
    ]
  }
  const now = (): Friend | undefined => mood === 'away' ? undefined : { ...along(gone), running: mood === 'run' || mood === 'start', haste: rush }
  return { meet, step, now }
}
