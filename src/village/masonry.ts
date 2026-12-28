import * as THREE from 'three'
import { noise2, smooth } from './land'

export const PART = { wall: 0, thatch: 1, timber: 2, glass: 3, brick: 4, painted: 5, flint: 6, iron: 7, cloth: 8, tile: 9, plain: 10, solar: 11, sedge: 12, plate: 13, lamp: 14, leaf: 15, bloom: 16, grain: 17, stack: 18, lean: 19, zinc: 20 } as const
export type Part = keyof typeof PART

export const VARIANTS = { long: 3, small: 3, barn: 2, hall: 2, church: 1 } as const

type Vec = [number, number, number]
type Pair = [number, number]
type Quad = [number, number, number, number]

export class Builder {
  positions: number[] = []
  normals: number[] = []
  parts: number[] = []
  coords: number[] = []
  shade: number[] = []
  panes: number[] = []
  indices: number[] = []
  pane: Quad = [0, 0, 0, 0]
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()]
  private point = new THREE.Vector3()

  push(x = 0, y = 0, z = 0, yaw = 0, pitch = 0, roll = 0) {
    const next = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')).setPosition(x, y, z)
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(next))
    return this
  }

  pop() { this.stack.pop(); return this }

  vertex(p: Vec, n: Vec, part: Part, u: number, v: number, ao = 1) {
    const matrix = this.stack[this.stack.length - 1]
    this.point.set(...p).applyMatrix4(matrix)
    this.positions.push(this.point.x, this.point.y, this.point.z)
    this.point.set(...n).transformDirection(matrix)
    this.normals.push(this.point.x, this.point.y, this.point.z)
    this.parts.push(PART[part])
    this.coords.push(u, v)
    this.shade.push(ao)
    this.panes.push(...this.pane)
    return this.positions.length / 3 - 1
  }

  face(points: Vec[], part: Part, uvs: Pair[], ao: number[] = []) {
    const n: Vec = [0, 0, 0]
    for (let index = 0; index < points.length; index += 1) {
      const a = points[index]
      const c = points[(index + 1) % points.length]
      n[0] += (a[1] - c[1]) * (a[2] + c[2])
      n[1] += (a[2] - c[2]) * (a[0] + c[0])
      n[2] += (a[0] - c[0]) * (a[1] + c[1])
    }
    const length = Math.hypot(...n)
    if (length < 1e-7) return
    n[0] /= length; n[1] /= length; n[2] /= length
    const slots = points.map((point, index) => this.vertex(point, n, part, uvs[index][0], uvs[index][1], ao[index] ?? 1))
    for (let index = 1; index < slots.length - 1; index += 1) {
      const a = points[0]
      const c = points[index]
      const d = points[index + 1]
      const x = (c[1] - a[1]) * (d[2] - a[2]) - (c[2] - a[2]) * (d[1] - a[1])
      const y = (c[2] - a[2]) * (d[0] - a[0]) - (c[0] - a[0]) * (d[2] - a[2])
      const z = (c[0] - a[0]) * (d[1] - a[1]) - (c[1] - a[1]) * (d[0] - a[0])
      if (Math.hypot(x, y, z) > 1e-7) this.indices.push(slots[0], slots[index], slots[index + 1])
    }
  }

  quad(a: Vec, b: Vec, c: Vec, d: Vec, part: Part, uv: Quad = [0, 0, 1, 1], ao: Quad = [1, 1, 1, 1]) {
    this.face([a, b, c, d], part, [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]], ao)
  }

  loft(rows: Vec[][], part: Part, uv: (i: number, j: number) => Pair, ao: (i: number, j: number) => number, closed = false) {
    const count = rows[0].length
    const sums = rows.map((row) => row.map(() => new THREE.Vector3()))
    const span = closed ? count : count - 1
    const a = new THREE.Vector3()
    const c = new THREE.Vector3()
    const d = new THREE.Vector3()
    const faces: Array<[Pair, Pair, Pair]> = []
    for (let j = 0; j < rows.length - 1; j += 1) for (let i = 0; i < span; i += 1) {
      const w = (i + 1) % count
      faces.push([[i, j], [i, j + 1], [w, j]], [[w, j], [i, j + 1], [w, j + 1]])
    }
    const kept = faces.filter((face) => {
      a.set(...rows[face[0][1]][face[0][0]])
      c.set(...rows[face[1][1]][face[1][0]]).sub(a)
      d.set(...rows[face[2][1]][face[2][0]]).sub(a)
      c.cross(d)
      if (c.length() < 1e-7) return false
      for (const [i, j] of face) sums[j][i].add(c)
      return true
    })
    const slots = rows.map((row, j) => row.map((point, i) => {
      const n = sums[j][i].lengthSq() > 0 ? sums[j][i].normalize() : a.set(0, 1, 0)
      const [u, v] = uv(i, j)
      return this.vertex(point, [n.x, n.y, n.z], part, u, v, ao(i, j))
    }))
    for (const face of kept) this.indices.push(...face.map(([i, j]) => slots[j][i]))
  }

  box(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, part: Part, taper = 0, bottom = false) {
    const x = sx / 2
    const y = sy / 2
    const z = sz / 2
    const tx = x - taper
    const tz = z - taper
    const b0 = cy - y
    const t0 = cy + y
    this.quad([cx - x, b0, cz + z], [cx + x, b0, cz + z], [cx + tx, t0, cz + tz], [cx - tx, t0, cz + tz], part, [cx - x, b0, cx + x, t0], [0.8, 0.8, 1, 1])
    this.quad([cx + x, b0, cz - z], [cx - x, b0, cz - z], [cx - tx, t0, cz - tz], [cx + tx, t0, cz - tz], part, [cx - x, b0, cx + x, t0], [0.8, 0.8, 1, 1])
    this.quad([cx + x, b0, cz + z], [cx + x, b0, cz - z], [cx + tx, t0, cz - tz], [cx + tx, t0, cz + tz], part, [cz - z, b0, cz + z, t0], [0.8, 0.8, 1, 1])
    this.quad([cx - x, b0, cz - z], [cx - x, b0, cz + z], [cx - tx, t0, cz + tz], [cx - tx, t0, cz - tz], part, [cz - z, b0, cz + z, t0], [0.8, 0.8, 1, 1])
    this.quad([cx - tx, t0, cz + tz], [cx + tx, t0, cz + tz], [cx + tx, t0, cz - tz], [cx - tx, t0, cz - tz], part, [cx - x, cz - z, cx + x, cz + z])
    if (bottom) this.quad([cx - x, b0, cz - z], [cx + x, b0, cz - z], [cx + x, b0, cz + z], [cx - x, b0, cz + z], part, [cx - x, cz - z, cx + x, cz + z], [0.6, 0.6, 0.6, 0.6])
  }

  beam(from: Vec, to: Vec, width: number, height: number, part: Part) {
    const dx = to[0] - from[0]
    const dy = to[1] - from[1]
    const dz = to[2] - from[2]
    const flat = Math.hypot(dx, dz)
    const length = Math.hypot(flat, dy)
    this.push((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2, Math.atan2(dx, dz), -Math.atan2(dy, flat))
    this.box(0, 0, 0, width, height, length, part, 0, true)
    this.pop()
  }

  tube(cx: number, cz: number, y0: number, y1: number, r0: number, r1: number, sides: number, part: Part, cap = true) {
    const ring = (y: number, r: number) => Array.from({ length: sides }, (_, i): Vec => {
      const angle = (i / sides) * Math.PI * 2 + Math.PI / sides
      return [cx + Math.sin(angle) * r, y, cz + Math.cos(angle) * r]
    })
    const low = ring(y0, r0)
    const high = ring(y1, r1)
    for (let i = 0; i < sides; i += 1) {
      const w = (i + 1) % sides
      const u0 = (i / sides) * Math.PI * 2 * r0
      const u1 = ((i + 1) / sides) * Math.PI * 2 * r0
      this.face([low[i], low[w], high[w], high[i]], part, [[u0, y0], [u1, y0], [u1, y1], [u0, y1]])
    }
    if (cap && r1 > 0.01) this.face(high, part === 'brick' ? 'iron' : part, high.map((p): Pair => [p[0], p[2]]))
  }

  build() {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3))
    geometry.setAttribute('aPart', new THREE.Float32BufferAttribute(this.parts, 1))
    geometry.setAttribute('aCoord', new THREE.Float32BufferAttribute(this.coords, 2))
    geometry.setAttribute('aShade', new THREE.Float32BufferAttribute(this.shade, 1))
    geometry.setAttribute('aPane', new THREE.Float32BufferAttribute(this.panes, 4))
    geometry.setIndex(this.indices)
    return geometry
  }
}

type Opening = { at: number; width: number; base: number; top: number; kind: 'window' | 'door' | 'gable' | 'french'; rise?: number }
type Eyebrow = { at: number; side: 1 | -1; width: number; lift: number }

type Roofed = {
  length: number
  width: number
  eaves: number
  pitch: number
  hips: [number, number]
  thickness: number
  overhang: number
  eyebrows: Eyebrow[]
  seed: number
  roof?: Part
}

type Block = Roofed & {
  front?: Opening[]
  back?: Opening[]
  left?: Opening[]
  right?: Opening[]
  chimneys?: Array<{ at: number; height: number; heavy: number }>
  solar?: { at: number; panels: number }
  gutter?: boolean
  clad?: number
  body?: Part
  hood?: number
  ends?: End[]
  outshot?: Outshot
}

type End = { side: 'left' | 'right'; pipe?: number; butt?: number; logs?: Pair; bin?: number; rose?: [number, number, number]; breast?: number }
type Outshot = { x: number; length: number; depth: number; high: number; low: number; roof: Part; back: Opening[] }

const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)

export const roofline = (spec: Roofed) => {
  const slope = Math.tan((spec.pitch * Math.PI) / 180)
  const halfW = spec.width / 2 + spec.overhang
  const halfL = spec.length / 2 + spec.overhang
  const ridge = spec.eaves + halfW * slope + 0.12
  const rise = ridge - spec.eaves
  const hard = spec.roof === 'tile'
  return (x: number, z: number) => {
    const main = hard ? ridge - Math.abs(z) * slope : ridge - Math.sqrt(z * z + 0.12) * slope + 0.346 * slope
    const end = x < 0 ? spec.hips[0] : spec.hips[1]
    const hip = spec.eaves + rise * end + (halfL - Math.abs(x)) * 1.75
    let y = end >= 1 ? main : smin(main, hip, 0.9)
    if (hard) return y
    const crest = smooth(spec.eaves + rise * 0.4, ridge, y)
    y -= (0.17 * (1 - (x / halfL) ** 2) + (noise2(x * 0.75 + spec.seed * 3, 0.5) - 0.5) * 0.13) * crest
    y += (noise2(x * 0.62 + spec.seed, z * 0.62) - 0.5) * 0.09 + (noise2(x * 2.1, z * 2.1 + spec.seed) - 0.5) * 0.03
    y -= 0.13 * smooth(halfL - 0.4, halfL, Math.abs(x)) ** 2
    for (const brow of spec.eyebrows) {
      if (Math.sign(z || 1) !== brow.side) continue
      const across = (x - brow.at) / brow.width
      const crown = spec.eaves + brow.lift - across * across * brow.lift * 1.5 + (halfW - Math.abs(z)) * 0.42
      y = smax(y, crown, 0.55)
    }
    return y
  }
}

