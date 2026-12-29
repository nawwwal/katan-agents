import type { Vec } from './space'

export type Mesh = { points: Float32Array; order: Uint32Array; source?: Float32Array }

export const sheet = (across: number, along: number, at: (u: number, v: number) => Vec): Mesh => {
  const points = new Float32Array((across + 1) * (along + 1) * 3)
  const order = new Uint32Array(across * along * 6)
  for (let j = 0; j <= along; j += 1) for (let i = 0; i <= across; i += 1) points.set(at(i / across, j / along), (j * (across + 1) + i) * 3)
  for (let j = 0, k = 0; j < along; j += 1) for (let i = 0; i < across; i += 1, k += 6) {
    const a = j * (across + 1) + i
    order.set([a, a + 1, a + across + 1, a + 1, a + across + 2, a + across + 1], k)
  }
  return { points, order }
}
