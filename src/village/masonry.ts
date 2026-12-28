import * as THREE from 'three'
import { noise2, smooth } from './land'

export const PART = { wall: 0, thatch: 1, timber: 2, glass: 3, brick: 4, painted: 5, flint: 6, iron: 7, cloth: 8, tile: 9, plain: 10, solar: 11 } as const
export type Part = keyof typeof PART

type Vec = [number, number, number]

export class Builder {
  positions: number[] = []
  normals: number[] = []
  parts: number[] = []
  coords: number[] = []
  shade: number[] = []
  indices: number[] = []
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
    return this.positions.length / 3 - 1
  }

  quad(a: Vec, b: Vec, c: Vec, d: Vec, part: Part, uv: [number, number, number, number] = [0, 0, 1, 1], ao: [number, number, number, number] = [1, 1, 1, 1]) {
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const ad = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]
    const n: Vec = [ab[1] * ad[2] - ab[2] * ad[1], ab[2] * ad[0] - ab[0] * ad[2], ab[0] * ad[1] - ab[1] * ad[0]]
    const length = Math.hypot(...n) || 1
    n[0] /= length; n[1] /= length; n[2] /= length
    const i0 = this.vertex(a, n, part, uv[0], uv[1], ao[0])
    const i1 = this.vertex(b, n, part, uv[2], uv[1], ao[1])
    const i2 = this.vertex(c, n, part, uv[2], uv[3], ao[2])
    const i3 = this.vertex(d, n, part, uv[0], uv[3], ao[3])
    this.indices.push(i0, i1, i2, i0, i2, i3)
  }

  box(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, part: Part, taper = 0) {
    const x = sx / 2
    const y = sy / 2
    const z = sz / 2
    const tx = x - taper
    const tz = z - taper
    const b0 = cy - y
    const t0 = cy + y
    this.quad([cx - x, b0, cz + z], [cx + x, b0, cz + z], [cx + tx, t0, cz + tz], [cx - tx, t0, cz + tz], part, [0, 0, sx, sy], [0.7, 0.7, 1, 1])
    this.quad([cx + x, b0, cz - z], [cx - x, b0, cz - z], [cx - tx, t0, cz - tz], [cx + tx, t0, cz - tz], part, [0, 0, sx, sy], [0.7, 0.7, 1, 1])
    this.quad([cx + x, b0, cz + z], [cx + x, b0, cz - z], [cx + tx, t0, cz - tz], [cx + tx, t0, cz + tz], part, [0, 0, sz, sy], [0.7, 0.7, 1, 1])
    this.quad([cx - x, b0, cz - z], [cx - x, b0, cz + z], [cx - tx, t0, cz + tz], [cx - tx, t0, cz - tz], part, [0, 0, sz, sy], [0.7, 0.7, 1, 1])
    this.quad([cx - tx, t0, cz + tz], [cx + tx, t0, cz + tz], [cx + tx, t0, cz - tz], [cx - tx, t0, cz - tz], part, [0, 0, sx, sz])
  }

  build() {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3))
    geometry.setAttribute('aPart', new THREE.Float32BufferAttribute(this.parts, 1))
    geometry.setAttribute('aCoord', new THREE.Float32BufferAttribute(this.coords, 2))
    geometry.setAttribute('aShade', new THREE.Float32BufferAttribute(this.shade, 1))
    geometry.setIndex(this.indices)
    return geometry
  }
}

type Opening = { at: number; width: number; base: number; top: number; kind: 'window' | 'door' }
type Eyebrow = { at: number; side: 1 | -1; width: number; lift: number }

type Cottage = {
  length: number
  width: number
  eaves: number
  pitch: number
  hips: [number, number]
  thickness: number
  overhang: number
  eyebrows: Eyebrow[]
  front: Opening[]
  back: Opening[]
  chimneys: Array<{ at: number; height: number; heavy: number }>
  seed: number
  roof?: Part
  wall?: Part
}

const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)

