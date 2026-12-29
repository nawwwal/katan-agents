import type { Pose } from './cast'
import { createTrail, wrap, type Lane, type Spot } from './trail'
import { grid, type View } from './view'

const POUR = { count: 23, rate: 7 }
const TURN = [23, 24]
const WAVE = { from: 25, count: 6, long: 30 }
const WATCH = { from: 31, count: 4, long: 26 }
const DOWN = new Set([0, 1, 21, 22])
const HEDGE = 0.75

export const createGardener = (under: (x: number, z: number) => number, shut: (x: number, z: number) => boolean, lanes: () => Lane[]) => {
  const trail = createTrail(shut, lanes)
  let here: (Spot & { yaw: number }) | undefined
  let [clock, since] = [0, 0]
  let mood: 'pour' | 'greet' = 'pour'
  let met = false

  const meet = (view: View, ahead = 13) => {
    const from = trail.toward(view, ahead)
    here = undefined
    if (from === undefined) return
    for (const far of [0, 1, 2, 3, 4, -1, 5, -2, 6, 7, 8, 9]) {
      const edge = [1.6, 1.9, 2.2, 2.5, 2.8, 3.1, 3.4, 3.7, 4].find((aside) => { const { x, z } = trail.along(from + far, aside); return shut(x, z) }) ?? 0
      const spot = trail.along(from + far, edge - HEDGE)
      if (edge < 1.8 || shut(spot.x, spot.z) || Math.abs(under(spot.x, spot.z) - under(trail.along(from + far, 0).x, trail.along(from + far, 0).z)) > 0.35) continue
      here = { x: spot.x, z: spot.z, yaw: spot.yaw - 0.7 }
      break
    }
    ;[clock, since, mood, met] = [0, 0, 'pour', false]
  }

  const step = (dt: number, view: View): Pose[] => {
    if (!here) return []
    const [dx, dz] = [view.x - here.x, view.z - here.z]
    const far = Math.hypot(dx, dz)
    const level = Math.abs(view.y - under(here.x, here.z)) < 5
    if (dt && far > 62 && level && dx * -Math.sin(view.yaw) + dz * -Math.cos(view.yaw) > 0) { meet(view, 60); return [] }
    const side = wrap(Math.atan2(-dz, dx) - here.yaw)
    const noticed = mood === 'pour' && level && far < 11 && !met && side > 0.1 && side < 2.6
    clock += dt * (noticed ? 1.7 : 1)
    since += dt
    const beat = mood === 'pour' ? Math.floor(clock * POUR.rate) % POUR.count : Math.floor(since * 12)
    if (noticed && DOWN.has(beat)) [mood, since, met] = ['greet', 0, true]
    if (far > 16) met = false
    const last = 4 + WAVE.long + WATCH.long
    if (mood === 'greet' && beat >= last + 4) [mood, clock] = ['pour', 0]
    const pose = mood === 'pour' ? beat
      : beat < 4 ? TURN[beat >> 1]
        : beat < 4 + WAVE.long ? WAVE.from + (beat - 4) % WAVE.count
          : beat < last ? WATCH.from + ((beat - 4) >> 2) % WATCH.count
            : TURN[Math.max(0, 1 - ((beat - last) >> 1))]
    const low = under(here.x, here.z)
    return [{ part: `gardener${pose}`, at: grid(here.x, low, here.z, { yaw: here.yaw }), shade: true, lean: [0, 0, 0, low] }]
  }
  return { meet, step, now: () => here }
}
