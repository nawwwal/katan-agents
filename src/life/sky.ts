import { nearness } from '../painted/frame'
import type { Hill } from './flock'
import { cutout, type Put } from './sprites'

const SHADE = [0.2, 0.09, 0.44]
const soft = (u: number) => { const v = Math.max(0, Math.min(1, u)); return v * v * (3 - 2 * v) }
const FLIGHTS = [
  { from: [-60, 196], to: [1600, 60], start: 5, every: 47, size: 0.27 },
  { from: [-110, 226], to: [1550, 88], start: 5.4, every: 47, size: 0.23 },
  { from: [1610, 330], to: [-70, 150], start: 27, every: 61, size: 0.3 },
]
export const FLAP = [0, 1, 2, 3, 2, 4]

export const drawClouds = (put: Put, hills: Hill[], clock: number) => hills.forEach((hill, index) => {
  const near = nearness(hill.at[1])
  ;[{ art: 0, size: 0.53, high: 0.52, pace: 2.6, lag: 0 }, { art: 3, size: 0.36, high: 0.4, pace: 3.4, lag: 0.52 }].forEach(({ art, size, high, pace, lag }) => {
    const name = `cloud${(art + index) % 4}`
    const [, , wide, tall] = cutout(name)
    const span = hill.wide * 0.5
    const at = ((clock * pace) / span + lag + index * 0.29 + 0.3) % 1
    const life = Math.min(soft(at / 0.17), soft((1 - at) / 0.18))
    const scale = size * near
    const x = hill.at[0] + (at - 0.5) * span - (wide * scale) / 2
    const y = hill.at[1] - hill.tall * high + Math.sin(clock * 0.21 + lag * 9) * 1.6 - (tall * scale) / 2
    put(name, [scale * 0.92, 0, scale * 0.3, scale * 0.42], [x + 16 * near, y + 44 * near], [...SHADE, 0.34], life, true)
    put(name, [scale, 0, 0, scale], [x, y], [1, 1, 1, 1], life)
  })
})

export const drawGulls = (put: Put, clock: number) => FLIGHTS.forEach(({ from, to, start, every, size }, index) => {
  const time = (clock + every - start) % every
  const part = time / 21
  if (part > 1) return
  const face = Math.sign(to[0] - from[0])
  const beat = Math.floor(time * 12)
  const burst = Math.sin(time * 0.9 + index * 2) > -0.15
  const pose = burst ? FLAP[(beat + index * 2) % FLAP.length] : 2
  const [px, py] = cutout(`beak${pose}`)
  const x = from[0] + (to[0] - from[0]) * part
  const y = from[1] + (to[1] - from[1]) * part - Math.sin(part * Math.PI) * 34 + Math.sin(time * 0.9 + index) * 7
  put(`gull${pose}`, [size * face, 0, 0, size], [x - size * face * px, y - size * py], [1, 1, 1, 1])
})

export type Home = { x: number; y: number; tall: number }
export const drawSmoke = (put: Put, homes: Home[], clock: number) => homes.forEach(({ x, y, tall }, index) => {
  const near = nearness(y)
  for (let i = 0; i < 5; i += 1) {
    const u = (clock * 0.13 + i / 5 + index * 0.37) % 1
    const [, , wide, high] = cutout('body')
    const size = near * (0.032 + u * 0.085)
    const at = { x: x + near * (13 + u * 38 + Math.sin(u * 5 + index) * 3), y: y - tall * 0.84 - near * u * 44 }
    const turn = Math.floor(clock * 6 + i) * 0.12
    const [cos, sin] = [Math.cos(turn) * size, Math.sin(turn) * size]
    put('body', [cos, sin, -sin, cos], [at.x - (cos * wide - sin * high) / 2, at.y - (sin * wide + cos * high) / 2], [0.98, 0.88, 1.06, 0.8 * Math.min(1, u * 7) * (1 - soft((u - 0.4) / 0.6))])
  }
})

const FLECKS = [[1, 0.86, 0.5], [1, 0.52, 0.5], [1, 0.95, 0.8], [0.98, 0.4, 0.62]]
export const drawMotes = (put: Put, clock: number) => {
  for (let i = 0; i < 34; i += 1) {
    const seed = (i * 0.618) % 1
    const u = (clock * (0.028 + seed * 0.024) + i * 0.37) % 1
    const near = 0.6 + ((i * 7) % 10) / 9
    const x = -40 + u * 1620
    const y = 150 + ((i * 0.382) % 1) * 560 - u * 90 + Math.sin(clock * 0.7 + i * 2.1) * 16 * near
    const turn = Math.floor(clock * 12 + i) * 0.36 * (i % 2 ? 1 : -1) + Math.sin(clock + i)
    const [long, wide] = [near * 8.5, near * 6.4 * (0.35 + 0.65 * Math.abs(Math.sin(Math.floor(clock * 12) * 0.31 + i)))]
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
    put('chalk', [(cos * long) / 400, (sin * long) / 400, (-sin * wide) / 20, (cos * wide) / 20], [x, y], [...FLECKS[i % 4], 0.9 * Math.min(1, u * 9, (1 - u) * 9)], 1, 'petal')
  }
}