const wallRun = (b: Builder, spec: Cottage, width: number, top: (u: number) => number, openings: Opening[], part: Part, plinth: number) => {
  const cuts = new Set<number>([0, width])
  for (let u = 0.7; u < width; u += 0.7) cuts.add(u)
  for (const opening of openings) { cuts.add(opening.at - opening.width / 2); cuts.add(opening.at + opening.width / 2) }
  const columns = [...cuts].sort((left, right) => left - right).filter((value, index, all) => index === 0 || value - all[index - 1] > 0.02)
  const rows = [-plinth, 0, 0.45, 0.95, 1.45, 1.95]
  const belly = (u: number, y: number): Vec => {
    const hold = smooth(0, 0.7, u) * smooth(0, 0.7, width - u)
    const bulge = (noise2(u * 0.5 + spec.seed, y * 0.6 + spec.seed) - 0.5) * 0.05 * hold
    const flare = 0.05 * (1 - smooth(-0.1, 0.8, y)) * hold
    return [u, y, bulge + flare]
  }
  const shadeAt = (y: number, ceiling: number) => (0.58 + 0.42 * smooth(0, 0.9, y)) * (0.52 + 0.48 * smooth(0, 0.8, ceiling - y))
  for (let index = 0; index < columns.length - 1; index += 1) {
    const u0 = columns[index]
    const u1 = columns[index + 1]
    const mid = (u0 + u1) / 2
    const holes = openings.filter((opening) => mid > opening.at - opening.width / 2 && mid < opening.at + opening.width / 2)
    const t0 = top(u0)
    const t1 = top(u1)
    const low = Math.min(t0, t1)
    const spans: number[] = [...rows.filter((y) => y < low - 0.15)]
    for (const hole of holes) spans.push(hole.base, hole.top)
    for (let y = 2.5; y < low - 0.3; y += 0.7) spans.push(y)
    spans.sort((left, right) => left - right)
    for (let row = 0; row < spans.length; row += 1) {
      const y0 = spans[row]
      const last = row === spans.length - 1
      const ya = last ? t0 : spans[row + 1]
      const yb = last ? t1 : spans[row + 1]
      if (ya - y0 < 0.01) continue
      const my = (y0 + Math.min(ya, yb)) / 2
      if (holes.some((hole) => my > hole.base && my < hole.top)) continue
      const p0 = belly(u0, y0)
      const p1 = belly(u1, y0)
      const p2 = belly(u1, yb)
      const p3 = belly(u0, ya)
      b.quad(p0, p1, p2, p3, y0 < -0.01 ? 'flint' : part, [u0, y0, u1, ya], [shadeAt(y0, t0), shadeAt(y0, t1), shadeAt(yb, t1), shadeAt(ya, t0)])
    }
  }
  for (const opening of openings) {
    const l = opening.at - opening.width / 2
    const r = opening.at + opening.width / 2
    const inset = -0.24
    const out = 0.07
    b.quad([l, opening.base, out], [l, opening.base, inset], [l, opening.top, inset], [l, opening.top, out], part, [0, 0, 0.3, 1], [0.8, 0.45, 0.45, 0.8])
    b.quad([r, opening.base, inset], [r, opening.base, out], [r, opening.top, out], [r, opening.top, inset], part, [0, 0, 0.3, 1], [0.45, 0.8, 0.8, 0.45])
    b.quad([l, opening.top, inset], [r, opening.top, inset], [r, opening.top, out], [l, opening.top, out], part, [0, 0, 1, 0.3], [0.35, 0.35, 0.6, 0.6])
    if (opening.kind === 'window') {
      b.box(opening.at, opening.base - 0.03, -0.02, opening.width + 0.16, 0.07, 0.3, 'plain')
      b.quad([l, opening.base, inset], [r, opening.base, inset], [r, opening.top, inset], [l, opening.top, inset], 'glass', [l, opening.base, r, opening.top])
      const height = opening.top - opening.base
      for (const bar of opening.width > 1.6 ? [0, 0.33, 0.67, 1] : [0, 1]) b.box(l + opening.width * bar, opening.base + height / 2, inset + 0.03, bar === 0 || bar === 1 ? 0.1 : 0.06, height, 0.07, 'painted')
      for (const bar of [0.02, 0.98]) b.box(opening.at, opening.base + height * bar, inset + 0.035, opening.width, 0.09, 0.06, 'painted')
    } else {
      b.box(opening.at, opening.base + (opening.top - opening.base) / 2, inset + 0.05, opening.width, opening.top - opening.base, 0.08, 'cloth')
      b.box(opening.at, opening.base + 1.62, inset + 0.1, opening.width * 0.5, 0.5, 0.03, 'glass')
      b.box(opening.at, -0.02, 0.32, opening.width + 0.5, 0.18, 0.7, 'flint')
      b.box(opening.at, opening.top + 0.07, 0.03, opening.width + 0.34, 0.15, 0.14, 'plain')
      for (const side of [-1, 1]) b.box(opening.at + side * (opening.width / 2 + 0.085), opening.top / 2, 0.03, 0.17, opening.top, 0.12, 'plain')
      b.box(opening.at + opening.width * 0.34, 1.02, inset + 0.12, 0.05, 0.16, 0.05, 'iron')
    }
  }
}

