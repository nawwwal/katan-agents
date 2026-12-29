import { paintId, type PaintName } from './paints'

export type P3 = [number, number, number]
export type Solid = ReturnType<typeof createSolid>
export const SOLID_STRIDE = 13

const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const size = (a: P3) => Math.hypot(a[0], a[1], a[2]) || 1

export const createSolid = () => {
  const data: number[] = []
  let place = { x: 0, y: 0, z: 0, c: 1, s: 0, scale: 1 }
  let seed = 0
  let root: readonly [number, number, number, number] = [0, 0, 0, 0]
  const put = ([x, y, z]: P3): P3 => {
    const [lx, ly, lz] = [x * place.scale, y * place.scale, z * place.scale]
    return [place.x + lx * place.c + lz * place.s, place.y + ly, place.z - lx * place.s + lz * place.c]
  }
  const push = (at: P3, normal: P3, u: number, v: number, paint: number) => data.push(...at, ...normal, u, v, paint, ...root)
  const quad = (a: P3, b: P3, c: P3, d: P3, name: PaintName, turned = false) => {
    const [A, B, C, D] = [put(a), put(b), put(c), put(d)]
    const face = cross(sub(C, A), sub(D, B))
    const long = size(face)
    const normal: P3 = [face[0] / long, face[1] / long, face[2] / long]
    const [wide, high] = [Math.max(size(sub(B, A)), size(sub(C, D))), Math.max(size(sub(D, A)), size(sub(C, B)))]
    seed += 0.618
    const [ou, ov] = [(seed * 7.3) % 9, (seed * 3.1) % 9]
    const at = (u: number, v: number): [number, number] => turned ? [ov + v * high, ou + u * wide] : [ou + u * wide, ov + v * high]
    const paint = paintId[name]
    for (const [p, u, v] of [[A, 0, 0], [B, 1, 0], [C, 1, 1], [A, 0, 0], [C, 1, 1], [D, 0, 1]] as Array<[P3, number, number]>) push(p, normal, ...at(u, v), paint)
  }
  const tri = (a: P3, b: P3, c: P3, name: PaintName, turned = false) => quad(a, b, c, c, name, turned)
  const slab = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, name: PaintName, top: PaintName = name) => {
    quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], name, true)
    quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], name, true)
    quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], name, true)
    quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], name, true)
    quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], top)
    quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], name)
  }
  const box = (x: number, y: number, z: number, wide: number, high: number, deep: number, name: PaintName, top?: PaintName) => slab(x - wide / 2, y, z - deep / 2, x + wide / 2, y + high, z + deep / 2, name, top)
  const beam = (from: P3, to: P3, thick: number, name: PaintName) => {
    const along = sub(to, from)
    const long = size(along)
    const d: P3 = [along[0] / long, along[1] / long, along[2] / long]
    const side = cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])
    const sl = size(side)
    const s: P3 = [(side[0] / sl) * thick / 2, (side[1] / sl) * thick / 2, (side[2] / sl) * thick / 2]
    const up = cross(s, d)
    const ring = (o: P3): P3[] => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([p, q]) => [o[0] + s[0] * p + up[0] * q, o[1] + s[1] * p + up[1] * q, o[2] + s[2] * p + up[2] * q])
    const [a, b] = [ring(from), ring(to)]
    for (let i = 0; i < 4; i += 1) quad(a[i], b[i], b[(i + 1) % 4], a[(i + 1) % 4], name)
    quad(b[0], b[3], b[2], b[1], name)
    quad(a[0], a[1], a[2], a[3], name)
  }
  const drum = (x: number, y: number, z: number, radius: number, high: number, name: PaintName, cap: PaintName = name, sides = 8, taper = 1) => {
    const at = (i: number, r: number): [number, number] => [x + Math.cos((i / sides) * Math.PI * 2) * r, z - Math.sin((i / sides) * Math.PI * 2) * r]
    for (let i = 0; i < sides; i += 1) {
      const [a, b, c, d] = [at(i, radius), at(i + 1, radius), at(i + 1, radius * taper), at(i, radius * taper)]
      quad([a[0], y, a[1]], [b[0], y, b[1]], [c[0], y + high, c[1]], [d[0], y + high, d[1]], name, true)
      if (taper > 0.02) tri([d[0], y + high, d[1]], [c[0], y + high, c[1]], [x, y + high, z], cap)
    }
  }
  const wheel = (x: number, y: number, z: number, radius: number, thick: number, name: PaintName, hub: PaintName, sides = 10) => {
    const at = (i: number, r: number): [number, number] => [x + Math.cos((i / sides) * Math.PI * 2) * r, y + Math.sin((i / sides) * Math.PI * 2) * r]
    for (let i = 0; i < sides; i += 1) for (const [r, paint, bulge] of [[radius, name, 0], [radius * 0.5, hub, 0.02]] as const) {
      const [a, b] = [at(i, r), at(i + 1, r)]
      quad([a[0], a[1], z + thick / 2], [a[0], a[1], z - thick / 2], [b[0], b[1], z - thick / 2], [b[0], b[1], z + thick / 2], paint)
      tri([a[0], a[1], z + thick / 2 + bulge], [b[0], b[1], z + thick / 2 + bulge], [x, y, z + thick / 2 + bulge], paint)
      tri([b[0], b[1], z - thick / 2 - bulge], [a[0], a[1], z - thick / 2 - bulge], [x, y, z - thick / 2 - bulge], paint)
    }
  }
  const lump = (x: number, y: number, z: number, wide: number, high: number, deep: number, name: PaintName, turn = 0, rough = 0.2, sides = 6) => {
    let state = Math.abs(Math.sin(x * 12.9 + z * 78.2 + y) * 43758.5)
    const roll = () => { state = (state * 16.807 + 0.37) % 1; return 1 + (state - 0.5) * 2 * rough }
    const ring = (h: number, r: number): P3[] => Array.from({ length: sides }, (_, i) => {
      const angle = turn + (i / sides) * Math.PI * 2
      const k = roll()
      return [x + Math.cos(angle) * wide / 2 * r * k, y + high * h, z - Math.sin(angle) * deep / 2 * r * k]
    })
    const rings = [ring(0, 0.92), ring(0.55, 1), ring(0.9, 0.7)]
    const top: P3 = [x, y + high, z]
    for (let level = 0; level < 2; level += 1) for (let i = 0; i < sides; i += 1) quad(rings[level][i], rings[level][(i + 1) % sides], rings[level + 1][(i + 1) % sides], rings[level + 1][i], name)
    for (let i = 0; i < sides; i += 1) tri(rings[2][i], rings[2][(i + 1) % sides], top, name)
  }
  return {
    quad, tri, slab, box, beam, drum, wheel, lump,
    at: (x: number, y: number, z: number, yaw = 0, scale = 1) => { place = { x, y, z, c: Math.cos(yaw), s: Math.sin(yaw), scale } },
    root: (to: readonly [number, number, number, number] = [0, 0, 0, 0]) => { root = to },
    get count() { return data.length / SOLID_STRIDE },
    finish: () => new Float32Array(data),
  }
}