const PLINTH = 0.45
const PROUD = 0.06
const DEEP = -0.17
const FOOT = -1.5

const headOf = (hole: Opening, u: number) => hole.rise ? hole.top + hole.rise * Math.max(0, 1 - Math.abs(u - hole.at) / (hole.width / 2)) : hole.top

type Run = { width: number; top: (u: number) => number; holes: Opening[]; rows: number[]; seed: number; shift: number; clad: number; body?: Part; pipes?: number[]; hood?: number }

const wallRun = (b: Builder, run: Run) => {
  const { width, top, holes, rows, seed, shift, clad, body = 'wall', pipes = [], hood } = run
  const cuts: number[] = [0, width, width / 2, ...pipes]
  if (hood !== undefined) cuts.push(hood - 0.95, hood + 0.95)
  const stain = (u: number, y: number) => {
    let wet = 0
    for (const hole of holes) if (hole.kind === 'window' && Math.abs(u - hole.at) <= hole.width / 2 + 0.06 && y <= hole.base + 0.01) wet = Math.max(wet, 1 - (hole.base - y) / 1.3)
    for (const pipe of pipes) if (Math.abs(u - pipe) < 0.3) wet = Math.max(wet, 0.85)
    return wet
  }
  const hooded = (u: number, y: number) => (hood !== undefined && Math.abs(u - hood) <= 0.96 ? smooth(1.0, 2.25, y) * (1 - smooth(2.5, 2.9, y)) : 0)
  for (const hole of holes) {
    cuts.push(hole.at - hole.width / 2, hole.at + hole.width / 2)
    if (hole.rise) cuts.push(hole.at)
  }
  for (let u = 0.55; u < width - 0.1; u += 0.55) if (cuts.every((cut) => Math.abs(cut - u) > 0.1)) cuts.push(u)
  const columns = [...new Set(cuts)].sort((left, right) => left - right).filter((value, index, all) => index === 0 || value - all[index - 1] > 0.005)
  const bulge = (u: number, y: number) => {
    let hold = smooth(0, 0.6, u) * smooth(0, 0.6, width - u)
    for (const hole of holes) {
      const dx = Math.max(Math.abs(u - hole.at) - hole.width / 2, 0)
      const dy = Math.max(hole.base - y, y - headOf(hole, u), 0)
      hold *= smooth(0.02, 0.4, Math.hypot(dx, dy))
    }
    return ((noise2(u * 0.9 + seed, y * 1.1 + seed) - 0.5) * 0.055 + (noise2(u * 2.6, y * 2.6 + seed) - 0.5) * 0.012) * hold
  }
  const normalAt = (u: number, y: number): Vec => {
    const e = 0.05
    const gx = (bulge(u + e, y) - bulge(u - e, y)) / (2 * e)
    const gy = (bulge(u, y + e) - bulge(u, y - e)) / (2 * e)
    const length = Math.hypot(gx, gy, 1)
    return [-gx / length, -gy / length, 1 / length]
  }
  const shadeAt = (u: number, y: number) => (0.76 + 0.24 * smooth(0, 0.8, y)) * (0.62 + 0.38 * smooth(0, 0.6, top(u) - y))
  for (let index = 0; index < columns.length - 1; index += 1) {
    const u0 = columns[index]
    const u1 = columns[index + 1]
    const mid = (u0 + u1) / 2
    const here = holes.filter((hole) => Math.abs(mid - hole.at) < hole.width / 2).sort((left, right) => left.base - right.base)
    const spans: Array<[(u: number) => number, (u: number) => number]> = []
    let floor: (u: number) => number = () => FOOT
    for (const hole of here) {
      const under = floor
      spans.push([under, () => hole.base])
      floor = (u) => headOf(hole, u)
    }
    const last = floor
    const near = (u: number) => Math.max(last(u), top(u) - 0.45)
    spans.push([last, near], [near, (u) => Math.max(last(u), top(u))])
    for (const [lo, hi] of spans) {
      const lo0 = lo(u0)
      const lo1 = lo(u1)
      const hi0 = Math.max(lo0, hi(u0))
      const hi1 = Math.max(lo1, hi(u1))
      for (let row = 0; row < rows.length - 1; row += 1) {
        const a = Math.min(hi0, Math.max(lo0, rows[row]))
        const c = Math.min(hi1, Math.max(lo1, rows[row]))
        const d = Math.min(hi0, Math.max(lo0, rows[row + 1]))
        const e = Math.min(hi1, Math.max(lo1, rows[row + 1]))
        if (d - a < 0.001 && e - c < 0.001) continue
        const base = rows[row + 1] <= PLINTH + 0.001
        const part: Part = base ? 'flint' : rows[row] >= clad - 0.001 ? 'timber' : body
        const vertex = (u: number, y: number) => {
          const x = base ? (u <= 0 ? -PROUD : u >= width ? width + PROUD : u) : u
          const z = bulge(u, y) + (base ? PROUD : 0)
          b.pane = [Math.max(0, top(u) - y), stain(u, y), hooded(u, y), 1 + Math.max(0, Math.min(u, width - u))]
          const slot = b.vertex([x, y, z], normalAt(u, y), part, x + shift, y, shadeAt(u, y))
          b.pane = [0, 0, 0, 0]
          return slot
        }
        const i0 = vertex(u0, a)
        const i1 = vertex(u1, c)
        const i2 = vertex(u1, e)
        const i3 = vertex(u0, d)
        if (e - c >= 0.001) b.indices.push(i0, i1, i2)
        if (d - a >= 0.001) b.indices.push(i0, i2, i3)
      }
    }
    if (!here.some((hole) => hole.base < PLINTH)) {
      const left = u0 <= 0 ? -PROUD : u0
      const right = u1 >= width ? width + PROUD : u1
      b.quad([left, PLINTH, PROUD + bulge(u0, PLINTH)], [right, PLINTH, PROUD + bulge(u1, PLINTH)], [u1, PLINTH, bulge(u1, PLINTH)], [u0, PLINTH, bulge(u0, PLINTH)], 'flint', [u0 + shift, 0, u1 + shift, PROUD])
    }
    for (const hole of here) {
      const a = headOf(hole, u0)
      const c = headOf(hole, u1)
      const zf = a < PLINTH ? PROUD : 0
      b.quad([u0, a, DEEP], [u1, c, DEEP], [u1, c, zf], [u0, a, zf], body, [u0 + shift, a, u1 + shift, a + 0.2], [0.55, 0.55, 0.75, 0.75])
      if (hole.base > FOOT) b.quad([u0, hole.base, zf], [u1, hole.base, zf], [u1, hole.base, DEEP], [u0, hole.base, DEEP], body, [u0 + shift, hole.base, u1 + shift, hole.base + 0.2], [0.8, 0.8, 0.6, 0.6])
    }
  }
  for (const hole of holes) for (const [u, side] of [[hole.at - hole.width / 2, 1], [hole.at + hole.width / 2, -1]] as const) {
    const head = headOf(hole, u)
    const marks = [hole.base, ...rows.filter((y) => y > hole.base + 0.001 && y < head - 0.001), head]
    for (let row = 0; row < marks.length - 1; row += 1) {
      const y0 = marks[row]
      const y1 = marks[row + 1]
      const z = y1 <= PLINTH + 0.001 ? PROUD : 0
      const part: Part = y1 <= PLINTH + 0.001 ? 'flint' : body
      if (side > 0) b.quad([u, y0, z], [u, y0, DEEP], [u, y1, DEEP], [u, y1, z], part, [0, y0, 0.2, y1], [0.8, 0.55, 0.55, 0.8])
      else b.quad([u, y0, DEEP], [u, y0, z], [u, y1, z], [u, y1, DEEP], part, [0, y0, 0.2, y1], [0.55, 0.8, 0.8, 0.55])
    }
  }
}

const slab = (b: Builder, x0: number, x1: number, y0: number, y1: number, z: number, part: Part, ao = 1) =>
  b.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], part, [x0, y0, x1, y1], [ao, ao, ao, ao])

const surround = (b: Builder, l: number, r: number, base: number, head: number, wide: number, zf: number, zb: number, part: Part = 'painted') => {
  const outer: Vec[] = [[l - 0.008, base - 0.008, zf], [r + 0.008, base - 0.008, zf], [r + 0.008, head + 0.008, zf], [l - 0.008, head + 0.008, zf]]
  const inner: Vec[] = [[l + wide, base + wide, zf], [r - wide, base + wide, zf], [r - wide, head - wide, zf], [l + wide, head - wide, zf]]
  for (let i = 0; i < 4; i += 1) {
    const w = (i + 1) % 4
    const pts: Vec[] = [outer[i], outer[w], inner[w], inner[i]]
    b.face(pts, part, pts.map((p): Pair => [p[0], p[1]]))
    const lip: Vec[] = [inner[i], inner[w], [inner[w][0], inner[w][1], zb], [inner[i][0], inner[i][1], zb]]
    b.face(lip, part, lip.map((p): Pair => [p[0], p[1]]), [0.75, 0.75, 0.75, 0.75])
  }
}

const glaze = (b: Builder, at: number, l: number, r: number, base: number, head: number, z: number, id: number, peak = head) => {
  const half = (r - l) / 2
  b.pane = [half, peak - base, id, 0]
  const points: Vec[] = peak > head ? [[l, base, z], [r, base, z], [r, head, z], [at, peak, z], [l, head, z]] : [[l, base, z], [r, base, z], [r, head, z], [l, head, z]]
  b.face(points, 'glass', points.map((p): Pair => [p[0] - at, p[1] - base]))
  b.pane = [0, 0, 0, 0]
}

const bar = (b: Builder, x0: number, x1: number, y0: number, y1: number, z: number) => {
  slab(b, x0, x1, y0, y1, z, 'painted')
  const d = z - 0.035
  if (x1 - x0 < y1 - y0) {
    b.quad([x0, y0, d], [x0, y0, z], [x0, y1, z], [x0, y1, d], 'painted')
    b.quad([x1, y0, z], [x1, y0, d], [x1, y1, d], [x1, y1, z], 'painted')
  } else {
    b.quad([x0, y1, z], [x1, y1, z], [x1, y1, d], [x0, y1, d], 'painted')
    b.quad([x0, y0, d], [x1, y0, d], [x1, y0, z], [x0, y0, z], 'painted')
  }
}

const sill = (b: Builder, l: number, r: number, y: number) => {
  const x0 = l - 0.08
  const x1 = r + 0.08
  const back = DEEP + 0.07
  b.quad([x0, y + 0.012, 0.11], [x1, y + 0.012, 0.11], [x1, y + 0.05, back], [x0, y + 0.05, back], 'plain', [x0, 0, x1, 0.2])
  b.quad([x0, y - 0.06, 0.11], [x1, y - 0.06, 0.11], [x1, y + 0.012, 0.11], [x0, y + 0.012, 0.11], 'plain', [x0, 0, x1, 0.07])
  b.quad([x0, y - 0.06, -0.02], [x1, y - 0.06, -0.02], [x1, y - 0.06, 0.11], [x0, y - 0.06, 0.11], 'plain', [x0, 0, x1, 0.1], [0.5, 0.5, 0.5, 0.5])
  for (const [x, side] of [[x0, -1], [x1, 1]]) {
    const pts: Vec[] = [[x, y - 0.06, -0.02], [x, y - 0.06, 0.11], [x, y + 0.012, 0.11], [x, y + 0.05, back]]
    if (side > 0) pts.reverse()
    b.face(pts, 'plain', pts.map((p): Pair => [p[2], p[1]]))
  }
}