export const roofline = (spec: Cottage) => {
  const slope = Math.tan((spec.pitch * Math.PI) / 180)
  const halfW = spec.width / 2 + spec.overhang
  const halfL = spec.length / 2 + spec.overhang
  const ridge = spec.eaves + halfW * slope + 0.12
  const rise = ridge - spec.eaves
  return (x: number, z: number) => {
    const main = ridge - Math.sqrt(z * z + (spec.roof === 'tile' ? 0.0004 : 0.12)) * slope + (spec.roof === 'tile' ? 0.02 : 0.346) * slope
    const end = x < 0 ? spec.hips[0] : spec.hips[1]
    const hip = spec.eaves + rise * end + (halfL - Math.abs(x)) * 1.75
    let y = end >= 1 ? main : smin(main, hip, 0.9)
    y -= (spec.roof === 'tile' ? 0 : 0.07) * (1 - (x / halfL) ** 2) * smooth(spec.eaves + rise * 0.4, ridge, y)
    if (spec.roof !== 'tile') y += (noise2(x * 0.42 + spec.seed, z * 0.42) - 0.5) * 0.1
    for (const brow of spec.eyebrows) {
      if (Math.sign(z || 1) !== brow.side) continue
      const across = (x - brow.at) / brow.width
      const crown = spec.eaves + brow.lift - across * across * brow.lift * 1.5 + (halfW - Math.abs(z)) * 0.42
      y = smax(y, crown, 0.55)
    }
    return y
  }
}

const thatch = (b: Builder, spec: Cottage) => {
  const surface = roofline(spec)
  const halfW = spec.width / 2 + spec.overhang
  const halfL = spec.length / 2 + spec.overhang
  const nx = Math.max(16, Math.round((halfL * 2) / 0.42))
  const nz = Math.max(14, Math.round((halfW * 2) / 0.36))
  const part = spec.roof ?? 'thatch'
  const point = (i: number, j: number) => {
    const s = (i / nx) * 2 - 1
    const t = (j / nz) * 2 - 1
    const corner = spec.roof === 'tile' ? 0 : Math.max(0, Math.abs(s) - 0.72) * Math.max(0, Math.abs(t) - 0.6) * 0.5
    return { x: s * halfL * (1 - corner * 0.55), z: t * halfW * (1 - corner * 0.7) }
  }
  const start = b.positions.length / 3
  const row = nx + 1
  const slopeLength = (z: number) => (halfW - Math.abs(z)) * 1.56
  for (let j = 0; j <= nz; j += 1) for (let i = 0; i <= nx; i += 1) {
    const { x, z } = point(i, j)
    b.vertex([x, surface(x, z), z], [0, 1, 0], part, x, slopeLength(z), 1)
  }
  for (let j = 0; j < nz; j += 1) for (let i = 0; i < nx; i += 1) {
    const a = start + j * row + i
    b.indices.push(a, a + row, a + 1, a + 1, a + row, a + row + 1)
  }
  const loop: number[] = []
  for (let i = 0; i <= nx; i += 1) loop.push(i + nz * row)
  for (let j = nz - 1; j >= 0; j -= 1) loop.push(nx + j * row)
  for (let i = nx - 1; i >= 0; i -= 1) loop.push(i)
  for (let j = 1; j < nz; j += 1) loop.push(j * row)
  const rings = [
    { grow: 0.07, drop: spec.thickness * 0.45, ao: 0.85 },
    { grow: -0.05, drop: spec.thickness, ao: 0.42 },
    { grow: -0.55, drop: spec.thickness * 0.72, ao: 0.28 },
  ]
  let previous = loop.map((slot) => start + slot)
  for (const ring of rings) {
    const next = loop.map((slot) => {
      const i = slot % row
      const j = Math.floor(slot / row)
      const { x, z } = point(i, j)
      const length = Math.hypot(x / halfL, z / halfW) || 1
      const ox = (Math.abs(x) > halfL * 0.93 ? Math.sign(x) : (x / halfL / length) * 0.2) * ring.grow
      const oz = (Math.abs(z) > halfW * 0.93 ? Math.sign(z) : (z / halfW / length) * 0.2) * ring.grow
      return b.vertex([x + ox, surface(x, z) - ring.drop, z + oz], [0, -1, 0], part, x + z, -ring.drop, ring.ao)
    })
    for (let index = 0; index < loop.length; index += 1) {
      const wrap = (index + 1) % loop.length
      b.indices.push(previous[index], next[index], previous[wrap], previous[wrap], next[index], next[wrap])
    }
    previous = next
  }
  return { start, end: b.positions.length / 3 }
}

