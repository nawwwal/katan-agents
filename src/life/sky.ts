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
const FLAP = [0, 1, 2, 3, 2, 4]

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