const joinery = (b: Builder, hole: Opening, seed: number) => {
  const l = hole.at - hole.width / 2
  const r = hole.at + hole.width / 2
  const id = (seed * 13.7 + hole.at * 0.93 + hole.base * 2.1) % 1
  if (hole.kind === 'door') {
    slab(b, l, r, hole.base, hole.top, DEEP + 0.025, 'cloth', 0.85)
    surround(b, l, r, hole.base, hole.top, 0.075, DEEP + 0.085, DEEP + 0.025)
    glaze(b, hole.at, hole.at - 0.17, hole.at + 0.17, 1.42, 1.86, DEEP + 0.04, id)
    for (const [y0, y1] of [[0.28, 0.82], [0.96, 1.28]]) surround(b, l + 0.17, r - 0.17, y0, y1, 0.045, DEEP + 0.045, DEEP + 0.025, 'cloth')
    b.box(r - 0.19, 1.05, DEEP + 0.07, 0.05, 0.16, 0.06, 'iron')
    b.box(hole.at, (FOOT + 0.09) / 2, 0.21, hole.width + 0.34, 0.09 - FOOT, 0.7, 'flint')
    b.box(hole.at, hole.top + 0.1, 0.012, hole.width + 0.3, 0.17, 0.06, 'plain', 0, true)
    return
  }
  const gable = hole.kind === 'gable'
  const french = hole.kind === 'french'
  const zf = DEEP + 0.07
  const wide = gable || french ? 0.075 : 0.065
  const peak = hole.top + (hole.rise ?? 0)
  const panes = gable ? Math.max(3, Math.round(hole.width / 0.85)) : Math.max(1, Math.round(hole.width / 0.55))
  if (gable) {
    const head = hole.top
    const outer: Vec[] = [[l - 0.008, hole.base - 0.008, zf], [r + 0.008, hole.base - 0.008, zf], [r + 0.008, head + 0.008, zf], [hole.at, peak + 0.008, zf], [l - 0.008, head + 0.008, zf]]
    const inner: Vec[] = [[l + wide, hole.base + wide, zf], [r - wide, hole.base + wide, zf], [r - wide, head - wide * 0.4, zf], [hole.at, peak - wide * 1.4, zf], [l + wide, head - wide * 0.4, zf]]
    for (let i = 0; i < 5; i += 1) {
      const w = (i + 1) % 5
      const pts: Vec[] = [outer[i], outer[w], inner[w], inner[i]]
      b.face(pts, 'painted', pts.map((p): Pair => [p[0], p[1]]))
      const lip: Vec[] = [inner[i], inner[w], [inner[w][0], inner[w][1], DEEP], [inner[i][0], inner[i][1], DEEP]]
      b.face(lip, 'painted', lip.map((p): Pair => [p[0], p[1]]), [0.75, 0.75, 0.75, 0.75])
    }
    glaze(b, hole.at, l + wide, r - wide, hole.base + wide, head - wide * 0.4, DEEP + 0.02, id, peak - wide * 1.4)
  } else {
    surround(b, l, r, hole.base, hole.top, wide, zf, DEEP)
    glaze(b, hole.at, l + wide, r - wide, hole.base + wide, hole.top - wide, DEEP + 0.02, id)
  }
  for (let index = 1; index < panes; index += 1) {
    const x = l + (hole.width * index) / panes
    bar(b, x - 0.025, x + 0.025, hole.base + wide, headOf(hole, x) - 0.06, zf - 0.008)
  }
  const transom = gable ? Math.min(hole.top, hole.base + 2.3) : hole.base + (hole.top - hole.base) * (french ? 0.8 : 0.66)
  if (hole.top - hole.base > 0.7) bar(b, l + wide, r - wide, transom - 0.025, transom + 0.025, zf - 0.016)
  if (french) b.box(hole.at, hole.base - 0.03, 0.02, hole.width + 0.12, 0.085, 0.3, 'plain')
  else sill(b, l, r, hole.base)
  if (!gable) b.box(hole.at, hole.top + 0.095, 0.004, hole.width + 0.2, 0.16, 0.052, 'plain', 0, true)
}

const shutters = (b: Builder, hole: Opening, holes: Opening[], width: number, hood: number | undefined, far: boolean) => {
  if (hole.kind !== 'window' || hole.width > 2) return
  const wide = Math.min(0.42, hole.width * 0.45)
  for (const side of [-1, 1]) {
    const inner = hole.at + side * (hole.width / 2 + 0.09)
    const outer = inner + side * wide
    const l = Math.min(inner, outer)
    const r = Math.max(inner, outer)
    if (l < 0.12 || r > width - 0.12) continue
    if (hood !== undefined && r > hood - 1.05 && l < hood + 1.05 && hole.base < 2.6) continue
    if (holes.some((other) => other !== hole && r > other.at - other.width / 2 - 0.06 && l < other.at + other.width / 2 + 0.06 && hole.top > other.base && hole.base < other.top)) continue
    if (far) {
      slab(b, l, r, hole.base, hole.top, 0.1, 'cloth')
      continue
    }
    b.box((l + r) / 2, (hole.base + hole.top) / 2, 0.045, r - l, hole.top - hole.base, 0.045, 'cloth', 0, true)
    for (const y of [hole.base + 0.16, hole.top - 0.16]) slab(b, l + 0.02, r - 0.02, y - 0.035, y + 0.035, 0.074, 'cloth', 0.75)
  }
}

const windowBox = (b: Builder, hole: Opening, hood: number | undefined) => {
  if (hole.kind !== 'window' || hole.width > 2.4 || hole.base > 1.4) return
  if (hood !== undefined && Math.abs(hole.at - hood) < 1.05 + hole.width / 2) return
  const y = hole.base - 0.17
  b.box(hole.at, y, 0.12, hole.width + 0.04, 0.17, 0.17, 'cloth', 0, true)
  const count = Math.max(3, Math.round(hole.width / 0.16))
  const top = y + 0.08
  const any = (seed: number) => noise2(seed * 7.13 + hole.at * 3.7, seed * 3.31 + hole.base * 5.9)
  for (let index = 0; index < count; index += 1) {
    const x = hole.at - hole.width / 2 + ((index + 0.5) * hole.width) / count
    for (let leaf = 0; leaf < 6; leaf += 1) {
      const seed = index * 11 + leaf * 1.7
      const turn = (leaf / 6 + any(seed) * 0.5) * Math.PI * 2
      const long = 0.055 + any(seed + 40) * 0.05
      const cx = x + Math.cos(turn) * 0.045
      const cy = top + (leaf % 3) * 0.045 + (any(seed + 80) - 0.4) * 0.05
      const cz = 0.13 + (leaf % 3 === 0 ? 0.075 : 0.03)
      const lx = Math.cos(turn) * long
      const ly = Math.abs(Math.sin(turn)) * long * (leaf % 3 === 0 ? -0.8 : 1)
      b.quad([cx - lx * 0.3, cy - ly * 0.3, cz], [cx - ly * 0.34, cy + lx * 0.34, cz + 0.028], [cx + lx, cy + ly, cz + 0.035], [cx + ly * 0.34, cy - lx * 0.34, cz + 0.006], 'leaf', [cx, cy, cx + long, cy + long], [0.7, 0.95, 1.1, 0.9])
    }
    for (let bloom = 0; bloom < 2; bloom += 1) {
      const seed = index * 5.3 + bloom * 2.9 + 200
      const size = 0.026 + any(seed) * 0.022
      const fx = x + (any(seed + 20) - 0.5) * 0.16
      const fy = top + 0.03 + any(seed + 60) * 0.13
      const fz = 0.21 + any(seed + 90) * 0.03
      const ring = Array.from({ length: 5 }, (_, i): Vec => [fx + Math.cos((i / 5) * Math.PI * 2 + seed) * size, fy + Math.sin((i / 5) * Math.PI * 2 + seed) * size, fz])
      for (let i = 0; i < 5; i += 1) b.face([ring[i], ring[(i + 1) % 5], [fx, fy, fz + size * 0.55]], 'bloom', [[fx, fy], [fx + size, fy], [fx, fy + size]])
    }
  }
}

const stub = (b: Builder, hole: Opening, z: number) => {
  const l = hole.at - hole.width / 2
  const r = hole.at + hole.width / 2
  const points = (grow: number, depth: number): Vec[] => {
    const pts: Vec[] = [[l - grow, hole.base - grow, depth], [r + grow, hole.base - grow, depth], [r + grow, hole.top + grow, depth]]
    if (hole.rise) pts.push([hole.at, hole.top + hole.rise + grow, depth])
    pts.push([l - grow, hole.top + grow, depth])
    return pts
  }
  const frame = points(0.08, z)
  b.face(frame, 'painted', frame.map((p): Pair => [p[0], p[1]]))
  const inner = points(-0.04, z + 0.03)
  if (hole.kind === 'door') return b.face(inner, 'cloth', inner.map((p): Pair => [p[0], p[1]]))
  b.pane = [hole.width / 2, hole.top - hole.base + (hole.rise ?? 0), 0.5, 0]
  b.face(inner, 'glass', inner.map((p): Pair => [p[0] - hole.at, p[1] - hole.base]))
  b.pane = [0, 0, 0, 0]
}

const perimeter = (nx: number, nz: number) => {
  const loop: Pair[] = []
  for (let i = 0; i < nx; i += 1) loop.push([i, nz])
  for (let j = nz; j > 0; j -= 1) loop.push([nx, j])
  for (let i = nx; i > 0; i -= 1) loop.push([i, 0])
  for (let j = 0; j < nz; j += 1) loop.push([0, j])
  return loop
}