const relaxNormals = (geometry: THREE.BufferGeometry, ranges: Array<{ start: number; end: number }>) => {
  const position = geometry.getAttribute('position')
  const normal = geometry.getAttribute('normal')
  const index = geometry.getIndex()!
  const inRange = (value: number) => ranges.some((range) => value >= range.start && value < range.end)
  const sums = new Map<number, THREE.Vector3>()
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  for (let face = 0; face < index.count; face += 3) {
    const [i, j, k] = [index.getX(face), index.getX(face + 1), index.getX(face + 2)]
    if (!inRange(i)) continue
    a.fromBufferAttribute(position, i)
    b.fromBufferAttribute(position, j).sub(a)
    c.fromBufferAttribute(position, k).sub(a)
    b.cross(c)
    for (const slot of [i, j, k]) sums.set(slot, (sums.get(slot) ?? new THREE.Vector3()).add(b))
  }
  for (const [slot, sum] of sums) { sum.normalize(); normal.setXYZ(slot, sum.x, sum.y, sum.z) }
}

const ridgeRoll = (b: Builder, spec: Cottage) => {
  const surface = roofline(spec)
  const halfL = spec.length / 2 + spec.overhang
  const from = -halfL + 0.9 + (1 - spec.hips[0]) * 2.1
  const to = halfL - 0.9 - (1 - spec.hips[1]) * 2.1
  const steps = Math.max(8, Math.round((to - from) / 0.36))
  const start = b.positions.length / 3
  const profile = [-1.02, -0.86, -0.4, 0, 0.4, 0.86, 1.02]
  for (let i = 0; i <= steps; i += 1) {
    const x = from + ((to - from) * i) / steps
    for (const p of profile) {
      const scallop = Math.abs(p) > 0.8 ? (0.72 + 0.28 * Math.abs(Math.sin((i / 3) * Math.PI))) : 1
      const z = p * scallop
      const lift = Math.abs(p) > 1 ? -0.03 : 0.12
      b.vertex([x, surface(x, z) + lift, z], [0, 1, 0], 'thatch', x + 40, 9 - Math.abs(z), Math.abs(p) > 1 ? 0.5 : 1)
    }
  }
  for (let i = 0; i < steps; i += 1) for (let j = 0; j < profile.length - 1; j += 1) {
    const at = start + i * profile.length + j
    b.indices.push(at, at + 1, at + profile.length, at + profile.length, at + 1, at + profile.length + 1)
  }
  return { start, end: b.positions.length / 3 }
}

const chimney = (b: Builder, x: number, z: number, base: number, top: number, heavy: number) => {
  const height = top - base
  b.box(x, base + height / 2, z, 0.9 * heavy, height, 0.72 * heavy, 'wall')
  b.box(x, top + 0.05, z, 1.02 * heavy, 0.1, 0.84 * heavy, 'flint')
  for (const side of heavy > 1.1 ? [-0.22, 0.22] : [0]) b.box(x + side, top + 0.26, z, 0.24, 0.34, 0.24, 'brick', 0.03)
}

