import { readHeight, SPAN, WALLS, type Country } from './survey'

type Spot = { x: number; z: number }
const PAD = 70
export const STEEP = 0.62

export const createRoute = (country: Pick<Country, 'heights' | 'walls'>) => {
  const { heights, walls } = country
  const height = (x: number, z: number) => readHeight(heights, x, z)
  const cell = (at: number) => Math.floor((at / SPAN + 0.5) * WALLS)
  const free = (x: number, z: number) => {
    const [i, j] = [cell(x), cell(z)]
    if (i < 1 || j < 1 || i >= WALLS - 1 || j >= WALLS - 1) return false
    for (const [u, v] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) if (walls[(j + v) * WALLS + i + u] & 1) return false
    return height(x, z) > 2.4 && Math.hypot(height(x + 1, z) - height(x - 1, z), height(x, z + 1) - height(x, z - 1)) / 2 < STEEP
  }
  const toll = (x: number, z: number) => walls[cell(z) * WALLS + cell(x)] & 2 ? 1 : 1.55
  const clear = (a: Spot, b: Spot) => {
    const far = Math.hypot(b.x - a.x, b.z - a.z)
    let cost = 0
    for (let d = 0.5; d < far; d += 0.5) {
      const [x, z] = [a.x + ((b.x - a.x) * d) / far, a.z + ((b.z - a.z) * d) / far]
      if (!free(x, z)) return
      cost += toll(x, z) * 0.5
    }
    return cost
  }

  const find = (from: Spot, to: Spot): Spot[] => {
    const [x0, z0] = [Math.min(from.x, to.x) - PAD, Math.min(from.z, to.z) - PAD].map(Math.floor)
    const [wide, deep] = [Math.ceil(Math.abs(from.x - to.x) + PAD * 2), Math.ceil(Math.abs(from.z - to.z) + PAD * 2)]
    const at = (spot: Spot) => Math.round(spot.z - z0) * wide + Math.round(spot.x - x0)
    const spotOf = (id: number): Spot => ({ x: x0 + (id % wide), z: z0 + Math.floor(id / wide) })
    const best = new Float32Array(wide * deep).fill(Infinity)
    const came = new Int32Array(wide * deep).fill(-1)
    const heap: Array<[number, number]> = []
    const push = (rank: number, id: number) => {
      let i = heap.push([rank, id]) - 1
      while (i && heap[(i - 1) >> 1][0] > heap[i][0]) { const up = (i - 1) >> 1; [heap[up], heap[i]] = [heap[i], heap[up]]; i = up }
    }
    const pull = () => {
      const top = heap[0]
      const last = heap.pop()!
      if (heap.length) {
        heap[0] = last
        for (let i = 0; ;) {
          const [l, r] = [i * 2 + 1, i * 2 + 2]
          let low = i
          if (l < heap.length && heap[l][0] < heap[low][0]) low = l
          if (r < heap.length && heap[r][0] < heap[low][0]) low = r
          if (low === i) break
          ;[heap[low], heap[i]] = [heap[i], heap[low]]
          i = low
        }
      }
      return top
    }
    const start = at(from)
    const left = (id: number) => { const { x, z } = spotOf(id); return Math.hypot(x - to.x, z - to.z) }
    best[start] = 0
    push(left(start), start)
    let nearest = start
    while (heap.length) {
      const [rank, id] = pull()
      if (rank > best[id] + left(id) + 1e-3) continue
      if (left(id) < left(nearest)) nearest = id
      if (left(id) < 1.2) break
      const here = spotOf(id)
      for (let dx = -1; dx <= 1; dx += 1) for (let dz = -1; dz <= 1; dz += 1) {
        const [i, j] = [here.x + dx - x0, here.z + dz - z0]
        if ((!dx && !dz) || i < 0 || j < 0 || i >= wide || j >= deep) continue
        const next = j * wide + i
        const cost = best[id] + Math.hypot(dx, dz) * toll(here.x + dx, here.z + dz)
        if (cost >= best[next] - 1e-4 || !free(here.x + dx, here.z + dz)) continue
        best[next] = cost
        came[next] = id
        push(cost + left(next), next)
      }
    }
    const path: Spot[] = []
    for (let id = nearest; id !== -1; id = came[id]) path.push(spotOf(id))
    path.reverse()
    const tight: Spot[] = [from]
    for (let i = 1; i < path.length;) {
      let reach = i
      for (let j = Math.min(path.length - 1, i + 40); j > i; j -= 3) {
        const straight = clear(tight.at(-1)!, path[j])
        if (straight !== undefined && straight <= (best[at(path[j])] - best[at(path[i])]) * 1.03 + 1.6) { reach = j; break }
      }
      tight.push(path[reach])
      i = reach + 1
    }
    return tight.slice(1)
  }
  return { find, free }
}