const thatch = (b: Builder, spec: Block, far: boolean) => {
  const surface = roofline(spec)
  const halfW = spec.width / 2 + spec.overhang
  const halfL = spec.length / 2 + spec.overhang
  const t = spec.thickness
  const nx = far ? 6 + spec.eyebrows.length * 5 : Math.max(10, Math.round((halfL * 2) / (halfL > 7 ? 0.7 : 0.4)))
  const nz = far ? 6 : Math.max(8, Math.round((halfW * 2) / (halfL > 7 ? 0.55 : 0.38) / 2) * 2)
  const at = (i: number, j: number): Pair => {
    const s = (i / nx) * 2 - 1
    const q = (j / nz) * 2 - 1
    const corner = Math.max(0, Math.abs(s) - 0.72) * Math.max(0, Math.abs(q) - 0.6) * 0.5
    const ragged = far ? 0 : (noise2(i * 0.9 + spec.seed, j * 0.9) - 0.5) * 0.05
    return [s * halfL * (1 - corner * 0.3) + (Math.abs(s) === 1 ? ragged : 0), q * halfW * (1 - corner * 0.45) + (Math.abs(q) === 1 ? ragged : 0)]
  }
  const slopeAt = (z: number) => (halfW - Math.abs(z)) / Math.cos((spec.pitch * Math.PI) / 180)
  const grid = Array.from({ length: nz + 1 }, (_, j) => Array.from({ length: nx + 1 }, (__, i): Vec => {
    const [x, z] = at(i, j)
    return [x, surface(x, z), z]
  }))
  b.loft(grid, 'thatch', (i, j) => [grid[j][i][0], slopeAt(grid[j][i][2])], () => 1)
  const loop = perimeter(nx, nz)
  const rim = (grow: number, drop: number, inner = false) => loop.map(([i, j]): Vec => {
    let [x, z] = at(i, j)
    if (inner) {
      x = Math.max(-spec.length / 2 + 0.06, Math.min(spec.length / 2 - 0.06, x))
      z = Math.max(-spec.width / 2 + 0.06, Math.min(spec.width / 2 - 0.06, z))
      return [x, surface(x, z) - drop, z]
    }
    const ox = i === 0 ? -1 : i === nx ? 1 : 0
    const oz = j === 0 ? -1 : j === nz ? 1 : 0
    return [x + ox * grow, surface(x, z) - drop, z + oz * grow]
  })
  let run = 0
  const along = loop.map(([i, j], index) => {
    if (index > 0) {
      const [px, pz] = at(...loop[index - 1])
      const [x, z] = at(i, j)
      run += Math.hypot(x - px, z - pz)
    }
    return run
  })
  const band = (upper: Vec[], lower: Vec[], ao: [number, number], v: [number, number]) =>
    b.loft([upper, lower], 'thatch', (i, j) => [along[i], v[j]], (_, j) => ao[j], true)
  if (far) {
    band(rim(0, 0), rim(0.04, t), [0.85, 0.5], [0, t])
    band(rim(0.04, t), rim(0, t * 0.9, true), [0.4, 0.3], [t, t + 0.5])
    return
  }
  band(rim(0, 0), rim(0.075, t * 0.24), [1, 0.95], [0, 0.12])
  band(rim(0.075, t * 0.24), rim(0.01, t * 0.96), [0.82, 0.6], [0.12, 0.45])
  band(rim(0.01, t * 0.96), rim(-0.09, t * 1.04), [0.55, 0.42], [0.45, 0.55])
  band(rim(-0.09, t * 1.04), rim(0, t * 0.92, true), [0.38, 0.28], [0.55, 1.0])
}

const ridgeRoll = (b: Builder, spec: Block, far: boolean) => {
  const surface = roofline(spec)
  const halfL = spec.length / 2 + spec.overhang
  const from = -halfL + 0.12 + (1 - spec.hips[0]) * 2.4
  const to = halfL - 0.12 - (1 - spec.hips[1]) * 2.4
  const steps = far ? 6 : Math.max(12, Math.round((to - from) / (halfL > 7 ? 0.28 : 0.19)))
  const profile = far ? [-1, -0.45, 0, 0.45, 1] : [-1.04, -1, -0.62, -0.3, 0, 0.3, 0.62, 1, 1.04]
  const lifts = far ? [0, 0.12, 0.2, 0.12, 0] : [-0.04, 0.09, 0.13, 0.17, 0.22, 0.17, 0.13, 0.09, -0.04]
  const rows = profile.map((p, j) => Array.from({ length: steps + 1 }, (_, i): Vec => {
    const x = from + ((to - from) * i) / steps
    const tooth = Math.abs(((x - from) / 0.56) % 1 - 0.5) * 2
    const reach = far ? 0.85 : 0.72 + 0.3 * tooth
    const z = p * (Math.abs(p) > 0.8 ? reach : 0.86)
    const taper = 0.6 + 0.4 * Math.min(1, Math.min(x - from, to - x) / 0.5)
    return [x, surface(x, z) + lifts[j] * taper, z]
  }))
  b.loft(rows, 'sedge', (i, j) => [rows[j][i][0], rows[j][i][2]], (_, j) => Math.abs(profile[j]) > 1 ? 0.45 : 1)
  if (far) return
  const spar = (x0: number, z0: number, x1: number, z1: number, lift: number) => {
    const p = (x: number, z: number): Vec => [x, surface(x, z) + lift, z]
    const xm = (x0 + x1) / 2
    const zm = (z0 + z1) / 2
    for (const [a, c] of [[p(x0, z0), p(xm, zm)], [p(xm, zm), p(x1, z1)]]) {
      const dx = c[0] - a[0]
      const dz = c[2] - a[2]
      const length = Math.hypot(dx, dz) || 1
      const sx = (-dz / length) * 0.017
      const sz = (dx / length) * 0.017
      b.quad([a[0] - sx, a[1], a[2] - sz], [a[0] + sx, a[1], a[2] + sz], [c[0] + sx, c[1], c[2] + sz], [c[0] - sx, c[1], c[2] - sz], 'timber')
    }
  }
  const bays = Math.max(2, Math.round((to - from - 0.4) / 0.62))
  const step = (to - from - 0.4) / bays
  for (let i = 0; i < bays; i += 1) {
    const x = from + 0.2 + i * step
    for (const side of [-1, 1]) {
      spar(x, side * 0.16, x + step, side * 0.16, side > 0 ? 0.222 : 0.221)
      spar(x, side * 0.57, x + step, side * 0.57, 0.165)
      spar(x, side * 0.16, x + step, side * 0.57, 0.19)
      spar(x, side * 0.57, x + step, side * 0.16, 0.196)
    }
  }
}

const seam = (b: Builder, spec: Block, far: boolean) => {
  const halfW = spec.width / 2 + spec.overhang
  const halfL = spec.length / 2 + spec.overhang
  const surface = roofline(spec)
  const ridge = surface(0, 0)
  const low = surface(0, halfW)
  const thick = 0.11
  const slant = Math.hypot(halfW, ridge - low)
  for (const side of [-1, 1]) {
    b.push(0, 0, 0, side > 0 ? 0 : Math.PI)
    b.quad([-halfL, low, halfW], [halfL, low, halfW], [halfL, ridge, 0], [-halfL, ridge, 0], 'tile', [-halfL, 0, halfL, slant])
    b.quad([-halfL, ridge - thick, 0], [halfL, ridge - thick, 0], [halfL, low - thick, halfW], [-halfL, low - thick, halfW], 'painted', [-halfL, 0, halfL, slant], [0.35, 0.35, 0.55, 0.55])
    b.quad([-halfL + 0.03, low - thick, halfW], [halfL - 0.03, low - thick, halfW], [halfL - 0.03, low, halfW], [-halfL + 0.03, low, halfW], 'iron', [-halfL, 0, halfL, thick])
    for (const end of [-halfL, halfL]) {
      const points: Vec[] = [[end, low - thick - 0.05, halfW], [end, low + 0.03, halfW], [end, ridge + 0.03, 0], [end, ridge - thick - 0.05, 0]]
      if (end > 0) points.reverse()
      const out = Math.sign(end) * 0.035
      const moved = points.map((p): Vec => [p[0] + out, p[1], p[2]])
      b.face(moved, 'cloth', moved.map((p): Pair => [p[2], p[1]]))
      if (far) continue
      const inner = points.map((p): Vec => [p[0] - out, p[1], p[2]]).reverse()
      b.face(inner, 'cloth', inner.map((p): Pair => [p[2], p[1]]), [0.6, 0.6, 0.6, 0.6])
      const foot: Vec[] = [[end - Math.abs(out), low - thick - 0.05, halfW], [end - Math.abs(out), ridge - thick - 0.05, 0], [end + Math.abs(out), ridge - thick - 0.05, 0], [end + Math.abs(out), low - thick - 0.05, halfW]]
      b.face(foot, 'cloth', foot.map((p): Pair => [p[0], p[2]]), [0.6, 0.6, 0.6, 0.6])
      const cap: Vec[] = [[end - Math.abs(out), low - thick - 0.05, halfW], [end + Math.abs(out), low - thick - 0.05, halfW], [end + Math.abs(out), low + 0.03, halfW], [end - Math.abs(out), low + 0.03, halfW]]
      b.face(cap, 'cloth', cap.map((p): Pair => [p[0], p[1]]))
      const top: Vec[] = [[end - Math.abs(out), low + 0.03, halfW], [end + Math.abs(out), low + 0.03, halfW], [end + Math.abs(out), ridge + 0.03, 0], [end - Math.abs(out), ridge + 0.03, 0]]
      b.face(top, 'tile', top.map((p): Pair => [p[0], p[2]]))
    }
    if (!far) {
      const count = Math.max(2, Math.round((halfL * 2) / 0.5))
      for (let index = 1; index < count; index += 1) {
        const x = -halfL + (index / count) * halfL * 2
        b.quad([x - 0.028, low + 0.002, halfW], [x, low + 0.05, halfW], [x, ridge + 0.05, 0], [x - 0.028, ridge + 0.002, 0], 'tile', [x, 0, x + 0.03, slant])
        b.quad([x, low + 0.05, halfW], [x + 0.028, low + 0.002, halfW], [x + 0.028, ridge + 0.002, 0], [x, ridge + 0.05, 0], 'tile', [x, 0, x + 0.03, slant])
        b.face([[x - 0.028, low + 0.002, halfW], [x + 0.028, low + 0.002, halfW], [x, low + 0.05, halfW]], 'tile', [[0, 0], [0.05, 0], [0.02, 0.05]])
      }
      const drop = (ridge - low) / halfW
      b.quad([-halfL - 0.04, ridge + 0.072 - 0.17 * drop, 0.17], [halfL + 0.04, ridge + 0.072 - 0.17 * drop, 0.17], [halfL + 0.04, ridge + 0.085, 0], [-halfL - 0.04, ridge + 0.085, 0], 'iron', [-halfL, 0, halfL, 0.18])
    }
    b.pop()
  }
  if (far || spec.gutter === false) return
  const y = low - thick - 0.03
  for (const side of [-1, 1]) {
    const z = side * (halfW + 0.055)
    b.box(0, y - 0.025, z, halfL * 2 - 0.06, 0.085, 0.12, 'zinc', 0, true)
    const x = side * (halfL - 0.25)
    const wall = side * (spec.width / 2 + 0.085)
    b.beam([x, y - 0.03, z], [x, y - 0.42, wall], 0.075, 0.075, 'iron')
    b.tube(x, wall, FOOT, y - 0.4, 0.045, 0.045, 6, 'iron', false)
  }
}

const chimney = (b: Builder, x: number, base: number, top: number, heavy: number, far: boolean) => {
  const w = 0.86 * heavy
  const d = 0.66 * heavy
  b.box(x, (base + top) / 2, 0.02, w, top - base, d, 'stack')
  if (far) return b.box(x, top + 0.2, 0.02, w * 0.5, 0.4, d * 0.4, 'brick')
  b.box(x, top - 0.26, 0.02, w + 0.07, 0.09, d + 0.07, 'brick', 0, true)
  b.box(x, top + 0.06, 0.02, w + 0.14, 0.12, d + 0.14, 'brick', 0, true)
  b.box(x, top + 0.15, 0.02, w - 0.08, 0.07, d - 0.08, 'plain', 0.08)
  for (const side of heavy > 0.9 ? [-0.2, 0.2] : [0]) {
    b.tube(x + side, 0.02, top + 0.17, top + 0.55, 0.13, 0.1, 8, 'brick')
    b.tube(x + side, 0.02, top + 0.47, top + 0.535, 0.125, 0.125, 8, 'brick')
  }
}

