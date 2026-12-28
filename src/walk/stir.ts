import { poseGiant, GIANT } from '../life/giant'
import type { PartName, Pose } from './cast'
import { readHeight, SPAN, WALLS, type Country } from './survey'
import type { View } from './view'

export type Actor = { kind: 'sheep' | 'digger' | 'tractor' | 'turbine' | 'washing' | 'chimney' | 'stack'; x: number; y: number; z: number; yaw: number; size: number; seed: number }
type Turn = { yaw?: number; tip?: number; roll?: number; size?: number; stretch?: [number, number, number] }

const TWO = Math.PI * 2
const soft = (from: number, to: number, t: number) => { const u = Math.min(1, Math.max(0, (t - from) / (to - from))); return u * u * (3 - 2 * u) }
const wrap = (angle: number) => angle - Math.round(angle / TWO) * TWO

const grid = (x: number, y: number, z: number, { yaw = 0, tip = 0, roll = 0, size = 1, stretch = [1, 1, 1] }: Turn = {}) => {
  const [cy, sy, ct, st, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(tip), Math.sin(tip), Math.cos(roll), Math.sin(roll)]
  const [a, b, c] = stretch.map((v) => v * size)
  return new Float32Array([
    cy * ct * a, st * a, -sy * ct * a, 0,
    (-cy * st * cr + sy * sr) * b, ct * cr * b, (sy * st * cr + cy * sr) * b, 0,
    (cy * st * sr + sy * cr) * c, -ct * sr * c, (-sy * st * sr + cy * cr) * c, 0,
    x, y, z, 1,
  ])
}
const on = (m: Float32Array, n: Float32Array) => {
  const out = new Float32Array(16)
  for (let c = 0; c < 4; c += 1) for (let r = 0; r < 4; r += 1) out[c * 4 + r] = m[r] * n[c * 4] + m[4 + r] * n[c * 4 + 1] + m[8 + r] * n[c * 4 + 2] + m[12 + r] * n[c * 4 + 3]
  return out
}

const LEG = 0.45
const REACH = 0.16
const CYCLE = 0.533
const step = (phase: number) => {
  const u = phase - Math.floor(phase)
  if (u < 0.6) return { x: REACH - (u / 0.6) * REACH * 2, up: 0 }
  const v = (u - 0.6) / 0.4
  return { x: -REACH + REACH * 2 * v * v * (3 - 2 * v), up: Math.sin(v * Math.PI) * 0.09 }
}