const glazedGable = (b: Builder, spec: Cottage, half: number, peak: number, base = 0.12) => {
  const slope = Math.tan((spec.pitch * Math.PI) / 180)
  const shoulder = peak - half * slope
  const z = 0.13
  const n = 4
  for (let index = 0; index < n; index += 1) {
    const x0 = -half + (index / n) * half * 2
    const x1 = -half + ((index + 1) / n) * half * 2
    const t0 = peak - Math.abs(x0) * slope
    const t1 = peak - Math.abs(x1) * slope
    b.quad([x0, base, z], [x1, base, z], [x1, t1, z], [x0, t0, z], 'glass', [x0, base, x1, (t0 + t1) / 2])
  }
  for (let index = 0; index <= n; index += 1) {
    const x = -half + (index / n) * half * 2
    const top = peak - Math.abs(x) * slope
    b.box(x, (base + top) / 2, z + 0.03, index === 0 || index === n ? 0.13 : 0.07, top - base, 0.12, 'painted')
  }
  b.box(0, base + 2.35, z + 0.03, half * 2, 0.12, 0.12, 'painted')
  b.box(0, base, z + 0.03, half * 2 + 0.13, 0.12, 0.12, 'painted')
  const run = Math.hypot(half, peak - shoulder)
  for (const side of [-1, 1]) {
    b.push((side * half) / 2, (peak + shoulder) / 2, z + 0.03, 0, 0, side * -((spec.pitch * Math.PI) / 180))
    b.box(0, 0, 0, run, 0.13, 0.12, 'painted')
    b.pop()
  }
}

type Extras = { deck?: { at: number; length: number; depth: number }; solar?: { at: number; length: number }; gable?: { half: number; peak: number } }

export const cottage = (spec: Cottage, extras: Extras = {}) => {
  const b = new Builder()
  const surface = roofline(spec)
  const halfL = spec.length / 2
  const halfW = spec.width / 2
  const part = spec.wall ?? 'wall'
  const under = (x: number, z: number) => surface(x, z) - spec.thickness * 0.7
  b.push(-halfL, 0, halfW, 0)
  wallRun(b, spec, spec.length, (u) => under(u - halfL, halfW - 0.05), spec.front, part, 1.8)
  b.pop()
  b.push(halfL, 0, -halfW, Math.PI)
  wallRun(b, spec, spec.length, (u) => under(halfL - u, -halfW + 0.05), spec.back, part, 1.8)
  b.pop()
  b.push(halfL, 0, halfW, Math.PI / 2)
  wallRun(b, spec, spec.width, (u) => under(halfL - 0.05, halfW - u), [], part, 1.8)
  b.pop()
  if (extras.gable) {
    b.push(halfL, 0, 0, Math.PI / 2)
    glazedGable(b, spec, extras.gable.half, extras.gable.peak)
    b.pop()
  }
  b.push(-halfL, 0, -halfW, -Math.PI / 2)
  wallRun(b, spec, spec.width, (u) => under(-halfL + 0.05, u - halfW), [{ at: spec.width / 2, width: 1.5, base: 0.9, top: 2.15, kind: 'window' }], part, 1.8)
  b.pop()
  const ranges = [thatch(b, spec)]
  if ((spec.roof ?? 'thatch') === 'thatch') ranges.push(ridgeRoll(b, spec))
  const ridge = surface(0, 0)
  for (const stack of spec.chimneys) chimney(b, stack.at, 0.02, ridge - 1.8, ridge + stack.height, stack.heavy)
  if (extras.deck) {
    const { at, length, depth } = extras.deck
    b.box(at, 0.06, halfW + depth / 2, length, 0.22, depth, 'timber')
    b.box(at, -0.8, halfW + depth / 2, length - 0.3, 1.5, depth - 0.3, 'flint')
  }
  if (extras.solar) {
    const pitch = (spec.pitch * Math.PI) / 180
    const z = halfW * 0.5
    b.push(extras.solar.at, surface(extras.solar.at, z) + 0.1, z, 0, pitch)
    b.box(0, 0, 0, extras.solar.length, 0.07, 2, 'solar')
    b.pop()
  }
  const geometry = b.build()
  relaxNormals(geometry, ranges)
  return geometry
}

const brow = (at: number, side: 1 | -1, width = 1.25, lift = 1.25): Eyebrow => ({ at, side, width, lift })
const pane = (at: number, base = 0.95, top = 1.95, width = 0.95): Opening => ({ at, width, base, top, kind: 'window' })
const door = (at: number, width = 1.05): Opening => ({ at, width, base: 0, top: 2.15, kind: 'door' })

