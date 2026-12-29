import type { View } from './view'

export type Lane = Array<[number, number]>
export type Spot = { x: number; z: number }

export const TWO = Math.PI * 2
export const wrap = (angle: number) => angle - Math.round(angle / TWO) * TWO
export const hold = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))
const long = (path: Lane) => path.reduce((sum, [x, z], i) => i ? sum + Math.hypot(x - path[i - 1][0], z - path[i - 1][1]) : 0, 0)

export const createTrail = (shut: (x: number, z: number) => boolean, lanes: () => Lane[]) => {
  let path: Lane = []

  const lengthen = (toward: Spot) => {
    const [tail, before] = [path[path.length - 1], path[path.length - 2]]
    const [hx, hz] = [tail[0] - before[0], tail[1] - before[1]]
    const size = Math.hypot(hx, hz) || 1
    const [bx, bz] = [(hx / size) + toward.x * 0.35, (hz / size) + toward.z * 0.35]
    let best: { score: number; lane: Lane } | undefined
    for (const lane of lanes()) for (const way of [lane, [...lane].reverse()]) {
      if (Math.hypot(way[0][0] - tail[0], way[0][1] - tail[1]) > 1) continue
      const [dx, dz] = [way[6][0] - way[0][0], way[6][1] - way[0][1]]
      const score = (dx * bx + dz * bz) / (Math.hypot(dx, dz) || 1) - Number(shut(way[12][0], way[12][1])) * 2
      if ((dx * hx + dz * hz) / size < -0.6 * Math.hypot(dx, dz)) continue
      if (!best || score > best.score) best = { score, lane: way }
    }
    if (best) path = [...path, ...best.lane.slice(1)]
    return Boolean(best)
  }

  const along = (far: number, aside: number) => {
    let left = Math.max(0, far)
    for (let i = 1; i < path.length; i += 1) {
      const [[ax, az], [bx, bz]] = [path[i - 1], path[i]]
      const gap = Math.hypot(bx - ax, bz - az)
      if (left <= gap || i === path.length - 1) {
        const [px, pz] = path[Math.min(path.length - 1, i + 1)]
        const u = Math.min(1, left / (gap || 1))
        const [dx, dz] = [(bx - ax) * (1 - u) + (px === bx && pz === bz ? bx - ax : px - bx) * u, (bz - az) * (1 - u) + (px === bx && pz === bz ? bz - az : pz - bz) * u]
        const size = Math.hypot(dx, dz) || 1
        return { x: ax + (bx - ax) * u - (dz / size) * aside, z: az + (bz - az) * u + (dx / size) * aside, yaw: Math.atan2(-dz, dx) }
      }
      left -= gap
    }
    return { x: 0, z: 0, yaw: 0 }
  }

  const start = (view: View, ahead: number) => {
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
    return long(path.slice(0, best.at + 1))
  }

  const toward = (view: View, ahead: number) => {
    const here = start(view, 0)
    if (here === undefined) return
    while (long(path) < here + ahead && lengthen({ x: -Math.sin(view.yaw), z: -Math.cos(view.yaw) }));
    const far = Math.min(long(path), here + ahead)
    const total = long(path)
    path = [...path].reverse()
    return total - far
  }

  return { lengthen, along, start, toward, total: () => long(path) }
}