export const createStir = (first: Country) => {
  let country = first
  const under = (x: number, z: number) => readHeight(country.heights, x, z)
  const shut = (x: number, z: number) => country.walls[Math.floor((z / SPAN + 0.5) * WALLS) * WALLS + Math.floor((x / SPAN + 0.5) * WALLS)] > 0
  const flockOf = () => country.actors.filter(({ kind }) => kind === 'sheep').map((home) => ({ home, x: home.x, z: home.z, yaw: home.yaw, walked: home.seed * 3, wait: home.seed * 9, bow: 1, goal: undefined as { x: number; z: number } | undefined, shy: 0 }))
  let flock = flockOf()
  let robber: { x: number; z: number } | undefined
  let facing = 0
  const nest = { x: 0, z: 0 }

  const flocks = (dt: number, view: View) => flock.forEach((ewe) => {
    const near = Math.hypot(ewe.x - view.x, ewe.z - view.z)
    if (near > 170) return
    if (near < 4.5 && !ewe.shy) {
      const away = Math.atan2(ewe.z - view.z, ewe.x - view.x)
      ewe.goal = { x: ewe.x + Math.cos(away) * 7, z: ewe.z + Math.sin(away) * 7 }
      ewe.shy = 1
    }
    if (ewe.goal) {
      const [dx, dz] = [ewe.goal.x - ewe.x, ewe.goal.z - ewe.z]
      const far = Math.hypot(dx, dz)
      const turn = wrap(Math.atan2(-dz, dx) - ewe.yaw)
      ewe.yaw += turn * (1 - Math.exp(-dt * 2.6))
      const pace = (ewe.shy ? 1.7 : 0.55) * Math.max(0, Math.cos(turn))
      const [x, z] = [ewe.x + Math.cos(ewe.yaw) * pace * dt, ewe.z - Math.sin(ewe.yaw) * pace * dt]
      if (far < 0.4 || shut(x, z) || under(x, z) < 3) { ewe.goal = undefined; ewe.shy = 0; ewe.wait = 3 + ((ewe.walked * 7.3) % 7) } else { ewe.x = x; ewe.z = z; ewe.walked += pace * dt }
    } else {
      ewe.wait -= dt
      if (ewe.wait < 0) { const a = (ewe.walked * 91.7 + ewe.home.seed * 40) % TWO; const r = 2 + ((ewe.walked * 37.1) % 6); ewe.goal = { x: ewe.home.x + Math.cos(a) * r, z: ewe.home.z + Math.sin(a) * r } }
    }
    ewe.bow += ((ewe.goal || near < 9 ? 0 : 1) - ewe.bow) * (1 - Math.exp(-dt * 3))
  })

  const play = (beat: number, view: View): Pose[] => {
    const poses: Pose[] = []
    const put = (part: PartName, at: Float32Array, shade = false) => { poses.push({ part, at, shade }) }
    const ahead = [-Math.sin(view.yaw), -Math.cos(view.yaw)]
    const seen = (x: number, z: number, reach: number, room = 8) => { const [dx, dz] = [x - view.x, z - view.z]; return Math.hypot(dx, dz) < reach && dx * ahead[0] + dz * ahead[1] > -room }
    const gust = (x: number, z: number) => Math.sin(beat * 1.3 - x * 0.16 - z * 0.07) * 0.6 + 0.4 * Math.sin(beat * 2.3 + z * 0.4)

    for (const { home, x, z, yaw, walked, bow } of flock) {
      if (!seen(x, z, 260)) continue
      const body = grid(x, under(x, z), z, { yaw, size: home.size, tip: Math.atan2(under(x + Math.cos(yaw), z - Math.sin(yaw)) - under(x - Math.cos(yaw), z + Math.sin(yaw)), 2) })
      const phase = walked / home.size / CYCLE
      put('fleece', on(body, grid(0, Math.sin(phase * TWO * 2) * 0.012, 0)), true)
      const chew = bow > 0.6 ? Math.sin(beat * 7 + home.seed * 9) * 0.05 : 0
      put('ewe', on(body, grid(0.46, 0.84 - bow * 0.16, 0, { tip: -0.15 - bow * 0.95 + chew })), true)
      ;[[-0.3, -0.16, 0], [-0.3, 0.16, 0.5], [0.3, -0.16, 0.75], [0.3, 0.16, 0.25]].forEach(([lx, lz, lag]) => { const { x: reach, up } = step(phase + lag); put('shin', on(body, grid(lx, LEG + up, lz, { tip: Math.asin(reach / LEG) })), true) })
    }

    for (const { kind, x, y, z, yaw, size, seed } of country.actors) {
      if (kind === 'turbine') put('rotor', on(grid(x, y, z, { yaw, size }), grid(0, 23.2, 1.7, { tip: seed * 6 + beat * 0.85 })), true)
      if (kind === 'washing' && seen(x, z, 120)) {
        const line = grid(x, y, z, { yaw, size })
        ;(['sheet', 'towel', 'shirt', 'sheet'] as const).forEach((part, i) => { const at = [-2, -0.6, 0.7, 2][i]; put(part, on(line, grid(at, 2.2, 0, { roll: -0.25 - 0.5 * gust(x + at * 3, z) + Math.sin(beat * 5 + i * 1.9) * 0.07, tip: Math.sin(beat * 2.1 + i) * 0.03 })), true) })
      }
      if (kind === 'digger' && seen(x, z, 260)) {
        const t = ((beat + seed * 8) % 9) / 9
        const dig = soft(0.02, 0.2, t) * (1 - soft(0.3, 0.46, t))
        const swing = soft(0.4, 0.6, t) * (1 - soft(0.76, 0.98, t))
        const tip = soft(0.6, 0.7, t) * (1 - soft(0.8, 0.95, t))
        const base = grid(x, y, z, { yaw, size })
        put('tracks', base, true)
        const top = on(base, grid(0, 0.75, 0, { yaw: swing * 1.35 - 0.1 }))
        put('cab', on(top, grid(0, Math.sin(beat * 19) * 0.008, 0)), true)
        const boom = on(top, grid(0.8, 0.5, -0.35, { tip: 0.38 - dig * 0.62 }))
        put('boom', boom, true)
        const dipper = on(boom, grid(2.4, 1.3, 0, { tip: -1.75 + dig * 0.5 - swing * 0.15 }))
        put('dipper', dipper, true)
        put('bucket', on(dipper, grid(1.9, 0, 0, { tip: -0.7 - (1 - tip) * 0.9 + dig * 0.6 })), true)
      }
      if (kind === 'tractor' && seen(x, z, 260)) {
        const a = beat * 0.16 + seed * TWO
        const spot = (u: number) => { const [lx, lz] = [Math.cos(u) * 11, Math.sin(u) * 6]; return [x + lx * Math.cos(yaw) + lz * Math.sin(yaw), z - lx * Math.sin(yaw) + lz * Math.cos(yaw)] }
        const [[px, pz], [qx, qz]] = [spot(a), spot(a + 0.05)]
        const long = Math.hypot(qx - px, qz - pz)
        const body = grid(px, under(px, pz), pz, { yaw: Math.atan2(-(qz - pz), qx - px), size, tip: Math.atan2(under(qx, qz) - under(px, pz), long) })
        put('tractor', on(body, grid(0, Math.sin(beat * 17) * 0.012, 0)), true)
        for (const side of [-0.85, 0.85]) { put('tyre', on(body, grid(-0.7, 0.86, side, { tip: -a * 9.5 })), true); put('tyre', on(body, grid(1.35, 0.5, side * 0.88, { tip: -a * 16, size: 0.58 })), true) }
        for (let i = 0; i < 3; i += 1) { const u = (beat * 0.7 + i / 3) % 1; put('puff', on(body, grid(1.2 - u * 1.6, 2.8 + u * 1.5, 0.3, { size: 0.2 + u * 0.7 * (1 - u ** 4) }))) }
      }
      if ((kind === 'chimney' || kind === 'stack') && seen(x, z, kind === 'stack' ? 420 : 150, 0)) {
        const many = kind === 'stack' ? 7 : 5
        for (let i = 0; i < many; i += 1) {
          const u = (beat * (kind === 'stack' ? 0.075 : 0.11) + seed + i / many) % 1
          const rise = u * (kind === 'stack' ? 13 : 6.5)
          put('puff', grid(x + rise * 0.55 + Math.sin(u * 7 + i) * 0.25, y + rise, z + rise * 0.3 + Math.cos(u * 6 + i * 2) * 0.25, { size: size * (0.35 + u * 1.5) * (1 - soft(0.72, 1, u)) * soft(0, 0.08, u), yaw: i * 2 }))
        }
      }
    }

    for (let i = 0; i < 9; i += 1) {
      const ring = 455 + (i % 3) * 62 + i * 9
      const way = i % 2 ? 1 : -1
      const a = i * 2.4 + (beat * 2.6 * way) / ring
      const [x, z] = [Math.cos(a) * ring, Math.sin(a) * ring]
      const [hx, hz] = [-Math.sin(a) * way, Math.cos(a) * way]
      const boat = grid(x, 0.15 + Math.sin(beat * 0.9 + i) * 0.18, z, { yaw: Math.atan2(-hz, hx), size: 2, roll: 0.09 + Math.sin(beat * 0.8 + i * 2.2) * 0.05, tip: Math.sin(beat * 1.05 + i) * 0.035 })
      put(i % 3 === 1 ? 'smack' : 'yacht', boat)
      put('wake', grid(x, 0.05, z, { yaw: Math.atan2(-hz, hx), size: 2 * (0.95 + Math.sin(beat * 1.7 + i) * 0.08) }))
    }

    const wing = Math.floor(beat * 12) / 12
    for (let i = 0; i < 9; i += 1) {
      const ring = 13 + (i % 4) * 8
      const a = i * 1.9 + beat * (6.5 / ring) * (i % 2 ? 1 : -1)
      const way = i % 2 ? 1 : -1
      const [x, z] = [nest.x + ahead[0] * 0 + Math.cos(a) * ring, nest.z + Math.sin(a) * ring]
      const high = Math.max(0, under(nest.x, nest.z)) + 13 + (i % 3) * 4 + Math.sin(beat * 0.5 + i * 2) * 2
      const bird = grid(x, high, z, { yaw: Math.atan2(-Math.cos(a) * way, -Math.sin(a) * way), size: 1.25, roll: 0.35 * way })
      const beatUp = Math.sin(beat * 0.6 + i * 1.7) > 0 ? Math.sin(wing * 9 + i) * 0.55 : 0.12
      put('gull', bird)
      put('wing', on(bird, grid(0, 0.05, 0.04, { roll: -beatUp })))
      put('wing', on(bird, grid(0, 0.05, -0.04, { roll: beatUp, stretch: [1, 1, -1] })))
    }

    if (robber) {
      const tall = 25
      const k = tall / GIANT.high
      const want = Math.atan2(view.x - robber.x, view.z - robber.z)
      const turn = wrap(want - facing)
      if (Math.abs(turn) > 0.22) facing += turn * 0.035
      const stand = grid(robber.x, under(robber.x, robber.z) - 0.3, robber.z, { yaw: facing })
      for (const [x0, y0, x1, y1] of poseGiant(beat)) {
        const [ax, ay, bx, by] = [(x0 - GIANT.wide / 2) * k, tall - y0 * k, (x1 - GIANT.wide / 2) * k, tall - y1 * k]
        put('chalk', on(stand, grid(ax, ay, 0, { tip: Math.atan2(by - ay, bx - ax), stretch: [Math.hypot(bx - ax, by - ay) + 0.25, GIANT.thick * k, GIANT.thick * k] })), true)
      }
    }
    return poses
  }

  return {
    settle: (next: Country) => { country = next; flock = flockOf() },
    haunt: (spot?: { x: number; z: number }) => { robber = spot },
    step: (dt: number, beat: number, view: View) => {
      flocks(dt, view)
      const pull = 1 - Math.exp(-dt * 0.35)
      const [gx, gz] = [view.x - Math.sin(view.yaw) * 34, view.z - Math.cos(view.yaw) * 34]
      if (Math.hypot(gx - nest.x, gz - nest.z) > 160) { nest.x = gx; nest.z = gz } else { nest.x += (gx - nest.x) * pull; nest.z += (gz - nest.z) * pull }
      return play(beat, view)
    },
  }
}
export type Stir = ReturnType<typeof createStir>