const solar = (b: Builder, spec: Block, at: number, panels: number, far: boolean) => {
  const surface = roofline(spec)
  const pitch = (spec.pitch * Math.PI) / 180
  const z = spec.width * 0.27
  const wide = 1.02
  const tall = 1.75
  const span = panels * wide
  b.push(at, surface(at, z), z, 0, pitch)
  if (far) {
    b.quad([-span / 2, 0.14, tall / 2], [span / 2, 0.14, tall / 2], [span / 2, 0.14, -tall / 2], [-span / 2, 0.14, -tall / 2], 'solar', [0, 0, span, tall])
  } else {
    for (const rail of [-tall * 0.3, tall * 0.3]) b.box(0, 0.085, rail, span + 0.16, 0.05, 0.06, 'iron', 0, true)
    for (let index = 0; index < panels; index += 1) {
      const x = -span / 2 + (index + 0.5) * wide
      const hw = wide / 2 - 0.018
      const hh = tall / 2
      b.box(x, 0.13, 0, hw * 2, 0.04, hh * 2, 'iron', 0, true)
      b.quad([x - hw + 0.025, 0.158, hh - 0.025], [x + hw - 0.025, 0.158, hh - 0.025], [x + hw - 0.025, 0.158, -hh + 0.025], [x - hw + 0.025, 0.158, -hh + 0.025], 'solar', [0, 0, wide, tall])
    }
  }
  b.pop()
}

const soilPipe = (b: Builder, u: number, high: number, far: boolean) => {
  if (far) return
  b.tube(u, 0.11, FOOT, high, 0.05, 0.05, 6, 'iron')
  for (const y of [0.7, high - 0.35]) b.box(u, y, 0.06, 0.16, 0.05, 0.1, 'iron', 0, true)
  b.tube(u, 0.11, high, high + 0.1, 0.085, 0.03, 6, 'iron')
}

const waterButt = (b: Builder, u: number, far: boolean) => {
  b.tube(u, 0.36, FOOT, 0.86, 0.24, 0.29, far ? 5 : 10, 'iron', false)
  b.tube(u, 0.36, 0.86, 0.93, 0.31, 0.27, far ? 5 : 10, 'iron')
  if (!far) for (const y of [0.22, 0.66]) b.tube(u, 0.36, y, y + 0.04, 0.29, 0.29, 10, 'grain', false)
}

const bin = (b: Builder, u: number, far: boolean) => {
  b.box(u, 0.53, 0.42, 0.56, 0.95, 0.6, 'iron', -0.035)
  b.box(u, 1.05, 0.42, 0.66, 0.09, 0.72, 'iron', 0.03, true)
  b.box(u, (FOOT + 0.08) / 2, 0.42, 0.44, 0.08 - FOOT, 0.46, 'iron')
  if (!far) b.box(u, 0.96, 0.08, 0.5, 0.06, 0.07, 'iron', 0, true)
}

const logs = (b: Builder, from: number, to: number, far: boolean, seed: number) => {
  if (far) return b.box((from + to) / 2, 0.3, 0.27, to - from, 0.72, 0.4, 'grain')
  const r = 0.095
  for (let row = 0; row < 4; row += 1) for (let u = from + r + (row % 2) * r; u <= to - r; u += r * 2.02) {
    const roll = noise2(u * 9 + seed, row * 5.3)
    const radius = r * (0.82 + roll * 0.3)
    const y = 0.02 + r + row * r * 1.78
    const end = 0.43 + (roll - 0.5) * 0.09
    const ring = Array.from({ length: 6 }, (_, i): Vec => [u + Math.cos((i / 6) * Math.PI * 2 + roll * 3) * radius, y + Math.sin((i / 6) * Math.PI * 2 + roll * 3) * radius, end])
    b.face(ring, 'grain', ring.map((p): Pair => [p[0] - u, p[1] - y]))
    for (let i = 0; i < 6; i += 1) {
      const a = ring[i]
      const c = ring[(i + 1) % 6]
      if (a[1] + c[1] < y * 2 - radius) continue
      b.quad([a[0], a[1], 0.05], [c[0], c[1], 0.05], c, a, 'timber', [0, 0, 0.1, 0.4], [0.5, 0.5, 0.9, 0.9])
    }
  }
  for (const u of [from - 0.03, to + 0.03]) b.box(u, (FOOT + 0.82) / 2, 0.28, 0.07, 0.82 - FOOT, 0.09, 'timber')
}

const rose = (b: Builder, [from, to, high]: [number, number, number], holes: Opening[], far: boolean, seed: number) => {
  const clear = (u: number, y: number, pad: number) => holes.every((hole) => Math.abs(u - hole.at) > hole.width / 2 + pad || y < hole.base - pad - 0.05 || y > hole.top + pad)
  const mid = (from + to) / 2
  const half = (to - from) / 2
  let seq = Math.floor(seed * 977) + 11
  const roll = () => ((seq = (seq * 16807) % 2147483647) / 2147483647)
  if (!far) {
    for (let u = from + 0.12; u < to; u += 0.34) for (let y = 0.5; y < high - 0.45; y += 0.3) if (clear(u, y + 0.15, 0.08)) b.quad([u - 0.014, y, 0.075], [u + 0.014, y, 0.075], [u + 0.014, y + 0.3, 0.075], [u - 0.014, y + 0.3, 0.075], 'painted')
    for (let y = 0.75; y < high - 0.3; y += 0.42) for (let u = from + 0.12; u < to - 0.2; u += 0.34) if (clear(u + 0.17, y, 0.08)) b.quad([u, y - 0.012, 0.082], [u + 0.34, y - 0.012, 0.082], [u + 0.34, y + 0.012, 0.082], [u, y + 0.012, 0.082], 'painted')
  }
  const leaf = (u: number, y: number, z: number, size: number) => {
    const turn = roll() * Math.PI * 2
    const c = Math.cos(turn) * size
    const s = Math.sin(turn) * size
    const tilt = (roll() - 0.5) * size * 1.4
    const at = (along: number, across: number): Vec => [u + c * along - s * across, y + s * along + c * across, z + tilt * along * 0.5 + Math.abs(across) * 0.35 * size]
    const uv = (along: number, across: number): Pair => [u + along * size, y + across * size]
    const spine: Array<[number, number]> = [[-1, 0], [1.15, 0]]
    for (const side of [-1, 1]) {
      const half: Array<[number, number]> = [spine[0], [-0.55, side * 0.46], [0.15, side * 0.56], [0.72, side * 0.28], spine[1]]
      const wound = side < 0 ? half : half.reverse()
      b.face(wound.map(([along, across]) => at(along, across)), 'leaf', wound.map(([along, across]) => uv(along, across)))
    }
  }
  const clumps = far ? 6 : 26
  for (let index = 0; index < clumps; index += 1) {
    const t = (index + 0.5) / clumps
    const y = 0.25 + t * (high - 0.3)
    const u = mid + Math.sin(t * 7 + seed * 6) * half * 0.55 * (0.4 + t * 0.6) + (roll() - 0.5) * half
    const radius = far ? 0.34 : 0.27 * (1.15 - t * 0.45)
    if (far) {
      if (clear(u, y, 0.15)) leaf(u, y, 0.1, radius)
      continue
    }
    for (let k = 0; k < 22; k += 1) {
      const x = u + (roll() - 0.5) * radius * 2.4
      const v = y + (roll() - 0.5) * radius * 2
      if (x > from - 0.15 && x < to + 0.15 && clear(x, v, 0.06)) leaf(x, v, 0.09 + roll() * 0.11, 0.042 + roll() * 0.032)
    }
    for (let k = 0; k < 2; k += 1) {
      const x = u + (roll() - 0.5) * radius * 2
      const v = y + (roll() - 0.5) * radius * 1.7
      if (!clear(x, v, 0.08)) continue
      const size = 0.045 + roll() * 0.025
      const z = 0.19 + roll() * 0.04
      const turn = roll() * 6
      for (const [reach, count, lift, cup] of [[1, 5, 0, 0.42], [0.66, 5, 0.12, 0.55], [0.34, 3, 0.30, 0.5]]) for (let i = 0; i < count; i += 1) {
        const angle = turn + lift * 5 + (i / count) * Math.PI * 2
        const petal = (swing: number, out: number, rise: number): Vec => [x + Math.cos(angle + swing) * size * reach * out, v + Math.sin(angle + swing) * size * reach * out, z + size * (lift + rise * cup)]
        const wide = Math.PI / count
        b.face([petal(0, 0.06, 0), petal(-wide * 0.95, 0.72, 0.55), petal(-wide * 0.45, 1.04, 1), petal(wide * 0.45, 1.04, 0.9), petal(wide * 0.95, 0.72, 0.5)], 'bloom', [[x, v], [x + size * 0.7, v], [x + size, v + size * 0.3], [x + size * 0.3, v + size], [x, v + size * 0.7]])
      }
    }
  }
}

const breast = (b: Builder, u: number, top: number, far: boolean) => {
  const wide = 0.74
  const thin = 0.43
  const z = 0.36
  b.box(u, (FOOT + 0.5) / 2, 0.17, wide * 2 + 0.1, 0.5 - FOOT, 0.48, 'flint')
  b.box(u, 1.25, 0.15, wide * 2, 1.7, 0.42, 'stack')
  const a: Vec = [u - wide, 2.1, z]
  const c: Vec = [u + wide, 2.1, z]
  const d: Vec = [u + thin, 2.75, z]
  const e: Vec = [u - thin, 2.75, z]
  b.face([a, c, d, e], 'stack', [a, c, d, e].map((p): Pair => [p[0], p[1]]))
  b.face([c, [u + wide, 2.1, -0.06], [u + thin, 2.75, -0.06], d], 'stack', [[0, 2.1], [0.4, 2.1], [0.4, 2.75], [0, 2.75]])
  b.face([[u - wide, 2.1, -0.06], a, e, [u - thin, 2.75, -0.06]], 'stack', [[0, 2.1], [0.4, 2.1], [0.4, 2.75], [0, 2.75]])
  b.push(0, 0, 0.04)
  chimney(b, u, 2.75, top, 1, far)
  b.pop()
}

