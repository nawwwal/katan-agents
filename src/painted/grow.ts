import type { PlayerColor } from '../game/types'
import { nearness } from './frame'
import shape from './island.json'
import type { Piece } from './pieces'

export const SEATS: PlayerColor[] = ['coral', 'blue', 'amber', 'ivory']
export const GROWN = 9
export const PLOTTED = 0.62
const RAISED = 0.9
const CORNERS = shape.corners as Record<string, number[]>
const BORDERS = shape.borders as Record<string, number[][]>

const luck = (text: string) => {
  let seed = 7
  for (let i = 0; i < text.length; i += 1) seed = Math.imul(seed ^ text.charCodeAt(i), 0x5bd1e995)
  return () => { seed = Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e37 | 0; return ((seed ^ (seed >>> 13)) >>> 0) / 4294967296 }
}
const soft = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u) }
const pop = (t: number) => { const u = Math.max(0, Math.min(1, t)); return 1 + 2.1 * (u - 1) ** 3 + 1.1 * (u - 1) ** 2 }
const onTwos = (t: number) => Math.floor(t * 12) / 12

const evenly = (points: number[][], gap: (y: number) => number) => {
  const steps: Array<{ x: number; y: number; nx: number; ny: number; at: number }> = []
  const long = points.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - points[i][0], y - points[i][1]), 0)
  let [gone, due] = [0, gap(points[0][1]) * 0.5]
  points.slice(1).forEach(([x, y], i) => {
    const [px, py] = points[i]
    const far = Math.hypot(x - px, y - py) || 1
    while (due <= gone + far) {
      const u = (due - gone) / far
      steps.push({ x: px + (x - px) * u, y: py + (y - py) * u, nx: -(y - py) / far, ny: (x - px) / far, at: due / long })
      due += gap(py)
    }
    gone += far
  })
  return steps
}

const bush = (seat: PlayerColor, kind: number, x: number, y: number, wide: number): Piece => ({ kind: 'bloom', row: SEATS.indexOf(seat), column: kind, x, y, wide })

export const lanePieces = (edgeId: string, seat: PlayerColor, age = GROWN, backwards = false, budding = false): Piece[] => {
  const points = backwards ? BORDERS[edgeId].toReversed() : BORDERS[edgeId]
  const near = nearness(points[5]?.[1] ?? points[0][1])
  const front = Math.min(1, soft(age / 0.95) * 1.02)
  if (front <= 0) return []
  const random = luck(`lane/${edgeId}`)
  const hedges = evenly(points, () => 17 * near).flatMap(({ x, y, nx, ny, at }) => [-1, 1].flatMap((side) => {
    const [kind, jog, size] = [[1, 2, 2, 3][Math.floor(random() * 4)], random() - 0.5, 0.86 + random() * 0.4]
    const bloom = pop((onTwos(age) - at * 0.9 - 0.1) / 0.36) * (budding ? 0.52 : 1)
    const wide = (kind === 3 ? 38 : 31) * near * size * bloom
    return bloom > 0.05 ? [bush(seat, kind, x + nx * side * 11.6 * near + jog * 5 * near, y + ny * side * 8 * near + 7 * near, wide)] : []
  }))
  return [{ kind: 'lane', points, thick: 11 * near, front }, ...hedges]
}

const GARDEN = { house: [[-46, -9], [-38, 5], [-22, 11], [-6, 15], [12, 13], [30, 7], [43, -3], [35, -19], [-34, -24]], town: [[-62, -12], [-52, 5], [-33, 12], [-14, 18], [6, 18], [27, 14], [46, 7], [60, -5], [54, -24], [-50, -30], [40, -36]] }

export const homePieces = (vertexId: string, type: 'settlement' | 'city', seat: PlayerColor, age = GROWN): Piece[] => {
  if (age <= 0.17) return type === 'city' ? homePieces(vertexId, 'settlement', seat) : []
  const [x, y] = CORNERS[vertexId]
  const near = nearness(y)
  const art = type === 'city' ? 'town' : 'house'
  const foot = y + 20 * near
  const tall = (type === 'city' ? 108 : 78) * near
  const random = luck(`home/${vertexId}`)
  const garden = GARDEN[art].map(([dx, dy], i) => {
    const size = (30 + random() * 9) * near * pop((onTwos(age) - 0.9 - i * 0.07) / 0.4)
    return bush(seat, Math.floor(random() * 4), x + dx * near, foot + dy * near, Math.max(age > 0.4 ? 12 * near : 0, size))
  })
  const rise = pop((onTwos(age) - (type === 'city' ? 0.02 : 0)) / 0.42)
  const done = soft((onTwos(age) - RAISED) / 0.7)
  const body: Piece[] = [
    ...(done < 1 ? [{ kind: 'cut', art: `frame-${art}`, x, y: foot + 0.1, tall: tall * (type === 'city' ? 1.03 : 1), anchor: 'foot', rise, above: done } as const] : []),
    ...(done > 0 ? [{ kind: 'cut', art: `${art}-${seat}`, x, y: foot + 0.2, tall, anchor: 'foot', below: done } as const] : []),
  ]
  return [{ kind: 'shade', x: x + 5 * near, y: foot - 9 * near, wide: (type === 'city' ? 50 : 38) * near * Math.min(1, rise) }, ...body, ...garden]
}
