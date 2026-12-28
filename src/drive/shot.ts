import type { Take } from './engine'
import { breeze } from './wind'
import type { Window } from './frame'
import { REST } from './shapes'

export const ARRIVE = 3.2
export const LEAVE = 1.15
const clamp = (t: number) => Math.min(1, Math.max(0, t))
const ease = (from: number, to: number, t: number) => { const c = clamp((t - from) / (to - from)); return c * c * (3 - 2 * c) }
const TRIP = 15
const LAG = 7.6
const RADIUS = 0.62

const behind = (t: number) => TRIP * (1 - clamp(t / ARRIVE)) ** 2.7
const gap = (t: number) => LAG * (1 - clamp(t / (ARRIVE - 0.45))) ** 2.9
const pace = (f: (t: number) => number, t: number) => (f(t) - f(t + 1 / 240)) * 240

const still = { zoom: 1, truck: 0, aside: 0, spin: 0, whirl: 0, heave: 0, nod: 0, smear: 0, gust: 0, rush: 0, flash: 0, tear: 0, from: 'scene', to: 'scene' } as const
export const boards = () => ({ upper: { lift: 0, press: 0 }, lower: { lift: 0, press: 0 } })
export const settled = (window: Window): Take => ({ ...still, eye: { ...REST }, window, clock: 0, live: 0, boards: boards() })

export const arriveAt = (t: number, window: Window): Take => {
  const back = behind(t)
  const left = clamp(1 - t / ARRIVE)
  const speed = pace(behind, t)
  const truckSpeed = speed + pace(gap, t)
  const travelled = back + gap(t)
  const pass = Math.exp(-(((t - 0.62) / 0.3) ** 2))
  const wake = t > 0.4 ? Math.exp(-(t - 0.4) * 2.1) * Math.min(1, (t - 0.4) / 0.12) : 0
  const stop = t > ARRIVE - 1 ? Math.sin((t - ARRIVE + 1) * Math.PI) * left * 3.2 : 0
  return {
    ...still,
    eye: {
      at: [0.55 * left ** 1.6 + wake * 0.05 * Math.sin(t * 31), 1.5 + 1.5 * left ** 2 + wake * 0.035 * Math.sin(t * 43 + 1), -back],
      yaw: -0.006 * left + wake * 0.004 * Math.sin(t * 27), pitch: -0.012 * left ** 2 + wake * 0.005 * Math.sin(t * 37), roll: 0.034 * left ** 1.5 + wake * 0.006 * Math.sin(t * 23), lens: REST.lens,
    },
    window,
    zoom: 1 - 0.035 * left ** 1.4,
    truck: -back - gap(t),
    spin: travelled / RADIUS, whirl: Math.min(1.5, truckSpeed * 0.07),
    heave: 0.05 * Math.sin(t * 15) * left ** 1.2 + pass * 0.03, nod: -0.02 * stop,
    aside: 0.55 * left ** 1.5,
    smear: Math.min(1.25, speed * 0.11), gust: pass * 0.9 + wake * 0.5 + breeze(t) * 0.5, rush: Math.min(1, truckSpeed * 0.1), flash: t > 0.6 && t < 0.68 ? 1 : 0, clock: t, live: ease(0.1, 1, t),
    boards: boards(),
  }
}

export const adrift = (t: number, take: Take): Take => {
  if (t <= 0) return take
  const [x, y, z] = take.eye.at
  const beat = Math.floor(take.clock * 12)
  const air = breeze(take.clock)
  return {
    ...take,
    eye: {
      ...take.eye,
      at: [x + 0.13 * (1 - Math.cos(t * 0.37)), y + 0.06 * Math.sin(t * 0.29) + 0.03 * Math.sin(t * 0.71), z - 0.2 * (1 - Math.cos(t * 0.24))],
      yaw: take.eye.yaw + 0.006 * Math.sin(t * 0.33), pitch: take.eye.pitch + 0.004 * Math.sin(t * 0.41), roll: take.eye.roll + 0.007 * Math.sin(t * 0.27) + air * 0.0018 * Math.sin(t * 2.3),
    },
    heave: take.heave + ease(0, 1, t) * (0.007 * Math.sin(beat * 2.4) + 0.012 * (air - 0.34) * Math.sin(take.clock * 1.9)),
    nod: take.nod + 0.0016 * Math.sin(take.clock * 1.9 + 1) * air,
    gust: take.gust + (breeze(take.clock) * 0.5 - take.gust) * ease(0, 1, t),
  }
}

export const leaveAt = (t: number, take: Take): Take => {
  const c = clamp(t / LEAVE)
  const run = c * c * (1.4 - 0.4 * c)
  return {
    ...take,
    eye: { ...take.eye, at: [take.eye.at[0] * (1 - run) + 0.2 * run, take.eye.at[1] - 0.25 * run, take.eye.at[2] + 10.5 * run], pitch: take.eye.pitch * (1 - run) - 0.03 * run, roll: take.eye.roll * (1 - run) - 0.02 * run },
    truck: take.truck + 9.6 * run, spin: take.spin - (9.6 * run) / RADIUS, whirl: Math.min(1.5, 2.6 * c), rush: 1, flash: t > 0.1 && t < 0.18 ? 2 : 0, smear: 1.3 * Math.min(1, c * 2.4), zoom: take.zoom + 0.05 * run,
    tear: Math.max(0, (t - 0.5) / (LEAVE - 0.5)), from: 'scene', to: 'clear',
  }
}