const outshot = (b: Builder, spec: Block, shot: Outshot, far: boolean) => {
  const back = -spec.width / 2
  const { x, length, depth, high, low } = shot
  const x0 = x - length / 2
  const x1 = x + length / 2
  const drop = (high - low) / depth
  const thatched = shot.roof === 'thatch'
  const t = thatched ? 0.24 : 0.1
  const runs = [
    { x: x1, z: back - depth, yaw: Math.PI, width: length, holes: shot.back, top: () => low - 0.04 },
    { x: x1, z: back, yaw: Math.PI / 2, width: depth, holes: [] as Opening[], top: (u: number) => high - drop * u - 0.04 },
    { x: x0, z: back - depth, yaw: -Math.PI / 2, width: depth, holes: [] as Opening[], top: (u: number) => low + drop * u - 0.04 },
  ]
  runs.forEach((run, index) => {
    b.push(run.x, 0, run.z, run.yaw)
    if (far) {
      b.quad([0, FOOT, PROUD], [run.width, FOOT, PROUD], [run.width, PLINTH, PROUD], [0, PLINTH, PROUD], 'flint', [0, FOOT, run.width, PLINTH])
      b.quad([0, PLINTH, 0], [run.width, PLINTH, 0], [run.width, run.top(run.width), 0], [0, run.top(0), 0], 'lean', [0, PLINTH, run.width, low], [0.95, 0.95, 0.75, 0.75])
      if (run.holes.length) stub(b, run.holes[0], 0.09)
    } else {
      const rows = [FOOT, 0, PLINTH, 1.1, 1.75, 2.4, 3.1, 6]
      for (const hole of run.holes) rows.push(hole.base, hole.top)
      wallRun(b, { width: run.width, top: run.top, holes: run.holes, rows: [...new Set(rows)].sort((a, c) => a - c), seed: spec.seed + 31 + index * 3, shift: 11 + index * 2.3, clad: 99, body: 'lean' })
      for (const hole of run.holes) joinery(b, hole, spec.seed + 5)
    }
    b.pop()
  })
  const over = 0.18
  const zo = back - depth - over
  const zi = back + 0.02
  const hi = high + t * 0.5
  const lo = low + t * 0.5 - drop * over
  const l = x0 - 0.16
  const r = x1 + 0.16
  const slope = Math.hypot(depth + over, hi - lo)
  b.quad([r, lo, zo], [l, lo, zo], [l, hi, zi], [r, hi, zi], shot.roof, [r, 0, l, slope])
  b.quad([l, lo - t, zo], [r, lo - t, zo], [r, hi - t, zi], [l, hi - t, zi], 'timber', [l, 0, r, slope], [0.4, 0.4, 0.3, 0.3])
  b.quad([r, lo - t, zo], [l, lo - t, zo], [l, lo, zo], [r, lo, zo], thatched ? 'thatch' : 'iron', [r, 0, l, t], [0.6, 0.6, 0.85, 0.85])
  b.face([[r, hi - t, zi], [r, lo - t, zo], [r, lo, zo], [r, hi, zi]], thatched ? 'thatch' : 'painted', [[0, 0], [slope, 0], [slope, t], [0, t]])
  b.face([[l, lo - t, zo], [l, hi - t, zi], [l, hi, zi], [l, lo, zo]], thatched ? 'thatch' : 'painted', [[0, 0], [slope, 0], [slope, t], [0, t]])
  if (far || thatched) return
  for (let rib = l + 0.45; rib < r - 0.2; rib += 0.5) b.quad([rib + 0.025, lo + 0.025, zo], [rib - 0.025, lo + 0.025, zo], [rib - 0.025, hi + 0.025, zi], [rib + 0.025, hi + 0.025, zi], 'tile', [rib, 0, rib, slope])
}

const endWall = (b: Builder, spec: Block, end: End, width: number, holes: Opening[], far: boolean) => {
  const ridge = roofline(spec)(0, 0)
  if (end.pipe !== undefined) soilPipe(b, end.pipe, spec.eaves - 0.15, far)
  if (end.butt !== undefined) waterButt(b, end.butt, far)
  if (end.logs) logs(b, end.logs[0], end.logs[1], far, spec.seed)
  if (end.bin !== undefined) bin(b, end.bin, far)
  if (end.rose) rose(b, end.rose, holes, far, spec.seed * 0.173 + width * 0.31)
  if (end.breast !== undefined) breast(b, width / 2, ridge + end.breast, far)
}

const block = (b: Builder, spec: Block, far: boolean) => {
  const surface = roofline(spec)
  const halfL = spec.length / 2
  const halfW = spec.width / 2
  const hard = spec.roof === 'tile'
  const under = (x: number, z: number) => surface(x, z) - (hard ? 0.06 : spec.thickness * 0.7)
  const sides = [
    { holes: spec.front ?? [], width: spec.length, x: -halfL, z: halfW, yaw: 0, top: (u: number) => under(u - halfL, halfW - 0.05) },
    { holes: spec.back ?? [], width: spec.length, x: halfL, z: -halfW, yaw: Math.PI, top: (u: number) => under(halfL - u, -halfW + 0.05) },
    { holes: spec.right ?? [], width: spec.width, x: halfL, z: halfW, yaw: Math.PI / 2, top: (u: number) => under(halfL - 0.05, halfW - u) },
    { holes: spec.left ?? [], width: spec.width, x: -halfL, z: -halfW, yaw: -Math.PI / 2, top: (u: number) => under(-halfL + 0.05, u - halfW) },
  ]
  const clad = spec.clad ?? 99
  const fixed = [FOOT, 0, PLINTH]
  for (const side of sides) for (const hole of side.holes) fixed.push(hole.base, hole.top)
  if (spec.clad) fixed.push(spec.clad)
  const rows = [...fixed]
  for (let y = 1; y < 9; y += 0.65) if (rows.every((value) => Math.abs(value - y) > 0.12)) rows.push(y)
  rows.push(12)
  const marks = [...new Set(rows)].sort((left, right) => left - right)
  sides.forEach((side, index) => {
    b.push(side.x, 0, side.z, side.yaw)
    if (far) {
      const stops = [0, side.width / 4, side.width / 2, (side.width * 3) / 4, side.width]
      for (let i = 0; i < stops.length - 1; i += 1) {
        const u0 = stops[i]
        const u1 = stops[i + 1]
        b.quad([u0, FOOT, PROUD], [u1, FOOT, PROUD], [u1, PLINTH, PROUD], [u0, PLINTH, PROUD], 'flint', [u0, FOOT, u1, PLINTH])
        b.quad([u0, PLINTH, 0], [u1, PLINTH, 0], [u1, side.top(u1), 0], [u0, side.top(u0), 0], spec.body ?? 'wall', [u0, PLINTH, u1, side.top(u1)], [0.95, 0.95, 0.75, 0.75])
      }
      for (const hole of side.holes) {
        stub(b, hole, 0.09)
        if (index === 0) shutters(b, hole, side.holes, side.width, spec.hood !== undefined ? spec.hood + halfL : undefined, true)
      }
    } else {
      const pipes = spec.ends?.filter((item) => item.side === (index === 2 ? 'right' : 'left') && index > 1 && item.pipe !== undefined).map((item) => item.pipe!)
      const hood = index === 0 && spec.hood !== undefined ? spec.hood + halfL : undefined
      wallRun(b, { width: side.width, top: side.top, holes: side.holes, rows: marks, seed: spec.seed + index * 7.3, shift: index * 3.7, clad, body: spec.body, pipes, hood })
      for (const hole of side.holes) {
        joinery(b, hole, spec.seed)
        if (index !== 0) continue
        shutters(b, hole, side.holes, side.width, hood, false)
        windowBox(b, hole, hood)
      }
    }
    const end = spec.ends?.find((item) => item.side === (index === 2 ? 'right' : 'left'))
    if (index > 1 && end) endWall(b, spec, end, side.width, side.holes, far)
    b.pop()
  })
  if (spec.outshot) outshot(b, spec, spec.outshot, far)
  if (hard) seam(b, spec, far)
  else {
    thatch(b, spec, far)
    ridgeRoll(b, spec, far)
  }
  const ridge = surface(0, 0)
  for (const stack of spec.chimneys ?? []) chimney(b, stack.at, ridge - 1.5, ridge + stack.height, stack.heavy, far)
  if (spec.solar) solar(b, spec, spec.solar.at, spec.solar.panels, far)
}

const porch = (b: Builder, at: number, face: number, roof: Part, far: boolean) => {
  const half = 0.98
  const out = 1.15
  const eave = 2.34
  const ridge = 2.92
  const t = roof === 'thatch' ? 0.2 : 0.07
  b.push(at, 0, face)
  for (const side of [-1, 1]) {
    const inner: Vec = [0, ridge, out]
    const top: Vec[] = side > 0
      ? [[half, eave, out], [half, eave, -0.05], [0, ridge, -0.05], inner]
      : [[-half, eave, -0.05], [-half, eave, out], inner, [0, ridge, -0.05]]
    b.face(top, roof, top.map((p): Pair => [p[2], (half - Math.abs(p[0])) * 1.2]))
    const bottom = top.map((p): Vec => [p[0], p[1] - t, p[2]]).reverse()
    b.face(bottom, 'timber', bottom.map((p): Pair => [p[0], p[2]]), [0.5, 0.5, 0.5, 0.5])
    const front: Vec[] = side > 0
      ? [[0, ridge - t, out], [half, eave - t, out], [half, eave, out], [0, ridge, out]]
      : [[-half, eave - t, out], [0, ridge - t, out], [0, ridge, out], [-half, eave, out]]
    b.face(front, roof, front.map((p): Pair => [p[0], p[1]]), [0.75, 0.75, 0.9, 0.9])
    const edge: Vec[] = [[side * half, eave - t, out], [side * half, eave - t, -0.05], [side * half, eave, -0.05], [side * half, eave, out]]
    if (side < 0) edge.reverse()
    b.face(edge, roof, edge.map((p): Pair => [p[2], p[1]]), [0.6, 0.6, 0.8, 0.8])
    b.box(side * (half - 0.14), (eave - t + FOOT) / 2, out - 0.16, 0.11, eave - t - FOOT, 0.11, 'cloth')
    if (!far) b.beam([side * (half - 0.14), 1.75, out - 0.16], [side * (half - 0.45), eave - t - 0.02, out - 0.16], 0.07, 0.07, 'cloth')
  }
  const tie = eave - t * 0.6
  b.face([[-half + 0.14, tie, out - 0.16], [half - 0.14, tie, out - 0.16], [0, ridge - t, out - 0.16]], 'wall', [[0, tie], [1.7, tie], [0.85, ridge - t]])
  if (!far) b.box(0, tie, out - 0.135, half * 2 - 0.2, 0.09, 0.07, 'cloth', 0, true)
  b.pop()
}