export const longCottage = () => cottage({
  length: 11.6, width: 6, eaves: 3.5, pitch: 47, hips: [1, 1], thickness: 0.4, overhang: 0.5, seed: 3.1,
  eyebrows: [brow(-2.9, 1, 1.35, 1.15), brow(2.6, 1, 1.35, 1.15)],
  front: [pane(2.9, 0.35, 2.2, 1.9), pane(2.9, 3.3, 4.15, 1.3), door(5.8), pane(8.4, 0.35, 2.2, 1.9), pane(8.4, 3.3, 4.15, 1.3)],
  back: [pane(3, 0.9, 2.15, 1.4), pane(6, 0.9, 2.15, 1.4), pane(9, 0.9, 2.15, 1.4)],
  chimneys: [{ at: -4.2, height: 0.95, heavy: 1 }],
}, { gable: { half: 1.9, peak: 5.5 }, deck: { at: 3, length: 5.2, depth: 2.3 } })

export const smallCottage = () => cottage({
  length: 8.6, width: 5.2, eaves: 2.9, pitch: 45, hips: [1, 1], thickness: 0.16, overhang: 0.28, seed: 8.4, roof: 'tile',
  eyebrows: [],
  front: [door(2), pane(5.7, 0.25, 2.25, 2.7)],
  back: [pane(2.4, 0.9, 2.15, 1.3), pane(5.9, 0.9, 2.15, 1.3)],
  chimneys: [{ at: -2.9, height: 0.75, heavy: 0.8 }],
}, { gable: { half: 1.65, peak: 4.7 }, solar: { at: 1.1, length: 3.7 } })

export const barn = () => cottage({
  length: 10.5, width: 5.4, eaves: 2.7, pitch: 38, hips: [1, 1], thickness: 0.16, overhang: 0.24, seed: 14.9, wall: 'timber', roof: 'tile',
  eyebrows: [],
  front: [pane(2.6, 0.1, 2.3, 2.6), door(5.4), pane(8, 0.1, 2.3, 2.2)],
  back: [pane(5.2, 1.3, 2.1, 3)],
  chimneys: [],
}, { gable: { half: 1.9, peak: 4.2 }, solar: { at: 0, length: 5.6 }, deck: { at: -0.6, length: 6, depth: 2 } })

export const hall = () => cottage({
  length: 17, width: 7.8, eaves: 4.1, pitch: 46, hips: [1, 1], thickness: 0.42, overhang: 0.6, seed: 21.7,
  eyebrows: [],
  front: [pane(2.4, 0.3, 2.9, 1.7), pane(5, 0.3, 2.9, 1.7), door(8.5, 2), pane(12, 0.3, 2.9, 1.7), pane(14.6, 0.3, 2.9, 1.7)],
  back: [pane(4, 0.8, 2.6, 1.8), pane(8.5, 0.8, 2.6, 1.8), pane(13, 0.8, 2.6, 1.8)],
  chimneys: [],
}, { gable: { half: 2.7, peak: 7.1 }, deck: { at: 0, length: 15, depth: 3 } })

export const church = () => {
  const b = new Builder()
  b.box(0, 8.4, 0, 3.7, 20, 3.7, 'plain', 0.2)
  for (let side = 0; side < 4; side += 1) {
    b.push(0, 0, 0, (side * Math.PI) / 2)
    b.quad([-0.72, 14.2, 1.71], [0.72, 14.2, 1.71], [0.72, 17.2, 1.68], [-0.72, 17.2, 1.68], 'iron')
    for (const x of [-0.72, 0, 0.72]) b.box(x, 15.7, 1.73, 0.11, 3.1, 0.12, 'painted')
    b.quad([-2.05, 18.35, 2.05], [2.05, 18.35, 2.05], [0, 25.6, 0], [0, 25.6, 0], 'tile', [0, 0, 4, 8])
    b.quad([-2.05, 18.35, -2.05], [2.05, 18.35, -2.05], [2.05, 18.35, 2.05], [-2.05, 18.35, 2.05], 'plain')
    b.pop()
  }
  b.box(0, 1.15, 1.86, 1.3, 2.3, 0.12, 'cloth')
  b.box(0, 26, 0, 0.09, 1.3, 0.09, 'iron')
  return b.build()
}