const conservatory = (b: Builder, wall: number, zc: number, deep: number, wide: number, far: boolean) => {
  const low = 2.15
  const high = 2.75
  b.push(wall, 0, zc, -Math.PI / 2)
  const half = wide / 2
  const runs = [
    { x: -half, z: deep, yaw: 0, width: wide, head: () => low },
    { x: half, z: deep, yaw: Math.PI / 2, width: deep, head: (u: number) => low + ((high - low) * u) / deep },
    { x: -half, z: 0, yaw: -Math.PI / 2, width: deep, head: (u: number) => high - ((high - low) * u) / deep },
  ]
  for (const run of runs) {
    b.push(run.x, 0, run.z, run.yaw)
    b.quad([0, FOOT, 0], [run.width, FOOT, 0], [run.width, PLINTH, 0], [0, PLINTH, 0], 'flint', [0, FOOT, run.width, PLINTH])
    b.pane = [run.width / 2, high - PLINTH, 0.37, 0]
    const glass: Vec[] = [[0, PLINTH, -0.05], [run.width, PLINTH, -0.05], [run.width, run.head(run.width) + 0.07, -0.05], [0, run.head(0) + 0.07, -0.05]]
    b.face(glass, 'glass', glass.map((p): Pair => [p[0] - run.width / 2, p[1] - PLINTH]))
    b.pane = [0, 0, 0, 0]
    b.box(run.width / 2, PLINTH, -0.02, run.width - 0.12, 0.1, 0.12, 'painted', 0, true)
    const bays = Math.max(2, Math.round(run.width / 0.75))
    for (let index = 0; index <= bays; index += 1) {
      const u = Math.max(0.045, Math.min(run.width - 0.045, (run.width * index) / bays))
      if (far && index > 0 && index < bays) continue
      b.box(u, (PLINTH + run.head(u)) / 2, -0.025, 0.085, run.head(u) - PLINTH, 0.07, 'painted')
    }
    b.beam([0, run.head(0) - 0.01, -0.02], [run.width, run.head(run.width) - 0.01, -0.02], 0.1, 0.11, 'painted')
    b.pop()
  }
  const over = 0.14
  const drop = (high - low) / deep
  b.pane = [half, 1.4, 0.71, 1]
  const lid: Vec[] = [[-half - 0.06, low + 0.068 - drop * over, deep + over], [half + 0.06, low + 0.068 - drop * over, deep + over], [half + 0.06, high + 0.068, 0], [-half - 0.06, high + 0.068, 0]]
  b.face(lid, 'glass', lid.map((p): Pair => [p[0], deep - p[2]]))
  b.pane = [0, 0, 0, 0]
  if (!far) for (let index = 0; index <= 5; index += 1) {
    const x = -half - 0.03 + (index / 5) * (wide + 0.06)
    b.beam([x, low + 0.102 - drop * over, deep + over], [x, high + 0.102, 0], 0.06, 0.05, 'painted')
  }
  b.pop()
}

const deck = (b: Builder, at: number, face: number, length: number, depth: number, far: boolean) => {
  b.box(at, -0.005, face + depth / 2, length, 0.11, depth, 'timber')
  b.box(at, (FOOT - 0.06) / 2, face + depth / 2, length - 0.25, -0.06 - FOOT, depth - 0.25, 'flint')
  if (far) return
  const posts = Math.max(2, Math.round(length / 1.6))
  for (let index = 0; index <= posts; index += 1) b.box(at - length / 2 + 0.08 + (index / posts) * (length - 0.16), 0.3, face + depth - 0.08, 0.07, 0.55, 0.07, 'cloth')
  b.box(at, 0.6, face + depth - 0.08, length, 0.08, 0.09, 'cloth', 0, true)
}

const fittings = (b: Builder, doorAt: number, doorWidth: number, face: number, right: number, number = true) => {
  b.push(0, 0, face)
  const lx = doorAt + doorWidth / 2 + 0.36
  b.box(lx, 1.98, 0.04, 0.07, 0.24, 0.05, 'iron')
  b.box(lx, 2.05, 0.11, 0.05, 0.04, 0.12, 'iron', 0, true)
  b.box(lx, 1.9, 0.17, 0.14, 0.2, 0.14, 'lamp', 0.015, true)
  b.box(lx, 2.03, 0.17, 0.19, 0.06, 0.19, 'iron', 0.06, true)
  if (number) {
    const nx = doorAt - doorWidth / 2 - 0.34
    b.quad([nx - 0.14, 1.52, 0.045], [nx + 0.14, 1.52, 0.045], [nx + 0.14, 1.74, 0.045], [nx - 0.14, 1.74, 0.045], 'plate', [0, 0, 1, 1])
  }
  b.pop()
  b.push(right, 0, face - 0.75, Math.PI / 2)
  b.box(0, 0.86, 0.06, 0.32, 0.44, 0.12, 'plain', 0, true)
  b.box(0, 0.96, 0.126, 0.11, 0.08, 0.012, 'iron')
  b.box(0, 0.07, 0.075, 0.035, 1.14, 0.035, 'iron')
  b.box(-0.48, 0.68, 0.03, 0.2, 0.12, 0.05, 'iron')
  b.pop()
}

type Extras = {
  porch?: { at: number; roof: Part }
  annex?: Block & { x: number; z: number }
  sunroom?: { z: number; deep: number; wide: number }
  deck?: { at: number; length: number; depth: number }
  door?: Pair
}

export const cottage = (spec: Block, extras: Extras = {}, far = false, shift = 0, deep = spec.width) => {
  const b = new Builder()
  b.push(shift, 0, (deep - spec.width) / 2)
  block(b, { ...spec, hood: extras.porch?.at }, far)
  const face = spec.width / 2
  if (extras.porch) porch(b, extras.porch.at, face, extras.porch.roof, far)
  if (extras.deck) deck(b, extras.deck.at, face + PROUD + 0.01, extras.deck.length, extras.deck.depth, far)
  if (extras.door && !far) fittings(b, extras.door[0], extras.door[1], face, spec.length / 2)
  if (extras.annex) {
    b.push(extras.annex.x, 0, extras.annex.z)
    block(b, { ...extras.annex, body: 'lean' }, far)
    b.pop()
  }
  if (extras.sunroom) conservatory(b, -spec.length / 2, extras.sunroom.z, extras.sunroom.deep, extras.sunroom.wide, far)
  b.pop()
  return b.build()
}

const brow = (at: number, side: 1 | -1, width = 1.25, lift = 1.25): Eyebrow => ({ at, side, width, lift })
const pane = (at: number, base = 0.95, top = 1.95, width = 0.95): Opening => ({ at, width, base, top, kind: 'window' })
const french = (at: number, width = 1.9, top = 2.25): Opening => ({ at, width, base: 0.1, top, kind: 'french' })
const door = (at: number, width = 1.05): Opening => ({ at, width, base: 0, top: 2.15, kind: 'door' })
const gable = (width: number, half: number, peak: number, base = 0.15): Opening => {
  const shoulder = base + Math.min(2.45, (peak - base) * 0.6)
  return { at: width / 2, width: half * 2, base, top: shoulder, rise: peak - shoulder, kind: 'gable' }
}

const thatched = { hips: [1, 1] as [number, number], thickness: 0.36, overhang: 0.45 }
const sheeted = { hips: [1, 1] as [number, number], thickness: 0.11, overhang: 0.3, roof: 'tile' as Part, eyebrows: [] as Eyebrow[] }

export const longCottage = (variant = 0, far = false) => {
  if (variant === 1) {
    const length = 9.3
    return cottage({
      ...thatched, length, width: 5.4, eaves: 3.5, pitch: 47, seed: 5.7, gutter: false,
      outshot: { x: 0.9, length: 6.6, depth: 1.0, high: 3.0, low: 2.2, roof: 'thatch', back: [pane(1.7, 0.95, 1.85, 1.0), pane(4.6, 0.95, 1.85, 1.3)] },
      ends: [{ side: 'right', pipe: 5.22, bin: 4.85 }],
      eyebrows: [brow(1.9, 1, 1.4, 1.15), brow(-2.2, -1, 1.3, 1.1)],
      front: [pane(1.9, 0.9, 2.05, 1.3), door(4.2), pane(6.55, 0.9, 2.05, 1.3), pane(6.55, 3.25, 4.1, 1.15)],
      back: [pane(6.85, 3.2, 4.0, 1.1)],
      right: [gable(5.4, 1.8, 5.2)],
      chimneys: [{ at: -3.4, height: 0.95, heavy: 1 }, { at: 3.5, height: 0.8, heavy: 0.8 }],
    }, {
      door: [-0.45, 1.05],
      porch: { at: -0.45, roof: 'thatch' },
      annex: { ...sheeted, x: -5.45, z: -0.45, length: 2.2, width: 4.5, eaves: 2.35, pitch: 32, overhang: 0.16, seed: 9.2, front: [pane(1.1, 0.95, 1.95, 1.0)], left: [pane(2.25, 0.95, 1.95, 1.3)], ends: [{ side: 'left', pipe: 0.16, butt: 0.45, logs: [0.8, 1.55], rose: [3.0, 4.35, 2.3] }] },
      deck: { at: 2.4, length: 4.2, depth: 1.9 },
    }, far, 1.15, 6)
  }
  if (variant === 2) {
    const length = 9.4
    return cottage({
      ...sheeted, length, width: 5.4, eaves: 3.7, pitch: 42, seed: 7.9,
      outshot: { x: 0.6, length: 7, depth: 1.0, high: 3.15, low: 2.35, roof: 'tile', back: [pane(1.8, 0.95, 1.95, 1.2), pane(5, 0.95, 1.95, 1.4)] },
      ends: [{ side: 'right', pipe: 5.22, bin: 4.85 }, { side: 'left', pipe: 0.16 }],
      front: [french(2, 2.2, 2.35), pane(2, 2.75, 3.45, 1.5), door(4.7), pane(7.3, 0.9, 2.1, 1.8), pane(7.3, 2.75, 3.45, 1.5)],
      back: [pane(4.7, 3.25, 3.6, 1.2)],
      right: [gable(5.4, 1.8, 5.35)],
      left: [pane(2.7, 3.0, 3.9, 1.1)],
      chimneys: [{ at: -3.3, height: 0.75, heavy: 0.9 }],
      solar: { at: 1.4, panels: 5 },
    }, {
      door: [0, 1.05],
      porch: { at: 0, roof: 'tile' },
      sunroom: { z: 0.1, deep: 2.25, wide: 4.2 },
      deck: { at: 2.4, length: 4.4, depth: 2.1 },
    }, far, 1.1, 6)
  }
  return cottage({
    ...thatched, length: 11.2, width: 5.4, eaves: 3.5, pitch: 47, seed: 3.1,
    outshot: { x: -0.6, length: 7.6, depth: 1.0, high: 3.0, low: 2.2, roof: 'thatch', back: [pane(1.6, 0.95, 1.85, 1.1), pane(4.1, 0.95, 1.85, 1.1), pane(6.3, 0.95, 1.85, 0.9)] },
    ends: [{ side: 'left', pipe: 0.16, butt: 0.45, logs: [0.8, 1.9], rose: [3.55, 5.3, 3.5], breast: 0.85 }, { side: 'right', pipe: 5.22, bin: 4.85 }],
    eyebrows: [brow(-2.8, 1, 1.35, 1.15), brow(2.5, 1, 1.35, 1.15)],
    front: [french(2.8), pane(2.8, 3.25, 4.1, 1.3), door(5.6), pane(8.1, 0.9, 2.15, 1.8), pane(8.1, 3.25, 4.1, 1.3)],
    right: [gable(5.4, 1.8, 5.25)],
    left: [pane(1.2, 1.05, 2.05, 0.8), pane(4.3, 1.05, 2.05, 0.9)],
    chimneys: [{ at: 4.1, height: 0.8, heavy: 0.85 }],
  }, { door: [0, 1.05], porch: { at: 0, roof: 'thatch' }, deck: { at: -2.9, length: 4, depth: 2.1 } }, far, 0, 6)
}

export const smallCottage = (variant = 0, far = false) => {
  if (variant === 1) return cottage({
    ...thatched, thickness: 0.32, overhang: 0.4, length: 8.2, width: 4.6, eaves: 3.1, pitch: 49, seed: 11.3,
    outshot: { x: 0.5, length: 5.4, depth: 0.95, high: 2.65, low: 2.1, roof: 'thatch', back: [pane(1.5, 0.95, 1.8, 1.0), pane(3.8, 0.95, 1.8, 1.0)] },
    ends: [{ side: 'left', pipe: 0.16, butt: 0.45, rose: [2.95, 4.5, 3.0], breast: 0.8 }, { side: 'right', pipe: 4.45, logs: [2.9, 4.0] }],
    eyebrows: [brow(1.6, 1, 1.25, 1.2)],
    front: [pane(1.7, 0.95, 2.05, 1.1), door(4.1), pane(6.4, 0.95, 2.05, 1.1), pane(5.7, 2.8, 3.6, 0.95)],
    right: [pane(2.3, 0.95, 2.1, 1.1), pane(2.3, 3.1, 4.0, 0.85)],
    left: [pane(0.95, 1.05, 2.05, 0.7), pane(3.75, 1.05, 2.05, 0.75)],
    chimneys: [{ at: 3.0, height: 0.8, heavy: 0.75 }],
  }, { door: [0, 1.05], porch: { at: 0, roof: 'thatch' } }, far, 0, 5.2)
  if (variant === 2) return cottage({
    ...sheeted, length: 6.6, width: 5.2, eaves: 3.0, pitch: 46, seed: 12.6,
    front: [door(1.6), pane(4.4, 0.9, 2.15, 2.0)],
    back: [pane(2.2, 0.9, 2.1, 1.3), pane(4.8, 0.9, 2.1, 1.0)],
    right: [gable(5.2, 1.6, 4.6)],
    left: [pane(2.6, 2.95, 3.75, 0.9)],
    ends: [{ side: 'right', pipe: 5.02, bin: 4.65 }, { side: 'left', pipe: 0.16 }],
    chimneys: [{ at: -2.2, height: 0.75, heavy: 0.8 }],
    solar: { at: 0.5, panels: 4 },
  }, { door: [-1.7, 1.05], porch: { at: -1.7, roof: 'tile' }, sunroom: { z: 0, deep: 2.0, wide: 3.8 } }, far, 1.0)
  return cottage({
    ...sheeted, length: 8.4, width: 4.6, eaves: 2.9, pitch: 45, seed: 8.4,
    outshot: { x: -0.4, length: 5.8, depth: 0.95, high: 2.6, low: 2.15, roof: 'tile', back: [pane(1.6, 0.95, 1.85, 1.1), pane(4.1, 0.95, 1.85, 1.1)] },
    ends: [{ side: 'left', pipe: 0.16, butt: 0.45, logs: [0.8, 1.75], rose: [3.0, 4.5, 3.1] }, { side: 'right', pipe: 4.45, bin: 4.1 }],
    front: [door(2), french(5.7, 2.7, 2.3)],
    right: [gable(4.6, 1.55, 4.4)],
    left: [pane(2.3, 0.95, 2.1, 1.3), pane(2.3, 2.95, 3.65, 0.8)],
    chimneys: [{ at: -2.9, height: 0.75, heavy: 0.8 }],
    solar: { at: 1.1, panels: 4 },
  }, { door: [-2.2, 1.05] }, far, 0, 5.2)
}

export const barn = (variant = 0, far = false) => {
  if (variant === 1) return cottage({
    ...thatched, thickness: 0.32, length: 9.8, width: 5.4, eaves: 3.2, pitch: 44, seed: 17.4, clad: 2.45, eyebrows: [],
    ends: [{ side: 'left', pipe: 0.16, butt: 0.45, rose: [3.55, 5.25, 2.4], breast: 0.75 }, { side: 'right', pipe: 5.22, logs: [4.35, 5.0] }],
    front: [pane(1.9, 0.9, 2.0, 1.3), french(4.9, 2.4, 2.45), pane(8, 0.9, 2.0, 1.3)],
    back: [pane(4.9, 1.0, 2.0, 2.4)],
    right: [gable(5.4, 1.7, 4.8)],
    left: [pane(1.15, 1.05, 2.0, 0.8), pane(4.3, 1.05, 2.0, 0.9)],
  }, {}, far)
  return cottage({
    ...sheeted, length: 10.2, width: 5.4, eaves: 2.8, pitch: 38, seed: 14.9,
    ends: [{ side: 'left', pipe: 0.16, butt: 0.45, logs: [0.8, 1.9], rose: [3.4, 5.25, 3.3] }, { side: 'right', pipe: 5.22, bin: 4.85 }],
    front: [french(2.5, 2.6, 2.35), door(5.3), french(7.9, 2.2, 2.35)],
    back: [pane(5.1, 1.2, 2.05, 3)],
    right: [gable(5.4, 1.9, 4.15)],
    left: [pane(2.7, 0.95, 2.0, 1.3), pane(2.7, 2.8, 3.55, 0.8)],
    solar: { at: 0, panels: 6 },
  }, { door: [0.2, 1.05], deck: { at: -0.6, length: 6, depth: 2 } }, far)
}

export const hall = (variant = 0, far = false) => {
  const front = [french(2.4, 1.8, 2.9), french(5, 1.8, 2.9), door(8.5, 2), french(12, 1.8, 2.9), french(14.6, 1.8, 2.9)]
  const back = [pane(4, 0.8, 2.6, 1.8), pane(8.5, 0.8, 2.6, 1.8), pane(13, 0.8, 2.6, 1.8)]
  const right = [gable(7.8, 2.7, 6.9)]
  const left = variant === 1 ? [pane(3.9, 0.9, 2.7, 2), pane(3.9, 3.9, 4.9, 1.1)] : [pane(1.7, 1.0, 2.6, 1.1), pane(6.1, 1.0, 2.6, 1.1)]
  const ends: End[] = [{ side: 'left', pipe: 0.18, butt: 0.5, logs: [0.95, 2.6], rose: [5.2, 7.6, variant === 1 ? 4.0 : 3.6], breast: variant === 1 ? undefined : 0.9 }, { side: 'right', pipe: 7.6, bin: 7.2 }]
  const extras: Extras = { door: [0, 2], porch: { at: 0, roof: variant === 1 ? 'tile' : 'thatch' }, deck: { at: 0, length: 15, depth: 3 } }
  if (variant === 1) return cottage({ ...sheeted, overhang: 0.42, length: 17, width: 7.8, eaves: 4.1, pitch: 43, seed: 25.2, ends, front, back, right, left, solar: { at: -2.5, panels: 9 }, chimneys: [{ at: -6.6, height: 0.9, heavy: 1 }] }, extras, far)
  return cottage({ ...thatched, thickness: 0.4, overhang: 0.55, length: 17, width: 7.8, eaves: 4.1, pitch: 46, seed: 21.7, ends, eyebrows: [brow(-4.8, -1, 1.4, 1.1), brow(4.8, -1, 1.4, 1.1)], front, back, right, left }, extras, far)
}

export const church = (_variant = 0, far = false) => {
  const b = new Builder()
  const half = 1.65
  b.box(0, (FOOT + 0.7) / 2, 0, half * 2 + 0.3, 0.7 - FOOT, half * 2 + 0.3, 'flint')
  b.box(0, 7.3, 0, half * 2, 13.4, half * 2, 'plain', 0.12)
  for (const y of [5.4, 9.8, 14]) b.box(0, y, 0, half * 2 + 0.16, 0.18, half * 2 + 0.16, 'plain', 0, true)
  const arch = (w: number, base: number, spring: number, z: number, part: Part) => {
    const points: Vec[] = [[-w, base, z], [w, base, z]]
    for (let i = 0; i <= 6; i += 1) points.push([Math.cos((i / 6) * Math.PI) * w, spring + Math.sin((i / 6) * Math.PI) * w, z])
    b.face(points, part, points.map((p): Pair => [p[0], p[1]]))
  }
  for (let side = 0; side < 4; side += 1) {
    b.push(0, 0, 0, (side * Math.PI) / 2)
    const lean = (y: number) => half - 0.12 * ((y - 0.6) / 13.4)
    if (!far) {
      arch(0.34, 7.0, 8.0, lean(7) + 0.012, 'painted')
      b.pane = [0.27, 1.35, 0.6, 0]
      arch(0.26, 7.1, 8.0, lean(7) + 0.024, 'glass')
      b.pane = [0, 0, 0, 0]
      b.box(0, 7.0, lean(7), 0.86, 0.1, 0.16, 'plain', 0, true)
      const z = lean(12) + 0.02
      const ring = Array.from({ length: 16 }, (_, i): Vec => [Math.cos((i / 16) * Math.PI * 2) * 0.72, 12 + Math.sin((i / 16) * Math.PI * 2) * 0.72, z])
      b.face(ring, 'iron', ring.map((p): Pair => [p[0], p[1]]))
      const dial = ring.map((p): Vec => [p[0] * 0.86, 12 + (p[1] - 12) * 0.86, z + 0.02])
      b.face(dial, 'plain', dial.map((p): Pair => [p[0], p[1]]))
      b.box(0, 12.22, z + 0.035, 0.05, 0.48, 0.012, 'iron')
      b.box(0.14, 12, z + 0.04, 0.34, 0.05, 0.012, 'iron')
    }
    b.box(-1.24, 15.55, 1.24, 0.54, 3, 0.54, 'plain')
    for (const x of [-0.49, 0.49]) b.box(x, 15.4, 1.34, 0.16, 2.6, 0.22, 'plain')
    b.box(0, 16.82, 1.34, 1.96, 0.5, 0.24, 'plain', 0, true)
    if (!far) for (let i = 0; i < 6; i += 1) {
      const y = 14.35 + i * 0.36
      b.quad([-0.97, y, 1.36], [0.97, y, 1.36], [0.97, y + 0.22, 1.18], [-0.97, y + 0.22, 1.18], 'painted', [0, 0, 2, 0.3])
      b.quad([0.97, y, 1.36], [-0.97, y, 1.36], [-0.97, y + 0.22, 1.18], [0.97, y + 0.22, 1.18], 'painted', [0, 0, 2, 0.3], [0.5, 0.5, 0.5, 0.5])
    }
    b.pop()
  }
  b.tube(0, 0, 14.5, 15.9, 0.55, 0.22, 8, 'iron')
  b.box(0, 14.52, 0, 0.7, 0.04, 0.7, 'iron', 0, true)
  b.box(0, 17.3, 0, 3.55, 0.5, 3.55, 'plain', 0, true)
  b.box(0, 17.66, 0, 3.8, 0.22, 3.8, 'plain', 0, true)
  b.tube(0, 0, 17.77, 18.4, 1.95, 1.45, far ? 4 : 8, 'tile', false)
  b.tube(0, 0, 18.4, 23.8, 1.45, 0.05, far ? 4 : 8, 'tile', false)
  b.box(0, 24.3, 0, 0.07, 1.1, 0.07, 'iron')
  b.box(0.12, 24.6, 0, 0.7, 0.06, 0.04, 'iron', 0, true)
  b.box(0, 24.05, 0, 0.2, 0.2, 0.2, 'brick', 0.04, true)
  const z = half + 0.16
  arch(0.82, 0, 2.05, z, 'plain')
  arch(0.64, 0.08, 2.05, z + 0.03, 'cloth')
  if (!far) {
    b.box(0, 1.35, z + 0.045, 0.03, 2.5, 0.01, 'iron')
    b.box(0.16, 1.15, z + 0.06, 0.06, 0.16, 0.04, 'iron')
  }
  b.box(0, (FOOT + 0.1) / 2, half + 0.45, 2.1, 0.1 - FOOT, 0.9, 'flint')
  return b.build()
}
