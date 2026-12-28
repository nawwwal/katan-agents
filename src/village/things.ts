import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { paint, type Air } from './light'
import { seeded } from './noise'
import { RUBBLE, stoneScan } from './homes'

type Rgb = [number, number, number]

export const SLOT = { fixed: 0, tint: 1, skin: 2, hair: 3, top: 4, bottom: 5, glass: 6, cloth: 7, lamp: 8, paint: 9, cab: 10, rock: 11, wall: 12, oak: 13, tar: 14, fur: 15 } as const
type Slot = keyof typeof SLOT

export type Piece = { geometry: THREE.BufferGeometry; slot?: Slot; tone?: Rgb; limb?: number; joint?: Rgb; wear?: number; style?: number; bend?: (y: number) => number; shade?: (x: number, y: number, z: number) => Rgb; fold?: number[] }

export const WEAR = { jacket: 1, dress: 2, apron: 4, work: 8, hair: 16, child: 32, cap: 64, folk: 128 } as const

const place = (geometry: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z))
  return geometry
}
const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => place(new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz)
const rod = (r: number, h: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, r2 = r, sides = 8) => place(new THREE.CylinderGeometry(r2, r, h, sides), x, y, z, rx, ry, rz)
const ball = (rx: number, ry: number, rz: number, x = 0, y = 0, z = 0, detail = 12) => { const g = new THREE.SphereGeometry(1, detail, Math.max(6, detail * 0.66)); g.scale(rx, ry, rz); return place(g, x, y, z) }
const soft = (w: number, h: number, d: number, r: number, x = 0, y = 0, z = 0) => {
  const shape = new THREE.Shape()
  const a = w / 2 - r
  const b = h / 2 - r
  shape.absarc(a, b, r, 0, Math.PI / 2)
  shape.absarc(-a, b, r, Math.PI / 2, Math.PI)
  shape.absarc(-a, -b, r, Math.PI, Math.PI * 1.5)
  shape.absarc(a, -b, r, Math.PI * 1.5, Math.PI * 2)
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.01, d - r), bevelEnabled: true, bevelSize: r * 0.5, bevelThickness: r * 0.5, bevelSegments: 2, curveSegments: 5 })
  g.translate(0, 0, -(d - r) / 2)
  return place(g, x, y, z)
}
const torus = (r: number, t: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sides = 6, segments = 20) => place(new THREE.TorusGeometry(r, t, sides, segments), x, y, z, rx, ry, rz)

export const bind = (pieces: Piece[]) => {
  const parts = pieces.map(({ geometry, slot = 'fixed', tone = [0.5, 0.5, 0.5], limb = 0, joint = [0, 0, 0], wear = 0, style = 0, bend, shade, fold }) => {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry
    const count = flat.getAttribute('position').count
    const clean = new THREE.BufferGeometry()
    const at = flat.getAttribute('position')
    const facing = flat.getAttribute('normal')
    if (fold) for (let index = 0; index < count; index += 1) {
      const y = at.getY(index)
      const tilt = fold.reduce((sum, centre) => sum + Math.sin((y - centre) * 95 + Math.atan2(at.getX(index), at.getZ(index)) * 2) * Math.max(0, 1 - Math.abs(y - centre) / 0.085), 0) * 0.32
      const x = facing.getX(index)
      const up = facing.getY(index) + tilt
      const z = facing.getZ(index)
      const length = Math.hypot(x, up, z) || 1
      facing.setXYZ(index, x / length, up / length, z / length)
    }
    clean.setAttribute('position', at)
    clean.setAttribute('normal', facing)
    clean.setAttribute('aTone', new THREE.Float32BufferAttribute(Array.from({ length: count }, (_, index) => (shade ? shade(at.getX(index), at.getY(index), at.getZ(index)) : tone)).flat(), 3))
    clean.setAttribute('aSlot', new THREE.Float32BufferAttribute(new Float32Array(count).fill(SLOT[slot] + (style ? 8 + style : wear ? Math.log2(wear) + 1 : 0) * 16), 1))
    clean.setAttribute('aLimb', new THREE.Float32BufferAttribute(new Float32Array(count).fill(limb), 1))
    clean.setAttribute('aJoint', new THREE.Float32BufferAttribute(Array.from({ length: count }, (_, index) => (bend ? [bend(at.getY(index)), joint[1], joint[2]] : joint)).flat(), 3))
    return clean
  })
  const merged = mergeGeometries(parts, false)!
  for (const part of parts) part.dispose()
  return merged
}

const WHITE: Rgb = [0.84, 0.84, 0.80]
const CREAM: Rgb = [0.80, 0.74, 0.60]
const DARK: Rgb = [0.045, 0.05, 0.055]
const TYRE: Rgb = [0.03, 0.03, 0.033]
const STEEL: Rgb = [0.36, 0.38, 0.40]
const OAK: Rgb = [0.52, 0.35, 0.19]
const LEAF: Rgb = [0.10, 0.20, 0.05]
const SILVER: Rgb = [0.62, 0.64, 0.66]
const BLACK: Rgb = [0.018, 0.02, 0.022]
const RED: Rgb = [0.55, 0.035, 0.025]
const PINE: Rgb = [0.60, 0.43, 0.24]
const PAPER: Rgb = [0.82, 0.80, 0.72]

type Vec = [number, number, number]
type Ring = [y: number, rx: number, rz: number, cx?: number, cz?: number]

const sheet = (grid: Vec[][], closed: boolean, caps: boolean) => {
  const across = grid[0].length
  const points = grid.flat()
  const index: number[] = []
  for (let row = 0; row + 1 < grid.length; row += 1) for (let col = 0; col < (closed ? across : across - 1); col += 1) {
    const a = row * across + col
    const b = row * across + ((col + 1) % across)
    index.push(a, b, b + across, a, b + across, a + across)
  }
  if (caps) for (const [row, flip] of [[0, true], [grid.length - 1, false]] as const) {
    const middle = grid[row].reduce<Vec>((sum, point) => [sum[0] + point[0] / across, sum[1] + point[1] / across, sum[2] + point[2] / across], [0, 0, 0])
    const at = points.push(middle) - 1
    for (let col = 0; col < across; col += 1) {
      const a = row * across + col
      const b = row * across + ((col + 1) % across)
      index.push(at, flip ? b : a, flip ? a : b)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

const loft = (rings: Ring[], sides = 10, caps = true, from = 0, to = Math.PI * 2) => {
  const closed = to - from > 6.2
  const steps = closed ? sides : sides + 1
  return sheet(rings.map(([y, rx, rz, cx = 0, cz = 0]) => Array.from({ length: steps }, (_, col): Vec => {
    const angle = from + ((to - from) * col) / sides
    return [cx + Math.sin(angle) * rx, y, cz + Math.cos(angle) * rz]
  })), closed, caps && closed)
}

const tube = (a: Vec, b: Vec, r0: number, r1 = r0, sides = 7, round = true) => {
  const along = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  const length = along.length()
  const g = loft(round
    ? [[0, r0 * 0.6, r0 * 0.6], [Math.min(length * 0.2, r0 * 0.5), r0, r0], [length - Math.min(length * 0.2, r1 * 0.5), r1, r1], [length, r1 * 0.6, r1 * 0.6]]
    : [[0, r0, r0], [length, r1, r1]], sides)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize()))
  g.translate(...a)
  return g
}

const egg = (rx: number, ry: number, rz: number, x = 0, y = 0, z = 0, sides = 8) => loft([
  [y - ry, rx * 0.35, rz * 0.35, x, z], [y - ry * 0.68, rx * 0.78, rz * 0.78, x, z], [y, rx, rz, x, z], [y + ry * 0.68, rx * 0.78, rz * 0.78, x, z], [y + ry, rx * 0.35, rz * 0.35, x, z],
], sides)

const nub = (rx: number, ry: number, rz: number, x: number, y: number, z: number, detail: 0 | 1 = 0) => {
  const g = detail ? new THREE.IcosahedronGeometry(1, 0) : new THREE.OctahedronGeometry(1, 0)
  g.scale(rx, ry, rz)
  return place(g, x, y, z)
}

const slab = (profile: Array<[number, number]>, width: number, bevel: number) => {
  const shape = new THREE.Shape(profile.map(([z, y]) => new THREE.Vector2(z, y)))
  const g = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 4 })
  g.translate(0, 0, -(width - bevel * 2) / 2)
  g.rotateY(-Math.PI / 2)
  return g
}

const soften = (from: number, to: number) => (y: number) => {
  const t = Math.min(1, Math.max(0, (y - from) / (to - from)))
  return t * t * (3 - 2 * t)
}
const KNEE = soften(0.59, 0.41)
const ELBOW = soften(1.19, 1.06)

const HEAD: Array<[number, number, number, number]> = [[1.512, 0.022, 0.028, 0.030], [1.530, 0.052, 0.062, 0.019], [1.548, 0.066, 0.076, 0.013], [1.566, 0.075, 0.085, 0.009], [1.592, 0.083, 0.093, 0.004], [1.624, 0.090, 0.098, 0], [1.650, 0.092, 0.100, -0.003], [1.690, 0.089, 0.098, -0.005], [1.720, 0.076, 0.085, -0.007], [1.742, 0.054, 0.060, -0.008], [1.755, 0.022, 0.025, -0.008]]

const headAt = (y: number): [number, number, number] => {
  let next = 1
  while (next < HEAD.length - 1 && HEAD[next][0] < y) next += 1
  const a = HEAD[next - 1]
  const b = HEAD[next]
  const t = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0])))
  return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t]
}

const bump = (value: number, centre: number, reach: number) => Math.max(0, 1 - Math.abs(value - centre) / reach)

const skull = () => {
  const half = [0, 0.13, 0.25, 0.36, 0.48, 0.66, 0.98, 1.55, 2.25, Math.PI]
  const angles = [...half, ...half.slice(1, -1).reverse().map((angle) => Math.PI * 2 - angle)]
  const rows = [1.512, 1.530, 1.548, 1.560, 1.567, 1.576, 1.592, 1.610, 1.625, 1.637, 1.649, 1.659, 1.690, 1.720, 1.742, 1.755]
  return sheet(rows.map((y) => angles.map((angle): Vec => {
    const [rx, rz, cz] = headAt(y)
    const off = Math.abs(angle > Math.PI ? angle - Math.PI * 2 : angle)
    const socket = bump(y, 1.637, 0.016) * bump(off, 0.36, 0.26) * -0.009
    const nose = bump(off, 0, 0.22) * (bump(y, 1.592, 0.022) * 0.019 + bump(y, 1.616, 0.034) * 0.010)
    const brow = bump(y, 1.652, 0.012) * bump(off, 0.3, 0.45) * 0.005
    const cheek = bump(y, 1.600, 0.030) * bump(off, 0.62, 0.36) * 0.003
    const lips = bump(y, 1.567, 0.012) * bump(off, 0, 0.3) * 0.004
    const chin = bump(y, 1.532, 0.018) * bump(off, 0, 0.4) * 0.005
    const extra = socket + nose + brow + cheek + lips + chin
    return [Math.sin(angle) * (rx + extra), y, cz + Math.cos(angle) * (rz + extra)]
  })), true, true)
}

const strands = (x: number, y: number, z: number): Rgb => [Math.atan2(x, z), y, 0]

const WORN = { longLeg: 6, bareLeg: 7, hood: 8, zip: 9, gilet: 10, backpack: 11, tote: 12, shades: 13, wellies: 14, trainers: 15, shoes: 16 } as const

const parted = () => {
  const cols = 20
  return sheet([0, 0.2, 0.45, 0.7, 0.9, 1].map((t) => Array.from({ length: cols }, (_, col): Vec => {
    const angle = (col / cols) * Math.PI * 2
    const front = Math.max(0, Math.cos(angle))
    const back = Math.max(0, -Math.cos(angle))
    const sweep = front * front * front * Math.max(0, -Math.sin(angle - 0.5)) * 0.045
    const floor = 1.652 + front * front * 0.066 - back * 0.076 - sweep + (Math.abs(Math.sin(angle)) > 0.9 ? -0.012 : 0)
    const y = floor + (1.766 - floor) * t
    const [rx, rz, cz] = headAt(Math.min(1.75, Math.max(1.57, y)))
    const parting = Math.max(0, 1 - Math.abs(angle - 0.63) / 0.34)
    const volume = t === 1 ? 0.22 : t > 0.8 ? 1.1 - parting * 0.14 + Math.max(0, -Math.sin(angle)) * 0.1 : 1.085 - (back + Math.abs(Math.sin(angle))) * (t < 0.3 ? 0.045 : 0)
    return [Math.sin(angle) * (rx + 0.004) * volume, y + (t > 0.8 && t < 1 ? Math.max(0, -Math.sin(angle)) * 0.012 - parting * 0.008 : 0), cz + Math.cos(angle) * (rz + 0.004) * volume]
  })), true, false)
}

const bob = () => sheet([0, 0.16, 0.34, 0.55, 0.76, 0.9, 1].map((t) => Array.from({ length: 22 }, (_, col): Vec => {
  const angle = (col / 22) * Math.PI * 2
  const face = Math.cos(angle) > 0.74
  const floor = face ? 1.688 + Math.sin(angle) * 0.022 : 1.548 + 0.012 * Math.sin(col * 2.6) + Math.max(0, Math.cos(angle)) * 0.035
  const y = floor + (1.776 - floor) * t
  const [rx, rz, cz] = headAt(Math.min(1.75, Math.max(1.57, y)))
  const swell = t === 1 ? 0.2 : t > 0.85 ? 0.86 : t > 0.7 ? 1.08 : t < 0.1 ? 1.06 : 1.15 + 0.025 * Math.sin(col * 4.1)
  return [Math.sin(angle) * (rx + 0.005) * swell, y, cz + Math.cos(angle) * (rz + 0.005) * swell]
})), true, false)

const complexion = (x: number, y: number, z: number): Rgb => {
  const off = Math.abs(Math.atan2(x, z))
  let tone: Rgb = [0.5, 0.5, 0.5]
  const mix = (with_: Rgb, amount: number) => { tone = [tone[0] + (with_[0] - tone[0]) * amount, tone[1] + (with_[1] - tone[1]) * amount, tone[2] + (with_[2] - tone[2]) * amount] }
  if (z < 0.03) return tone
  mix([0.40, 0.36, 0.35], bump(y, 1.637, 0.02) * bump(off, 0.36, 0.3))
  mix([0.34, 0.29, 0.27], bump(y, 1.637, 0.010) * bump(off, 0.36, 0.18))
  mix([0.36, 0.31, 0.28], bump(y, 1.656, 0.010) * bump(off, 0.36, 0.28))
  mix([0.47, 0.33, 0.32], bump(y, 1.567, 0.0085) * bump(off, 0, 0.30))
  mix([0.54, 0.43, 0.41], bump(y, 1.600, 0.028) * bump(off, 0.62, 0.34) * 0.8)
  mix([0.41, 0.37, 0.36], bump(y, 1.580, 0.006) * bump(off, 0, 0.2))
  return tone
}

const shell = (lift: number, low: (front: number, back: number, side: number) => number, puff: number, rows = 4, sides = 12) => sheet(Array.from({ length: rows + 1 }, (_, row) => row / rows).map((t) => Array.from({ length: sides }, (_, col): Vec => {
  const angle = (col / sides) * Math.PI * 2
  const floor = low(Math.max(0, Math.cos(angle)), Math.max(0, -Math.cos(angle)), Math.abs(Math.sin(angle)))
  const y = floor + (1.758 + lift - floor) * t
  const [rx, rz, cz] = headAt(Math.min(1.75, Math.max(1.56, y)))
  const swell = t === 1 ? 0.22 : t > 0.7 ? puff + 0.05 : puff
  return [Math.sin(angle) * (rx + 0.005) * swell, y, cz + Math.cos(angle) * (rz + 0.005) * swell]
})), true, false)

const curls = () => {
  const g = shell(0.028, (front, back) => 1.655 + front * front * 0.062 - back * 0.07, 1.2, 5, 16)
  const at = g.getAttribute('position')
  for (let index = 0; index < at.count; index += 1) {
    const wave = 1 + 0.07 * Math.sin(index * 2.4) * Math.cos(index * 1.3)
    at.setXYZ(index, at.getX(index) * wave, at.getY(index) + 0.006 * Math.sin(index * 3.7), at.getZ(index) * wave)
  }
  g.computeVertexNormals()
  return g
}

const HIPS: Ring[] = [[0.862, 0.085, 0.052], [0.895, 0.164, 0.098, 0, -0.004], [0.945, 0.173, 0.110, 0, -0.008], [0.99, 0.150, 0.100, 0, -0.002], [1.02, 0.142, 0.098]]
const TRUNK: Ring[] = [[1.02, 0.142, 0.098], [1.08, 0.140, 0.100], [1.16, 0.142, 0.106, 0, 0.004], [1.25, 0.160, 0.118, 0, 0.008], [1.33, 0.178, 0.114, 0, 0.004], [1.39, 0.186, 0.098], [1.438, 0.152, 0.080, 0, -0.006], [1.468, 0.096, 0.064, 0, -0.008], [1.488, 0.052, 0.050, 0, -0.004]]

const around = (rings: Ring[], grow: number, from = 0, to = rings.length): Ring[] => rings.slice(from, to).map(([y, rx, rz, cx = 0, cz = 0]) => [y, rx + grow, rz + grow, cx, cz])

export const person = () => {
  const neck: Vec = [0, 1.48, 0]
  const head = (geometry: THREE.BufferGeometry, slot: Slot, more: Partial<Piece> = {}): Piece => ({ geometry, slot, limb: 5, joint: neck, ...more })
  const limbs = ([-1, 1] as const).flatMap((side): Piece[] => {
    const left = side < 0
    const leg = { limb: left ? 1 : 2, joint: [0, 0.90, 0] as Vec, bend: KNEE }
    const foot = { limb: left ? 13 : 14, joint: [1, 0.90, 0] as Vec }
    const shade = (depth: number): Rgb => [depth, depth, depth]
    const arm = { limb: left ? 3 : 4, joint: [0, 1.40, 0] as Vec, bend: ELBOW }
    const hand = { limb: left ? 15 : 16, joint: [1, 1.40, 0] as Vec }
    const ring = (rows: Array<[number, number, number, number, number]>, sides: number) => loft(rows.map(([y, rx, rz, x, z]): Ring => [y, rx, rz, side * x, z]), sides, false)
    const sleeve = (grow: number): Array<[number, number, number, number, number]> => [[1.06, 0.036 + grow, 0.038 + grow, 0.224, -0.006], [1.12, 0.038 + grow, 0.041 + grow, 0.220, -0.008], [1.18, 0.040 + grow, 0.044 + grow, 0.213, -0.008], [1.26, 0.044 + grow, 0.049 + grow, 0.204, -0.006], [1.34, 0.049 + grow, 0.055 + grow, 0.188, -0.004], [1.39, 0.046 + grow, 0.054 + grow, 0.172, -0.004], [1.422, 0.032, 0.044, 0.158, -0.004], [1.440, 0.010, 0.022, 0.148, -0.004]]
    return [
      { geometry: ring([[0.54, 0.061, 0.064, 0.096, 0.004], [0.68, 0.070, 0.075, 0.093, 0.002], [0.82, 0.082, 0.087, 0.087, 0], [0.89, 0.070, 0.080, 0.082, -0.002], [0.93, 0.030, 0.042, 0.078, 0]], 8), slot: 'bottom', fold: [0.87], ...leg },
      { geometry: ring([[0.082, 0.050, 0.056, 0.108, -0.002], [0.12, 0.047, 0.051, 0.108, -0.008], [0.20, 0.049, 0.053, 0.108, -0.010], [0.34, 0.059, 0.066, 0.104, -0.014], [0.44, 0.056, 0.060, 0.101, -0.004], [0.50, 0.059, 0.062, 0.098, 0.004], [0.56, 0.060, 0.063, 0.096, 0.004]], 8), slot: 'bottom', fold: [0.50, 0.11], style: WORN.longLeg, ...leg },
      { geometry: ring([[0.085, 0.030, 0.033, 0.108, -0.006], [0.18, 0.033, 0.036, 0.108, -0.012], [0.34, 0.048, 0.054, 0.106, -0.016], [0.46, 0.040, 0.043, 0.103, -0.002], [0.50, 0.044, 0.047, 0.102, 0.006], [0.56, 0.049, 0.052, 0.101, 0.004]], 7), slot: 'skin', style: WORN.bareLeg, ...leg },
      { geometry: loft([[0.0, 0.052, 0.128, side * 0.114, 0.036], [0.030, 0.054, 0.130, side * 0.114, 0.036]], 7), tone: [0.74, 0.73, 0.69], style: WORN.trainers, ...foot },
      { geometry: loft([[0.030, 0.050, 0.123, side * 0.114, 0.036], [0.062, 0.049, 0.104, side * 0.112, 0.026], [0.086, 0.044, 0.064, side * 0.109, 0.004], [0.115, 0.041, 0.046, side * 0.108, -0.006]], 7, false), tone: [0.42, 0.43, 0.45], style: WORN.trainers, ...foot },
      { geometry: loft([[0.0, 0.050, 0.124, side * 0.114, 0.036], [0.045, 0.050, 0.122, side * 0.114, 0.034], [0.082, 0.045, 0.066, side * 0.109, 0.004], [0.125, 0.042, 0.047, side * 0.108, -0.006]], 7), tone: [0.11, 0.065, 0.038], style: WORN.shoes, ...foot },
      { geometry: loft([[0.0, 0.056, 0.134, side * 0.114, 0.036], [0.065, 0.055, 0.118, side * 0.112, 0.028], [0.11, 0.050, 0.062, side * 0.109, 0.0]], 7), tone: [0.045, 0.085, 0.06], style: WORN.wellies, ...foot },
      { geometry: ring([[0.09, 0.052, 0.056, 0.108, -0.006], [0.22, 0.054, 0.058, 0.108, -0.012], [0.33, 0.062, 0.069, 0.106, -0.014], [0.40, 0.066, 0.071, 0.105, -0.008]], 7), tone: [0.045, 0.085, 0.06], style: WORN.wellies, ...leg },
      { geometry: ring(sleeve(0), 8), slot: 'top', fold: [1.12], ...arm },
      { geometry: ring([[1.058, 0.040, 0.042, 0.224, -0.006], [1.088, 0.041, 0.043, 0.222, -0.007]], 8), slot: 'top', tone: shade(0.34), ...arm },
      { geometry: ring([[0.87, 0.021, 0.026, 0.230, 0.026], [0.95, 0.029, 0.031, 0.229, 0.016], [1.02, 0.036, 0.037, 0.227, 0.006], [1.062, 0.033, 0.035, 0.224, -0.006]], 7), slot: 'skin', ...arm },
      { geometry: ring([[0.752, 0.010, 0.018, 0.230, 0.036], [0.788, 0.017, 0.033, 0.231, 0.037], [0.833, 0.021, 0.040, 0.231, 0.033], [0.878, 0.018, 0.027, 0.230, 0.026]], 7), slot: 'skin', ...hand },
      { geometry: tube([side * 0.224, 0.850, 0.054], [side * 0.214, 0.795, 0.084], 0.014, 0.009, 5, false), slot: 'skin', ...hand },
      { geometry: ring(sleeve(0.010), 8), slot: 'top', wear: WEAR.jacket, fold: [1.12], ...arm },
      { geometry: ring([[0.885, 0.033, 0.036, 0.230, 0.024], [1.06, 0.046, 0.048, 0.224, -0.006]], 8), slot: 'top', wear: WEAR.jacket, ...arm },
      { geometry: ring([[0.882, 0.037, 0.040, 0.230, 0.024], [0.915, 0.039, 0.042, 0.229, 0.020]], 8), slot: 'top', tone: shade(0.33), wear: WEAR.jacket, ...arm },
      { geometry: tube([side * 0.052, 0.955, 0.108], [side * 0.128, 0.905, 0.083], 0.0045, 0.0045, 3, false), slot: 'bottom', tone: shade(0.28) },
      { geometry: tube([side * 0.058, 1.035, 0.120], [side * 0.118, 0.975, 0.108], 0.0048, 0.0048, 3, false), slot: 'top', tone: shade(0.28), wear: WEAR.jacket },
      { geometry: tube([side * 0.004, 1.447, 0.070], [side * 0.070, 1.466, 0.040], 0.017, 0.006, 4, false), slot: 'top', tone: shade(0.62) },
      { geometry: tube([side * 0.085, 1.22, 0.122], [side * 0.098, 1.45, 0.052], 0.014, 0.014, 4, false), tone: [0.06, 0.07, 0.08], style: WORN.backpack },
      head(tube([side * 0.017, 1.6555, 0.0985], [side * 0.036, 1.6605, 0.0930], 0.0036, 0.0042, 5, false), 'hair'),
      head(tube([side * 0.036, 1.6605, 0.0930], [side * 0.053, 1.6560, 0.0825], 0.0042, 0.0016, 5, false), 'hair'),
      head(egg(0.0128, 0.0068, 0.0045, side * 0.033, 1.6375, 0.0862, 8), 'fixed', { tone: [0.50, 0.47, 0.43] }),
      head(egg(0.0064, 0.0066, 0.0035, side * 0.0325, 1.6378, 0.0888, 8), 'fixed', { tone: [0.040, 0.026, 0.018] }),
      head(tube([side * 0.019, 1.6428, 0.0915], [side * 0.034, 1.6452, 0.0905], 0.0016, 0.0020, 4, false), 'fixed', { tone: [0.045, 0.030, 0.024] }),
      head(tube([side * 0.034, 1.6452, 0.0905], [side * 0.0475, 1.6405, 0.0835], 0.0020, 0.0014, 4, false), 'fixed', { tone: [0.045, 0.030, 0.024] }),
      head(tube([0, 1.5655, 0.0985], [side * 0.013, 1.5668, 0.0965], 0.0030, 0.0026, 5, false), 'fixed', { tone: [0.205, 0.075, 0.062] }),
      head(tube([side * 0.013, 1.5668, 0.0965], [side * 0.0235, 1.5712, 0.0915], 0.0026, 0.0010, 5, false), 'fixed', { tone: [0.205, 0.075, 0.062] }),
      head(box(0.036, 0.022, 0.006, side * 0.033, 1.637, 0.097, 0, side * 0.22), 'fixed', { tone: [0.015, 0.018, 0.022], style: WORN.shades }),
      head(box(0.006, 0.006, 0.075, side * 0.082, 1.64, 0.055, 0, -side * 0.28), 'fixed', { tone: [0.015, 0.018, 0.022], style: WORN.shades }),
      head(egg(0.011, 0.027, 0.018, side * 0.093, 1.628, -0.006, 5), 'skin'),
    ]
  })
  return bind([
    ...limbs,
    { geometry: loft(HIPS, 10, false), slot: 'bottom', fold: [0.93] },
    { geometry: loft(TRUNK, 10, false), slot: 'top', fold: [1.08] },
    { geometry: loft(around(HIPS, 0.003, 3, 5), 10, false), slot: 'bottom', tone: [0.30, 0.30, 0.30] },
    { geometry: loft(around(TRUNK, 0.004, 0, 2).map(([y, rx, rz, cx, cz]): Ring => [y === 1.02 ? 0.99 : 1.025, rx, rz, cx, cz]), 10, false), slot: 'top', tone: [0.36, 0.36, 0.36] },
    { geometry: loft([[1.462, 0.056, 0.058, 0, -0.005], [1.488, 0.049, 0.052, 0, -0.003]], 9, false), slot: 'top', tone: [0.36, 0.36, 0.36] },
    { geometry: loft([[1.455, 0.047, 0.049, 0, -0.004], [1.50, 0.042, 0.044, 0, 0], [1.56, 0.043, 0.047, 0, 0.006]], 9, false), slot: 'skin' },
    head(skull(), 'skin', { shade: complexion }),
    head(box(0.03, 0.006, 0.006, 0, 1.637, 0.101), 'fixed', { tone: [0.015, 0.018, 0.022], style: WORN.shades }),
    head(parted(), 'hair', { shade: strands }),
    head(loft([[1.36, 0.022, 0.016, 0, -0.135], [1.46, 0.040, 0.030, 0, -0.142], [1.58, 0.050, 0.042, 0, -0.140], [1.66, 0.042, 0.042, 0, -0.118], [1.70, 0.028, 0.030, 0, -0.095]], 8), 'hair', { style: 1, shade: strands }),
    head(bob(), 'hair', { style: 2, shade: strands }),
    head(egg(0.052, 0.048, 0.050, 0, 1.722, -0.103, 9), 'hair', { style: 3, shade: strands }),
    head(loft([[1.36, 0.050, 0.020, 0, -0.112], [1.44, 0.108, 0.040, 0, -0.100], [1.54, 0.112, 0.052, 0, -0.078], [1.64, 0.110, 0.070, 0, -0.048], [1.72, 0.085, 0.064, 0, -0.030]], 12), 'hair', { style: 4, shade: strands }),
    head(shell(0.020, (front) => (front > 0.8 ? 1.70 : 1.60), 1.12, 3, 18), 'hair', { style: 4, shade: strands }),
    head(curls(), 'hair', { style: 5, shade: strands }),
    head(loft([[1.688, 0.103, 0.113, 0, -0.006], [1.73, 0.098, 0.106, 0, -0.008], [1.772, 0.058, 0.062, 0, -0.01], [1.782, 0.01, 0.01, 0, -0.01]], 9), 'fixed', { tone: [0.05, 0.09, 0.17], wear: WEAR.cap }),
    head(box(0.11, 0.012, 0.09, 0, 1.70, 0.125, 0.16), 'fixed', { tone: [0.05, 0.09, 0.17], wear: WEAR.cap }),
    head(loft([[1.686, 0.135, 0.150, 0, -0.004], [1.70, 0.118, 0.130, 0, -0.006], [1.755, 0.102, 0.110, 0, -0.008], [1.797, 0.055, 0.060, 0, -0.01], [1.807, 0.01, 0.01, 0, -0.01]], 9), 'fixed', { tone: [0.82, 0.83, 0.80], wear: WEAR.work }),
    { geometry: loft(around(TRUNK, 0.010, 0, 2), 10, false), tone: [0.82, 0.62, 0.02], wear: WEAR.work },
    { geometry: loft([[1.08, 0.145, 0.107], [1.12, 0.148, 0.111]], 10, false), tone: SILVER, wear: WEAR.work },
    { geometry: loft([[1.12, 0.148, 0.111, 0, 0.002], ...around(TRUNK, 0.010, 2, 7)], 10, false), tone: [0.82, 0.62, 0.02], wear: WEAR.work },
    { geometry: loft([[0.915, 0.180, 0.118], [0.95, 0.181, 0.121], [1.03, 0.160, 0.116], ...around(TRUNK, 0.012, 1, 9)], 10, false), slot: 'top', wear: WEAR.jacket, fold: [1.0, 1.12] },
    { geometry: loft([[0.915, 0.183, 0.121], [0.955, 0.184, 0.124]], 10, false), tone: [0.035, 0.038, 0.042], wear: WEAR.jacket },
    { geometry: tube([0, 0.93, 0.123], [0, 1.25, 0.134], 0.006, 0.006, 4, false), tone: [0.55, 0.56, 0.58], style: WORN.zip },
    { geometry: tube([0, 1.25, 0.134], [0, 1.45, 0.094], 0.006, 0.006, 4, false), tone: [0.55, 0.56, 0.58], style: WORN.zip },
    { geometry: loft([[1.445, 0.082, 0.070, 0, -0.006], [1.51, 0.062, 0.064, 0, -0.008]], 10, false), slot: 'top', style: WORN.zip },
    { geometry: loft([[1.34, 0.06, 0.035, 0, -0.112], [1.42, 0.115, 0.065, 0, -0.102], [1.49, 0.098, 0.062, 0, -0.092], [1.53, 0.045, 0.03, 0, -0.08]], 9), slot: 'top', style: WORN.hood },
    { geometry: loft([[0.985, 0.176, 0.118], [1.03, 0.168, 0.122], ...around(TRUNK, 0.022, 1, 7)], 16, false, 0.05, Math.PI * 2 - 0.05), slot: 'bottom', tone: [0.40, 0.42, 0.38], style: WORN.gilet, fold: [1.08, 1.17, 1.26, 1.35] },
    { geometry: loft([[1.06, 0.09, 0.045, 0, -0.165], [1.12, 0.128, 0.075, 0, -0.178], [1.34, 0.122, 0.070, 0, -0.170], [1.41, 0.07, 0.04, 0, -0.145]], 10), tone: [0.11, 0.13, 0.07], style: WORN.backpack },
    { geometry: loft([[0.515, 0.030, 0.105, -0.305, 0.02], [0.530, 0.052, 0.135, -0.305, 0.02], [0.62, 0.066, 0.150, -0.305, 0.02], [0.72, 0.056, 0.152, -0.305, 0.02], [0.800, 0.042, 0.156, -0.305, 0.02]], 12), tone: [0.80, 0.70, 0.50], style: WORN.tote },
    { geometry: loft([[0.735, 0.060, 0.156, -0.305, 0.02], [0.765, 0.057, 0.158, -0.305, 0.02]], 12), slot: 'top', style: WORN.tote },
    { geometry: tube([-0.305, 0.66, 0.09], [-0.325, 0.985, 0.155], 0.030, 0.026, 8), tone: [0.62, 0.36, 0.13], style: WORN.tote },
    ...[-0.085, -0.062, -0.040, -0.018, 0.006, 0.028].map((z, index): Piece => ({ geometry: tube([-0.302, 0.74, z * 0.6], [-0.300 + ((index * 7) % 5 - 2) * 0.026, 0.880 + ((index * 3) % 4) * 0.022, z * 1.5], 0.007, 0.015, 5), tone: index % 3 === 1 ? [0.24, 0.42, 0.09] : [0.12, 0.27, 0.06], style: WORN.tote })),
    { geometry: tube([-0.290, 0.79, -0.075], [-0.176, 1.42, -0.012], 0.007, 0.007, 5, false), tone: [0.80, 0.70, 0.50], style: WORN.tote },
    { geometry: tube([-0.290, 0.79, 0.095], [-0.176, 1.42, 0.012], 0.007, 0.007, 5, false), tone: [0.80, 0.70, 0.50], style: WORN.tote },
    { geometry: loft([[0.56, 0.205, 0.168], [0.76, 0.200, 0.152], [0.93, 0.193, 0.131, 0, -0.004], [1.03, 0.156, 0.110], [1.08, 0.140, 0.101]], 12, false), slot: 'top', wear: WEAR.dress, fold: [0.62, 0.80] },
    { geometry: loft([[0.56, 0.180, 0.140], [0.86, 0.180, 0.132], [0.975, 0.172, 0.122], [1.06, 0.154, 0.112]], 7, false, -1.05, 1.05), tone: [0.035, 0.15, 0.11], wear: WEAR.apron },
    { geometry: loft([[1.06, 0.154, 0.112], [1.16, 0.155, 0.122, 0, 0.004], [1.28, 0.178, 0.132, 0, 0.006]], 5, false, -0.55, 0.55), tone: [0.035, 0.15, 0.11], wear: WEAR.apron },
  ])
}

export const personFar = () => {
  const neck: Vec = [0, 1.48, 0]
  const limbs = ([-1, 1] as const).flatMap((side): Piece[] => {
    const left = side < 0
    const ring = (rows: Array<[number, number, number]>, sides: number) => loft(rows.map(([y, r, x]): Ring => [y, r, r, side * x]), sides, false)
    const leg = { limb: left ? 1 : 2, joint: [0, 0.90, 0] as Vec, bend: KNEE }
    const arm = { limb: left ? 3 : 4, joint: [0, 1.40, 0] as Vec, bend: ELBOW }
    return [
      { geometry: ring([[0.50, 0.054, 0.102], [0.68, 0.066, 0.097], [0.93, 0.072, 0.082]], 5), slot: 'bottom', ...leg },
      { geometry: ring([[0.07, 0.044, 0.108], [0.34, 0.058, 0.106], [0.50, 0.054, 0.102]], 5), slot: 'bottom', style: WORN.longLeg, ...leg },
      { geometry: ring([[0.07, 0.030, 0.108], [0.34, 0.046, 0.106], [0.50, 0.046, 0.102]], 5), slot: 'skin', style: WORN.bareLeg, ...leg },
      { geometry: box(0.095, 0.085, 0.23, side * 0.112, 0.042, 0.038), tone: [0.085, 0.060, 0.045], limb: left ? 13 : 14, joint: [1, 0.90, 0] },
      { geometry: ring([[1.06, 0.037, 0.239], [1.13, 0.037, 0.233], [1.36, 0.055, 0.194], [1.45, 0.016, 0.16]], 5), slot: 'top', ...arm },
      { geometry: ring([[0.77, 0.018, 0.255], [0.86, 0.022, 0.253], [1.062, 0.034, 0.239]], 5), slot: 'skin', ...arm },
      { geometry: ring([[0.89, 0.046, 0.252], [1.13, 0.05, 0.233], [1.38, 0.066, 0.19], [1.455, 0.02, 0.16]], 5), slot: 'top', wear: WEAR.jacket, ...arm },
    ]
  })
  return bind([
    ...limbs,
    { geometry: loft([HIPS[0], HIPS[2], HIPS[4]], 8, false), slot: 'bottom' },
    { geometry: loft([TRUNK[0], TRUNK[3], TRUNK[5], TRUNK[7], TRUNK[8]], 8, false), slot: 'top' },
    { geometry: loft([[1.465, 0.042, 0.042, 0, 0], [1.515, 0.045, 0.055, 0, 0.015], [1.57, 0.076, 0.086, 0, 0.008], [1.66, 0.092, 0.101, 0, -0.004], [1.73, 0.068, 0.076, 0, -0.007], [1.755, 0.02, 0.022, 0, -0.008]], 8), slot: 'skin', limb: 5, joint: neck },
    { geometry: shell(0.01, (front, back) => 1.645 + front * front * 0.068 - back * 0.08, 1.1, 2, 8), slot: 'hair', limb: 5, joint: neck },
    { geometry: loft([[1.50, 0.055, 0.03, 0, -0.095], [1.58, 0.108, 0.055, 0, -0.072], [1.72, 0.085, 0.064, 0, -0.03]], 6), slot: 'hair', limb: 5, joint: neck, wear: WEAR.hair },
    { geometry: loft([[1.69, 0.13, 0.142], [1.71, 0.10, 0.11], [1.80, 0.02, 0.02]], 7), tone: [0.82, 0.83, 0.80], limb: 5, joint: neck, wear: WEAR.work },
    { geometry: loft(around([TRUNK[0], TRUNK[3], TRUNK[6]], 0.012), 8, false), tone: [0.82, 0.62, 0.02], wear: WEAR.work },
    { geometry: loft([[0.92, 0.182, 0.120], ...around([TRUNK[2], TRUNK[4], TRUNK[6], TRUNK[8]], 0.015)], 8, false), slot: 'top', wear: WEAR.jacket },
    { geometry: loft([[0.56, 0.205, 0.168], [0.94, 0.174, 0.114], [1.08, 0.142, 0.103]], 8, false), slot: 'top', wear: WEAR.dress },
    { geometry: box(0.22, 0.32, 0.13, 0, 1.24, -0.17), tone: [0.11, 0.13, 0.07], style: WORN.backpack },
    { geometry: loft([[0.56, 0.180, 0.140], [0.975, 0.175, 0.125], [1.26, 0.175, 0.130]], 4, false, -0.9, 0.9), tone: [0.035, 0.15, 0.11], wear: WEAR.apron },
  ])
}

export const sheep = () => bind([
  { geometry: ball(0.34, 0.33, 0.52, 0, 0.68, 0, 12), tone: [0.78, 0.76, 0.70] },
  { geometry: ball(0.29, 0.28, 0.30, 0, 0.74, 0.34, 9), tone: [0.80, 0.78, 0.72] },
  { geometry: ball(0.28, 0.27, 0.28, 0, 0.72, -0.36, 9), tone: [0.80, 0.78, 0.72] },
  { geometry: ball(0.105, 0.13, 0.19, 0, 0.80, 0.68, 9), tone: [0.07, 0.065, 0.06], limb: 5, joint: [0, 0.8, 0.45] },
  { geometry: ball(0.13, 0.03, 0.05, 0, 0.88, 0.60, 6), tone: [0.07, 0.065, 0.06], limb: 5, joint: [0, 0.8, 0.45] },
  ...[[-0.17, 0.27, 1], [0.17, 0.27, 2], [-0.17, -0.3, 2], [0.17, -0.3, 1]].map(([x, z, limb]) => ({ geometry: rod(0.04, 0.42, x, 0.2, z), tone: [0.07, 0.065, 0.06] as Rgb, limb, joint: [x, 0.42, z] as Rgb })),
])

export const dog = () => {
  const coat: Rgb = [0, 0, 0]
  const patch: Rgb = [1, 0, 0]
  const body = (geometry: THREE.BufferGeometry, tone: Rgb = coat): Piece => ({ geometry, slot: tone === RED ? 'fixed' : 'fur', tone, limb: 20 })
  const head = (geometry: THREE.BufferGeometry, tone: Rgb): Piece => ({ geometry, slot: tone === BLACK ? 'fixed' : 'fur', tone, limb: 23, joint: [0, 0.46, 0.19] })
  const trunk = loft([[-0.27, 0.05, 0.055], [-0.21, 0.100, 0.105], [-0.06, 0.088, 0.092], [0.10, 0.108, 0.125], [0.20, 0.095, 0.115], [0.26, 0.045, 0.06]], 16)
  trunk.rotateX(Math.PI / 2)
  trunk.translate(0, 0.37, 0)
  return bind([
    body(trunk),
    body(egg(0.093, 0.06, 0.11, 0, 0.428, -0.13, 8), patch),
    body(tube([0, 0.40, 0.17], [0, 0.53, 0.275], 0.078, 0.058, 12)),
    body(tube([0, 0.455, 0.215], [0, 0.488, 0.242], 0.081, 0.078, 14, false), RED),
    head(egg(0.078, 0.075, 0.085, 0, 0.56, 0.31, 14), patch),
    head(egg(0.028, 0.072, 0.030, 0, 0.572, 0.378, 6), coat),
    head(tube([0, 0.535, 0.36], [0, 0.52, 0.45], 0.046, 0.029, 10), coat),
    head(egg(0.019, 0.015, 0.014, 0, 0.532, 0.462, 6), BLACK),
    ...[-1, 1].flatMap((side): Piece[] => [
      head(tube([side * 0.05, 0.615, 0.29], [side * 0.098, 0.585, 0.335], 0.030, 0.012, 8), patch),
      head(box(0.012, 0.014, 0.008, side * 0.040, 0.578, 0.385), BLACK),
    ]),
    { geometry: tube([0, 0.41, -0.25], [0, 0.56, -0.33], 0.030, 0.012, 8), slot: 'fur', tone: coat, limb: 19, joint: [0, 0.41, -0.25] },
    ...[[-0.065, 0.17, 17], [0.065, 0.17, 18], [-0.065, -0.17, 18], [0.065, -0.17, 17]].flatMap(([x, z, limb]): Piece[] => [
      { geometry: tube([x, 0.37, z], [x, 0.17, z + (z < 0 ? -0.035 : 0.008)], 0.046, 0.025, 10), slot: 'fur', tone: coat, limb, joint: [x, 0.34, z] },
      { geometry: tube([x, 0.18, z + (z < 0 ? -0.035 : 0.008)], [x, 0.025, z], 0.025, 0.021, 10), slot: 'fur', tone: coat, limb, joint: [x, 0.34, z] },
      { geometry: egg(0.028, 0.022, 0.042, x, 0.022, z + 0.015, 10), slot: 'fur', tone: coat, limb, joint: [x, 0.34, z] },
      ...(z < 0 ? [{ geometry: egg(0.045, 0.085, 0.07, x * 1.05, 0.31, z, 10), slot: 'fur' as const, tone: coat, limb, joint: [x, 0.34, z] as Vec }] : []),
    ]),
  ])
}

export const cat = () => {
  const coat: Rgb = [0.045, 0.040, 0.040]
  const bib: Rgb = [0.75, 0.73, 0.69]
  const fur = (geometry: THREE.BufferGeometry, tone: Rgb = coat): Piece => ({ geometry, slot: 'tint', tone })
  const head = (geometry: THREE.BufferGeometry, slot: Slot, tone: Rgb = coat): Piece => ({ geometry, slot, tone, limb: 5, joint: [0, 0.3, 0.05] })
  return bind([
    fur(loft([[0.0, 0.085, 0.13, 0, -0.04], [0.07, 0.108, 0.14, 0, -0.04], [0.17, 0.085, 0.10, 0, -0.01], [0.26, 0.062, 0.068, 0, 0.035], [0.31, 0.04, 0.045, 0, 0.05]], 10)),
    { geometry: egg(0.048, 0.085, 0.035, 0, 0.18, 0.075, 8), tone: bib },
    head(egg(0.072, 0.064, 0.064, 0, 0.365, 0.06, 10), 'tint'),
    head(egg(0.030, 0.022, 0.020, 0, 0.342, 0.116, 6), 'fixed', bib),
    ...[-1, 1].flatMap((side): Piece[] => [
      head(tube([side * 0.045, 0.405, 0.055], [side * 0.062, 0.468, 0.05], 0.028, 0.003, 4, false), 'tint'),
      head(box(0.016, 0.012, 0.006, side * 0.027, 0.375, 0.121), 'fixed', [0.45, 0.50, 0.08]),
      fur(tube([side * 0.04, 0.17, 0.075], [side * 0.042, 0.015, 0.10], 0.027, 0.022, 6)),
      { geometry: egg(0.026, 0.018, 0.034, side * 0.042, 0.018, 0.112, 6), tone: bib },
    ]),
    fur(tube([0, 0.04, -0.16], [0.13, 0.025, -0.07], 0.028, 0.026, 6)),
    fur(tube([0.13, 0.025, -0.07], [0.135, -0.11, 0.05], 0.027, 0.022, 6)),
    fur(tube([0.135, -0.11, 0.05], [0.10, -0.19, 0.085], 0.023, 0.012, 6)),
  ])
}

export const gull = () => {
  const wing = (side: number) => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.22, side * 0.8, 0.12, 0.10, side * 0.75, 0.12, -0.16, 0, 0, 0.22, side * 0.75, 0.12, -0.16, 0, 0, -0.18, side * 0.8, 0.12, 0.10, side * 1.5, 0.0, -0.22, side * 0.75, 0.12, -0.16], 3))
    g.computeVertexNormals()
    return g
  }
  return bind([
    { geometry: ball(0.12, 0.11, 0.38, 0, 0, 0, 8), tone: [0.9, 0.9, 0.88] },
    { geometry: wing(1), tone: [0.86, 0.87, 0.88], limb: 10, joint: [0, 0, 0] },
    { geometry: wing(-1), tone: [0.86, 0.87, 0.88], limb: 10, joint: [0, 0, 0] },
  ])
}

const wheel = (x: number, y: number, z: number, r: number, width: number, hub: Rgb = SILVER, sides = 14): Piece[] => [
  { geometry: rod(r, width, x, y, z, 0, 0, Math.PI / 2, r, sides), tone: TYRE },
  { geometry: rod(r * 0.60, width + 0.015, x, y, z, 0, 0, Math.PI / 2, r * 0.60, sides), tone: hub },
  { geometry: rod(r * 0.16, width + 0.03, x, y, z, 0, 0, Math.PI / 2, r * 0.16, 6), tone: DARK },
]

type Line = Array<[number, number]>

const along = (line: Line, z: number) => {
  let next = 1
  while (next < line.length - 1 && line[next][0] < z) next += 1
  const [az, ay] = line[next - 1]
  const [bz, by] = line[next]
  return ay + (by - ay) * Math.min(1, Math.max(0, (z - az) / (bz - az || 1)))
}

type Shape = { wide: number; sill: number; arch: number; wheel: number; axles: [number, number]; belt: Line; cabin: Line; screen: number; rear?: number; lean: number; waist: number; gaps: number[] }

const HATCH: Shape = {
  wide: 0.88, sill: 0.30, arch: 0.39, wheel: 0.31, axles: [-1.28, 1.30], screen: 2, rear: 6, lean: 0.28, waist: 1.0, gaps: [0.82, -0.27, -0.86],
  belt: [[-2.03, 0.86], [-1.96, 0.99], [-1.86, 1.03], [-0.5, 1.0], [0.86, 0.99], [1.2, 0.95], [1.7, 0.88], [1.95, 0.78], [2.06, 0.64]],
  cabin: [[0.90, 0.985], [0.55, 1.22], [0.18, 1.44], [-0.10, 1.505], [-0.55, 1.53], [-1.10, 1.50], [-1.45, 1.44], [-1.70, 1.28], [-1.90, 1.02]],
}

const PANEL: Shape = {
  wide: 0.96, sill: 0.34, arch: 0.43, wheel: 0.34, axles: [-1.45, 1.55], screen: 2, lean: 0.06, waist: 1.2, gaps: [1.02, 0.45, -0.98, -2.2],
  belt: [[-2.38, 1.20], [-2.34, 1.23], [1.6, 1.20], [2.05, 1.10], [2.30, 0.96], [2.40, 0.70]],
  cabin: [[1.70, 1.17], [1.36, 1.58], [1.02, 1.98], [0.74, 2.12], [0.30, 2.18], [-1.0, 2.19], [-2.22, 2.17], [-2.33, 2.05], [-2.37, 1.21]],
}

const PAINTED = { slot: 'paint' as const, tone: [-1, 0, 0] as Rgb }
const PLASTIC: Rgb = [0.035, 0.037, 0.04]
const RUBBER: Rgb = [0.012, 0.013, 0.015]

const line = (points: Vec[], r: number, tone: Rgb): Piece[] => points.slice(1).map((point, index) => ({ geometry: tube(points[index], point, r, r, 3, false), tone }))

const pane = (corners: Vec[], mode: number, seat: number, waist: number): Piece => {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(corners.slice(2).flatMap((corner, index) => [...corners[0], ...corners[index + 1], ...corner]), 3))
  g.computeVertexNormals()
  return { geometry: g, slot: 'cab', shade: (x, y, z) => [mode === 2 || mode === 3 ? x : z - seat, y - waist, mode] }
}

const coachwork = (shape: Shape): Piece[] => {
  const { wide, sill, arch, wheel: radius, axles, belt, cabin, screen, rear, lean, waist, gaps } = shape
  const tail = belt[0][0]
  const nose = belt[belt.length - 1][0]
  const lift = (z: number) => axles.reduce((high, axle) => Math.max(high, Math.abs(z - axle) < arch ? radius + Math.sqrt(arch * arch - (z - axle) ** 2) : sill), sill)
  const breadth = (z: number) => wide * (1 - 0.17 * Math.max(0, (z - nose + 0.42) / 0.42) ** 2 - 0.09 * Math.max(0, (tail + 0.3 - z) / 0.3) ** 2)
  const stations = [...new Set([...belt.map(([z]) => z), nose - 0.28, nose - 0.1, tail + 0.1, ...axles.flatMap((axle) => [-1.02, -1, -0.87, -0.64, -0.34, 0, 0.34, 0.64, 0.87, 1, 1.02].map((s) => axle + s * arch))])].filter((z) => z >= tail && z <= nose).sort((a, b) => a - b)
  const rings = stations.map((z): Vec[] => {
    const w = breadth(z)
    const top = along(belt, z)
    const low = lift(z)
    const half: Array<[number, number]> = [[w * 0.66, sill], [w * 0.68, low], [w * 0.95, low], [w, low + 0.07], [w, low + (top - low) * 0.62], [w * 0.965, top - 0.06], [w * 0.89, top - 0.005], [w * 0.5, top + 0.028]]
    return [[0, sill, z] as Vec, ...half.map(([x, y]): Vec => [x, y, z]), [0, top + 0.038, z] as Vec, ...half.slice().reverse().map(([x, y]): Vec => [-x, y, z])]
  })
  const body = sheet(rings, true, false)
  const ends = [rings[0], rings[rings.length - 1]].map((ring, end): Piece => {
    const middle: Vec = [0, (ring[0][1] + ring[9][1]) / 2, ring[0][2]]
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(ring.flatMap((point, index) => (end ? [...middle, ...point, ...ring[(index + 1) % ring.length]] : [...middle, ...ring[(index + 1) % ring.length], ...point])), 3))
    g.computeVertexNormals()
    return { geometry: g, ...PAINTED }
  })
  const edge = (y: number) => wide * 0.89 - (y - waist) * lean
  const lid = sheet(cabin.map(([z, y]) => [-1, -0.9, -0.55, 0, 0.55, 0.9, 1].map((s): Vec => [s * edge(y), y + (1 - s * s) * 0.065, z])), false, false)
  const flanks = [-1, 1].map((side): Piece => {
    const points = cabin.map(([z, y]): Vec => [side * edge(y), y, z])
    const hub: Vec = [side * edge(waist), waist - 0.03, (cabin[0][0] + cabin[cabin.length - 1][0]) / 2]
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(points.slice(1).flatMap((point, index) => (side > 0 ? [...hub, ...points[index], ...point] : [...hub, ...point, ...points[index]])), 3))
    g.computeVertexNormals()
    return { geometry: g, ...PAINTED }
  })
  const glazed = (from: number, to: number, mode: number): Piece[] => {
    const rows = cabin.slice(from, to + 1)
    const inset = (index: number) => (index === 0 ? 0.045 : index === rows.length - 1 ? -0.045 : 0)
    const g = sheet(rows.map(([z, y], index) => {
      const next = rows[index === 0 ? 1 : index - 1]
      const slide = inset(index) / (Math.hypot(next[0] - z, next[1] - y) || 1)
      const zz = z + (next[0] - z) * Math.abs(slide)
      const yy = y + (next[1] - y) * Math.abs(slide)
      return [-0.86, -0.5, 0, 0.5, 0.86].map((s): Vec => [s * edge(yy), yy + (1 - s * s) * 0.065 + 0.012, zz + (mode === 2 ? 0.006 : -0.006)])
    }), false, false)
    const at = g.getAttribute('position')
    const corner = (index: number): Vec => [at.getX(index), at.getY(index) + 0.004, at.getZ(index)]
    const last = rows.length - 1
    return [
      { geometry: g, slot: 'cab', shade: (x, y) => [x, y - waist, mode] },
      ...line([corner(0), corner(2), corner(4)], 0.017, RUBBER),
      ...line([corner(last * 5), corner(last * 5 + 2), corner(last * 5 + 4)], 0.017, RUBBER),
      ...[0, 4].flatMap((col) => line(rows.map((_, row) => corner(row * 5 + col)), 0.017, RUBBER)),
    ]
  }
  return [
    { geometry: body, ...PAINTED },
    ...ends,
    { geometry: lid, ...PAINTED },
    ...flanks,
    ...glazed(0, screen, 2),
    ...(rear === undefined ? [] : glazed(rear, cabin.length - 1, 3)),
    ...[-1, 1].flatMap((side): Piece[] => [
      ...gaps.flatMap((z) => {
        const w = breadth(z)
        const top = along(belt, z)
        return line([[side * (w + 0.002), sill + 0.1, z], [side * (w + 0.003), sill + (top - sill) * 0.62, z], [side * (w * 0.968 + 0.002), top - 0.05, z]], 0.0065, RUBBER)
      }),
      ...line([[side * wide * 0.66, along(belt, cabin[0][0] + 0.08) + 0.03, cabin[0][0] + 0.08], [side * wide * 0.56, along(belt, nose - 0.2) + 0.028, nose - 0.2]], 0.006, RUBBER),
      { geometry: box(0.05, 0.15, axles[1] - axles[0] - arch * 2 - 0.02, side * (wide - 0.012), sill + 0.06, (axles[0] + axles[1]) / 2), tone: PLASTIC },
      { geometry: box(0.15, 0.11, 0.08, side * (wide + 0.09), waist + 0.11, cabin[0][0] - 0.12, 0, side * 0.15), ...PAINTED },
      { geometry: box(0.12, 0.09, 0.012, side * (wide + 0.09), waist + 0.11, cabin[0][0] - 0.166, 0, side * 0.15), tone: SILVER },
      { geometry: box(0.14, 0.035, 0.05, side * (wide - 0.03), waist + 0.07, cabin[0][0] - 0.11), tone: PLASTIC },
      ...axles.flatMap((z): Piece[] => {
        const x = side * (wide - 0.1)
        const alloy = shape === HATCH
        const tyre = new THREE.TorusGeometry(radius - 0.062, 0.062, 5, 16)
        tyre.scale(1, 1, 1.7)
        return [
          { geometry: place(tyre, x, radius, z, 0, Math.PI / 2, 0), tone: TYRE },
          { geometry: rod(radius - 0.1, 0.14, x, radius, z, 0, 0, Math.PI / 2, radius - 0.1, 14), tone: alloy ? PLASTIC : [0.30, 0.31, 0.33] },
          { geometry: torus(radius - 0.11, 0.016, x + side * 0.075, radius, z, 0, Math.PI / 2, 0, 3, 14), tone: SILVER },
          ...(alloy
            ? [0, 1, 2, 3, 4].map((spoke): Piece => ({ geometry: place(new THREE.BoxGeometry(0.022, radius - 0.12, 0.05).translate(0, (radius - 0.12) / 2, 0), x + side * 0.078, radius, z, (spoke / 5) * Math.PI * 2, 0, 0), tone: SILVER }))
            : [0, 1, 2, 3, 4].map((hole): Piece => ({ geometry: nub(0.012, 0.028, 0.028, x + side * 0.074, radius + Math.cos((hole / 5) * Math.PI * 2) * 0.13, z + Math.sin((hole / 5) * Math.PI * 2) * 0.13), tone: RUBBER }))),
          { geometry: rod(0.05, 0.03, x + side * 0.088, radius, z, 0, 0, Math.PI / 2, 0.045, 8), tone: SILVER },
          { geometry: place(new THREE.CircleGeometry(arch, 12, 0, Math.PI), side * wide * 0.675, radius, z, 0, side * Math.PI / 2, 0), tone: RUBBER },
          { geometry: place(new THREE.TorusGeometry(arch + 0.012, 0.028, 3, 10, Math.PI), side * (wide * 0.975), radius, z, 0, Math.PI / 2, 0), tone: PLASTIC },
        ]
      }),
    ]),
    ...line([[-wide * 0.66, along(belt, cabin[0][0] + 0.08) + 0.034, cabin[0][0] + 0.08], [0, along(belt, cabin[0][0] + 0.08) + 0.048, cabin[0][0] + 0.08], [wide * 0.66, along(belt, cabin[0][0] + 0.08) + 0.034, cabin[0][0] + 0.08]], 0.006, RUBBER),
    ...[-0.12, 0.42].flatMap((x) => line([[x, cabin[0][1] + 0.085, cabin[0][0] - 0.02], [x - 0.44, cabin[1][1] + 0.02, cabin[1][0] + 0.11]], 0.009, RUBBER)),
  ]
}

const plate = (y: number, z: number, tone: Rgb): Piece[] => [
  { geometry: box(0.52, 0.115, 0.016, 0, y, z), tone },
  ...[-0.16, -0.07, 0.07, 0.16].map((x): Piece => ({ geometry: box(0.036, 0.062, 0.018, x, y, z), tone: BLACK })),
]

const lights = (x: number, y: number, z: number, w: number, h: number): Piece[] => [-1, 1].flatMap((side): Piece[] => [
  { geometry: box(w, h, 0.08, side * x, y, z, 0, side * 0.2, 0), tone: RUBBER },
  { geometry: box(w - 0.03, h - 0.025, 0.02, side * x, y, z + 0.04, 0, side * 0.2, 0), tone: [0.55, 0.58, 0.62] },
  ...[-0.22, 0.2].map((u): Piece => ({ geometry: egg(h * 0.26, h * 0.26, 0.022, side * x + u * w, y, z + 0.05 - side * u * w * 0.2, 7), slot: 'lamp', tone: [0.55, 0.57, 0.6] })),
])

const tails = (x: number, y: number, z: number, h: number): Piece[] => [-1, 1].flatMap((side): Piece[] => [
  { geometry: box(0.13, h + 0.03, 0.06, side * x, y, z), tone: RUBBER },
  { geometry: box(0.1, h, 0.03, side * x, y, z - 0.026), slot: 'lamp', tone: [0.42, 0.02, 0.015] },
])

const handles = (x: number, y: number, at: number[]): Piece[] => [-1, 1].flatMap((side) => at.map((z): Piece => ({ geometry: box(0.028, 0.034, 0.15, side * x, y, z), tone: PLASTIC })))

const glassSides = (shape: Shape, seat: number, mode: number, windows: Line[]): Piece[] => [-1, 1].flatMap((side) => windows.flatMap((window): Piece[] => {
  const corners = window.map(([z, y]): Vec => [side * (shape.wide * 0.89 - (y - shape.waist) * shape.lean + 0.008), y, z])
  return [pane(side > 0 ? corners : [...corners].reverse(), mode, seat, shape.waist), ...line([...corners, corners[0]], 0.015, RUBBER)]
}))

export const van = () => bind([
  ...coachwork(PANEL),
  ...glassSides(PANEL, 1.0, 4, [[[1.46, 1.30], [1.02, 1.86], [0.58, 1.90], [0.54, 1.30]]]),
  { geometry: slab([[2.22, 0.34], [2.42, 0.38], [2.45, 0.66], [2.28, 0.70]], 1.72, 0.05), tone: PLASTIC },
  { geometry: slab([[-2.45, 0.36], [-2.28, 0.34], [-2.28, 0.64], [-2.44, 0.62]], 1.84, 0.04), tone: PLASTIC },
  { geometry: box(0.82, 0.18, 0.05, 0, 0.83, 2.375), tone: PLASTIC },
  ...[0.80, 0.86].map((y): Piece => ({ geometry: box(0.7, 0.012, 0.012, 0, y, 2.405), tone: SILVER })),
  ...lights(0.60, 0.90, 2.33, 0.34, 0.15),
  ...tails(0.86, 1.02, -2.385, 0.42),
  ...plate(0.54, 2.46, WHITE),
  ...plate(0.80, -2.41, [0.82, 0.60, 0.03]),
  ...line([[0, 0.66, -2.39], [0, 2.02, -2.385]], 0.008, RUBBER),
  ...[-1, 1].flatMap((side): Piece[] => [
    ...line([[side * 0.87, 0.66, -2.388], [side * 0.87, 2.0, -2.37]], 0.007, RUBBER),
    { geometry: box(0.03, 0.14, 0.05, side * 0.08, 1.22, -2.40), tone: PLASTIC },
    { geometry: box(0.014, 0.03, 1.5, side * 0.955, 1.28, -1.45), tone: PLASTIC },
    { geometry: box(0.03, 0.11, 2.1, side * 0.968, 0.72, -0.05), tone: PLASTIC },
  ]),
  ...handles(0.975, 1.08, [0.66, 0.24]),
])

const hatchback = (): Piece[] => [
  ...coachwork(HATCH),
  ...glassSides(HATCH, -0.05, 1, [
    [[0.68, 1.045], [0.20, 1.385], [-0.20, 1.445], [-0.22, 1.045]],
    [[-0.32, 1.045], [-0.30, 1.445], [-1.08, 1.425], [-1.40, 1.33], [-1.55, 1.065]],
  ]),
  { geometry: slab([[1.92, 0.28], [2.08, 0.32], [2.10, 0.54], [1.98, 0.58]], 1.52, 0.05), tone: PLASTIC },
  { geometry: slab([[-2.09, 0.34], [-1.94, 0.30], [-1.94, 0.58], [-2.08, 0.56]], 1.62, 0.04), tone: PLASTIC },
  { geometry: box(0.56, 0.09, 0.05, 0, 0.66, 2.045), tone: RUBBER },
  ...lights(0.52, 0.71, 2.0, 0.30, 0.11),
  ...tails(0.70, 0.84, -1.992, 0.2),
  ...plate(0.47, 2.115, WHITE),
  ...plate(0.73, -2.055, [0.82, 0.60, 0.03]),
  ...line([[-0.62, 0.62, -2.035], [-0.62, 0.96, -1.985], [0.62, 0.96, -1.985], [0.62, 0.62, -2.035]], 0.0065, RUBBER),
  ...handles(0.885, 0.90, [0.02, -0.68]),
]

export const car = () => bind(hatchback())

export const ev = () => bind([
  ...hatchback(),
  { geometry: box(0.09, 1.15, 0.09, -1.5, 0.57, -0.9), tone: STEEL },
  { geometry: box(0.14, 0.42, 0.30, -1.5, 1.2, -0.9), tone: WHITE },
  { geometry: box(0.02, 0.07, 0.14, -1.425, 1.3, -0.9), slot: 'lamp', tone: [0.1, 0.8, 0.45] },
  { geometry: tube([-1.45, 1.06, -0.9], [-1.18, 0.12, -0.75], 0.018, 0.018, 4, false), tone: BLACK },
  { geometry: tube([-1.18, 0.12, -0.75], [-0.89, 0.84, -1.6], 0.018, 0.018, 4, false), tone: BLACK },
])

export const parcel = () => bind([
  { geometry: box(1.7, 1.9, 0.5, 0, 0.97, 0), tone: [0.14, 0.16, 0.19] },
  { geometry: box(1.82, 0.07, 0.66, 0, 1.95, 0.05), tone: DARK },
  ...[-0.63, -0.21, 0.21, 0.63].flatMap((x) => [0.35, 0.78, 1.21, 1.64].map((y): Piece => ({ geometry: box(0.38, 0.39, 0.02, x, y, 0.255), slot: x === 0.21 && y === 1.21 ? 'glass' : 'tint' }))),
  ...[-0.63, -0.21, 0.63].flatMap((x) => [0.35, 0.78, 1.21, 1.64].map((y): Piece => ({ geometry: box(0.02, 0.07, 0.015, x + 0.15, y, 0.272), tone: PAPER }))),
])

export const defib = () => bind([
  { geometry: box(0.09, 1.3, 0.09, 0, 0.65, -0.03), tone: STEEL },
  { geometry: box(0.46, 0.52, 0.22, 0, 1.45, 0), tone: [0.82, 0.62, 0.02] },
  { geometry: box(0.34, 0.34, 0.02, 0, 1.45, 0.115), tone: [0.02, 0.28, 0.12] },
  { geometry: box(0.2, 0.06, 0.012, 0, 1.45, 0.132), tone: WHITE },
  { geometry: box(0.06, 0.2, 0.012, 0, 1.45, 0.132), tone: WHITE },
])

export const scooter = () => bind([
  { geometry: box(0.13, 0.035, 0.48, 0, 0.11, 0), slot: 'tint' },
  ...[-0.29, 0.29].map((z): Piece => ({ geometry: rod(0.07, 0.04, 0, 0.07, z, 0, 0, Math.PI / 2, 0.07, 10), tone: DARK })),
  { geometry: tube([0, 0.11, 0.27], [0, 0.74, 0.20], 0.018, 0.018, 5, false), tone: SILVER },
  { geometry: tube([-0.17, 0.74, 0.20], [0.17, 0.74, 0.20], 0.02, 0.02, 5, false), slot: 'tint' },
])

export const trampoline = () => bind([
  { geometry: rod(1.18, 0.03, 0, 0.74, 0, 0, 0, 0, 1.18, 20), tone: BLACK },
  { geometry: torus(1.24, 0.085, 0, 0.76, 0, Math.PI / 2, 0, 0, 5, 20), slot: 'tint' },
  { geometry: torus(1.2, 0.016, 0, 1.66, 0, Math.PI / 2, 0, 0, 3, 20), tone: DARK },
  ...Array.from({ length: 6 }, (_, index): Piece[] => {
    const angle = (index / 6) * Math.PI * 2
    const x = Math.cos(angle) * 1.22
    const z = Math.sin(angle) * 1.22
    return [
      { geometry: tube([x, 0, z], [x, 0.74, z], 0.028, 0.028, 4, false), tone: STEEL },
      { geometry: tube([x, 0.76, z], [x * 0.985, 1.7, z * 0.985], 0.022, 0.022, 4, false), tone: DARK },
    ]
  }).flat(),
])

export const paddling = () => bind([
  { geometry: torus(0.72, 0.085, 0, 0.09, 0, Math.PI / 2, 0, 0, 4, 14), slot: 'tint' },
  { geometry: torus(0.72, 0.07, 0, 0.22, 0, Math.PI / 2, 0, 0, 4, 14), tone: WHITE },
  { geometry: rod(0.7, 0.02, 0, 0.17, 0, 0, 0, 0, 0.7, 20), slot: 'glass' },
  { geometry: egg(0.11, 0.11, 0.11, 0.3, 0.28, 0.15, 9), tone: [0.82, 0.55, 0.04] },
])

export const rotary = () => bind([
  { geometry: rod(0.028, 1.85, 0, 0.92, 0), tone: STEEL },
  ...[0, 1, 2, 3].flatMap((index): Piece[] => {
    const a = (index * Math.PI) / 2
    const b = a + Math.PI / 2
    const arm = (angle: number, reach: number, y: number): Vec => [Math.cos(angle) * reach, y, Math.sin(angle) * reach]
    return [
      { geometry: tube([0, 1.66, 0], arm(a, 1.15, 1.88), 0.016, 0.016, 4, false), tone: STEEL },
      ...[0.55, 0.85, 1.12].map((reach): Piece => ({ geometry: tube(arm(a, reach, 1.66 + reach * 0.19), arm(b, reach, 1.66 + reach * 0.19), 0.004, 0.004, 3, false), tone: DARK })),
    ]
  }),
  { geometry: box(0.55, 0.62, 0.015, 0.43, 1.52, 0.43, 0, Math.PI / 4), tone: PAPER },
  { geometry: box(0.36, 0.46, 0.015, -0.44, 1.60, 0.44, 0, -Math.PI / 4), slot: 'tint' },
  { geometry: box(0.5, 0.34, 0.015, -0.30, 1.62, -0.30, 0, Math.PI / 4), tone: [0.10, 0.18, 0.34] },
])

export const solar = () => bind([-1.2, -0.6, 0, 0.6, 1.2].flatMap((x): Piece[] => [
  { geometry: rod(0.012, 0.34, x, 0.17, 0, 0, 0, 0, 0.012, 5), tone: STEEL },
  { geometry: rod(0.05, 0.08, x, 0.37, 0, 0, 0, 0, 0.05, 8), slot: 'lamp', tone: [1, 0.85, 0.5] },
  { geometry: rod(0.075, 0.025, x, 0.425, 0, 0, 0, 0, 0.055, 8), tone: DARK },
]))

export const tractor = () => bind([
  { geometry: soft(0.86, 0.72, 1.9, 0.16, 0, 1.3, 0.95), tone: [0.075, 0.26, 0.075] },
  { geometry: soft(1.32, 1.36, 1.35, 0.12, 0, 2.05, -0.5), slot: 'glass' },
  { geometry: soft(1.5, 0.12, 1.6, 0.05, 0, 2.78, -0.5), tone: [0.075, 0.26, 0.075] },
  { geometry: box(1.0, 0.35, 2.9, 0, 0.92, 0.3), tone: DARK },
  { geometry: rod(0.05, 0.9, 0.3, 2.0, 1.35), tone: STEEL },
  { geometry: box(0.42, 0.12, 1.5, -0.86, 1.68, -0.62), tone: [0.075, 0.26, 0.075] },
  { geometry: box(0.42, 0.12, 1.5, 0.86, 1.68, -0.62), tone: [0.075, 0.26, 0.075] },
  ...[-0.86, 0.86].flatMap((x): Piece[] => [
    { geometry: rod(0.82, 0.44, x, 0.82, -0.62, 0, 0, Math.PI / 2, 0.82, 20), tone: TYRE },
    { geometry: rod(0.46, 0.47, x, 0.82, -0.62, 0, 0, Math.PI / 2, 0.46, 14), tone: [0.80, 0.58, 0.07] },
    { geometry: rod(0.5, 0.32, x * 0.92, 0.5, 1.45, 0, 0, Math.PI / 2, 0.5, 18), tone: TYRE },
    { geometry: rod(0.28, 0.35, x * 0.92, 0.5, 1.45, 0, 0, Math.PI / 2, 0.28, 12), tone: [0.80, 0.58, 0.07] },
  ]),
])

export const trailer = () => bind([
  { geometry: box(1.9, 0.14, 3.1, 0, 0.86, -3.4), tone: OAK },
  { geometry: box(1.9, 0.34, 0.07, 0, 1.06, -4.92), tone: OAK },
  { geometry: box(0.07, 0.34, 3.1, -0.92, 1.06, -3.4), tone: OAK },
  { geometry: box(0.07, 0.34, 3.1, 0.92, 1.06, -3.4), tone: OAK },
  { geometry: box(0.1, 0.08, 1.4, 0, 0.72, -1.4), tone: STEEL },
  ...[-0.8, 0.8].map((x): Piece => ({ geometry: rod(0.4, 0.22, x, 0.4, -3.6, 0, 0, Math.PI / 2, 0.4, 16), tone: TYRE })),
  ...[-0.45, 0.45].flatMap((x) => [-2.5, -3.4, -4.3].map((z): Piece => ({ geometry: ball(0.42, 0.4, 0.44, x, 1.28, z, 9), slot: 'tint' }))),
])

export const bicycle = () => {
  const frame = (a: Vec, b: Vec, r = 0.019): Piece => ({ geometry: tube(a, b, r, r, 5, false), slot: 'tint' })
  const steel = (a: Vec, b: Vec, r = 0.012): Piece => ({ geometry: tube(a, b, r, r, 4, false), tone: STEEL })
  return bind([
    ...[-0.53, 0.53].flatMap((z): Piece[] => [
      { geometry: torus(0.32, 0.027, 0, 0.347, z, 0, Math.PI / 2, 0, 4, 16), tone: TYRE, limb: 24, joint: [0, 0.347, z] },
      { geometry: torus(0.29, 0.008, 0, 0.347, z, 0, Math.PI / 2, 0, 3, 16), tone: SILVER, limb: 24, joint: [0, 0.347, z] },
      ...[0, 1, 2, 3].map((index): Piece => ({ geometry: box(0.006, 0.58, 0.008, 0, 0.347, z, (index * Math.PI) / 4), tone: SILVER, limb: 24, joint: [0, 0.347, z] })),
      { geometry: place(new THREE.TorusGeometry(0.37, 0.018, 3, 8, Math.PI * 0.8), 0, 0.347, z, 0, Math.PI / 2, Math.PI * (z < 0 ? 0.12 : 0.08)), slot: 'tint' },
    ]),
    frame([0, 0.33, -0.02], [0, 0.87, -0.19], 0.022),
    frame([0, 0.33, -0.02], [0, 0.74, 0.36], 0.024),
    frame([0, 0.82, -0.17], [0, 0.86, 0.33]),
    frame([0, 0.33, -0.02], [0, 0.347, -0.53], 0.014),
    frame([0, 0.82, -0.17], [0, 0.347, -0.53], 0.014),
    frame([0, 0.90, 0.33], [0, 0.68, 0.39], 0.026),
    steel([0, 0.68, 0.39], [0, 0.347, 0.53], 0.018),
    steel([0, 0.90, 0.33], [0, 1.03, 0.36], 0.016),
    steel([-0.25, 1.05, 0.34], [0.25, 1.05, 0.34]),
    ...[-0.24, 0.24].map((x): Piece => ({ geometry: tube([x, 1.05, 0.34], [x * 1.02, 1.04, 0.25], 0.02, 0.02, 5), tone: [0.22, 0.11, 0.05] })),
    { geometry: nub(0.065, 0.032, 0.14, 0, 0.915, -0.21, 1), tone: [0.22, 0.11, 0.05] },
    { geometry: loft([[0.80, 0.12, 0.10, 0, 0.60], [1.00, 0.17, 0.14, 0, 0.60]], 8, false), tone: [0.46, 0.28, 0.11] },
    { geometry: loft([[0.80, 0.12, 0.10, 0, 0.60], [0.81, 0.01, 0.01, 0, 0.60]], 8, false), tone: [0.30, 0.17, 0.07] },
    { geometry: torus(0.155, 0.014, 0, 1.0, 0.60, Math.PI / 2, 0, 0, 3, 8), tone: [0.38, 0.22, 0.08] },
    { geometry: nub(0.09, 0.06, 0.09, -0.04, 0.99, 0.59, 1), tone: [0.62, 0.34, 0.10] },
    { geometry: nub(0.07, 0.075, 0.07, 0.07, 0.99, 0.63, 1), tone: LEAF },
    { geometry: box(0.30, 0.02, 0.44, 0, 0.76, -0.56), tone: STEEL },
    { geometry: slab([[-0.80, 0.77], [-0.32, 0.77], [-0.29, 0.99], [-0.83, 0.99]], 0.42, 0.02), tone: [0.50, 0.31, 0.13] },
    ...[[-0.10, -0.68, 0.4], [0.08, -0.54, -0.3], [-0.06, -0.42, 0.2]].map(([x, z, turn], index): Piece => ({ geometry: place(egg(0.075, 0.062, 0.17), x, 1.01 + index * 0.012, z, 0, Math.PI / 2 + turn), tone: [0.66, 0.38, 0.13] })),
    { geometry: torus(0.085, 0.009, 0.045, 0.34, -0.02, 0, Math.PI / 2, 0, 3, 10), tone: STEEL },
    ...[-1, 1].map((side): Piece => ({ geometry: box(0.09, 0.03, 0.07, side * 0.11, 0.34, -0.02), tone: DARK, limb: side < 0 ? 26 : 27 })),
  ])
}

export const bench = () => bind([
  ...[-0.14, 0.02, 0.18].map((z): Piece => ({ geometry: box(1.7, 0.045, 0.13, 0, 0.45, z), tone: PINE })),
  ...[0.62, 0.78, 0.94].map((y): Piece => ({ geometry: box(1.7, 0.11, 0.035, 0, y, -0.23 - (y - 0.62) * 0.2, -0.18), tone: PINE })),
  ...[-0.82, 0.82].flatMap((x): Piece[] => [
    { geometry: tube([x, 0, 0.21], [x, 0.66, 0.21], 0.032, 0.032, 5, false), tone: DARK },
    { geometry: tube([x, 0, -0.19], [x, 1.02, -0.32], 0.032, 0.032, 5, false), tone: DARK },
    { geometry: box(0.07, 0.04, 0.54, x, 0.66, -0.01), tone: OAK },
    { geometry: box(0.05, 0.05, 0.42, x, 0.41, 0.01), tone: DARK },
  ]),
])

export const terrace = () => bind([
  { geometry: rod(0.62, 0.045, 0, 0.74, 0, 0, 0, 0, 0.62, 24), tone: OAK },
  { geometry: rod(0.035, 0.72, 0, 0.36, 0), tone: STEEL },
  { geometry: rod(0.26, 0.06, 0, 0.03, 0, 0, 0, 0, 0.20, 16), tone: STEEL },
  { geometry: rod(0.025, 2.4, 0, 1.4, 0), tone: WHITE },
  { geometry: place(new THREE.ConeGeometry(1.45, 0.5, 8), 0, 2.45, 0), slot: 'tint' },
  { geometry: egg(0.035, 0.05, 0.035, 0, 2.73, 0, 8), tone: WHITE },
  { geometry: loft([[0.765, 0.050, 0.050, 0.24, 0.14], [0.82, 0.066, 0.066, 0.24, 0.14], [0.90, 0.046, 0.046, 0.24, 0.14], [0.955, 0.056, 0.056, 0.24, 0.14]], 12), tone: [0.24, 0.40, 0.52] },
  ...[[-0.30, 0.22], [0.06, -0.38], [-0.34, -0.16]].map(([x, z]): Piece => ({ geometry: loft([[0.765, 0.028, 0.028, x, z], [0.79, 0.038, 0.038, x, z], [0.85, 0.042, 0.042, x, z]], 10), tone: WHITE })),
  ...[0, 1, 2].flatMap((index): Piece[] => {
    const angle = index * 2.1 + 0.4
    const seat = (geometry: THREE.BufferGeometry, tone: Rgb): Piece => ({ geometry: place(geometry, Math.cos(angle) * 1.02, 0, Math.sin(angle) * 1.02, 0, -angle, 0), tone })
    return [
      ...[-0.15, -0.05, 0.05, 0.15].map((x) => seat(box(0.082, 0.022, 0.42, x, 0.455, 0), OAK)),
      ...[0.66, 0.77, 0.88].map((y) => seat(box(0.020, 0.075, 0.42, 0.232 + (y - 0.45) * 0.14, y, 0), OAK)),
      ...[-0.19, 0.19].flatMap((z) => [
        seat(tube([-0.20, 0, z], [0.215, 0.46, z], 0.012, 0.012, 6), DARK),
        seat(tube([0.24, 0, z * 0.9], [-0.19, 0.46, z * 0.9], 0.012, 0.012, 6), DARK),
        seat(tube([0.215, 0.44, z], [0.305, 0.94, z], 0.012, 0.012, 6), DARK),
      ]),
    ]
  }),
])

export const washing = () => bind([
  ...[-2.6, 2.6].map((x): Piece => ({ geometry: rod(0.04, 2.1, x, 1.05, 0, 0, 0, 0, 0.035, 6), tone: STEEL })),
  { geometry: rod(0.009, 5.2, 0, 1.98, 0, 0, 0, Math.PI / 2, 0.009, 4), tone: DARK },
  ...([
    [-1.85, WHITE, [[-0.5, 0], [0.5, 0], [0.5, -1.15], [-0.5, -1.15]]],
    [-0.75, [0.50, 0.20, 0.15], [[-0.16, 0], [0.16, 0], [0.45, -0.2], [0.36, -0.36], [0.23, -0.29], [0.23, -0.78], [-0.23, -0.78], [-0.23, -0.29], [-0.36, -0.36], [-0.45, -0.2]]],
    [0.25, [0.46, 0.60, 0.66], [[-0.36, 0], [0.36, 0], [0.36, -0.62], [-0.36, -0.62]]],
    [1.05, [0.09, 0.17, 0.34], [[-0.2, 0], [0.2, 0], [0.25, -0.98], [0.07, -0.98], [0, -0.35], [-0.07, -0.98], [-0.25, -0.98]]],
    [1.95, WHITE, [[-0.45, 0], [0.45, 0], [0.45, -0.8], [-0.45, -0.8]]],
  ] as Array<[number, Rgb, Array<[number, number]>]>).flatMap(([x, tone, outline]): Piece[] => {
    const points = outline.map(([u, v]) => new THREE.Vector2(u, v))
    const faces = THREE.ShapeUtils.triangulateShape(points, [])
    const fine: number[] = []
    const cut = (a: THREE.Vector2, b: THREE.Vector2, c: THREE.Vector2, depth: number) => {
      if (!depth) { for (const point of [a, b, c]) fine.push(x + point.x, 1.975 + point.y, 0); return }
      const ab = a.clone().lerp(b, 0.5)
      const bc = b.clone().lerp(c, 0.5)
      const ca = c.clone().lerp(a, 0.5)
      cut(a, ab, ca, depth - 1); cut(ab, b, bc, depth - 1); cut(ca, bc, c, depth - 1); cut(ab, bc, ca, depth - 1)
    }
    for (const [a, b, c] of faces) cut(points[a], points[b], points[c], 2)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(fine, 3))
    g.computeVertexNormals()
    return [
      { geometry: g, slot: 'cloth', tone, limb: 6, joint: [x, 1.975, 0] },
      ...[-0.14, 0.14].map((u): Piece => ({ geometry: box(0.03, 0.08, 0.03, x + u, 1.985, 0), tone: OAK })),
    ]
  }),
])

export const stop = () => {
  const roll = seeded('shelter')
  const beam = (w: number, h: number, d: number, x: number, y: number, z: number, rx = 0): Piece => ({ geometry: box(w, h, d, x, y, z, rx), slot: 'oak', shade: h > w && h > d ? own : (u, v, q) => (w > d ? [v + q * 0.7, u, q] : [v + u * 0.7, q, u]) })
  const boards = (from: number, to: number, bottom: number, top: number, at: number, side: boolean) => {
    const pieces: Piece[] = []
    for (let u = from; u < to - 0.05; u += 0.17) {
      const lap = 0.018 + roll() * 0.012
      pieces.push(side ? beam(0.03, top - bottom, 0.16, at + lap, (top + bottom) / 2, u + 0.085) : beam(0.16, top - bottom, 0.03, u + 0.085, (top + bottom) / 2, at + lap))
    }
    return pieces
  }
  const slope = 0.46
  return bind([
    { geometry: box(3.3, 0.44, 0.24, 0, 0.1, -0.68), slot: 'wall', shade: own },
    ...[-1.53, 1.53].map((x): Piece => ({ geometry: box(0.24, 0.44, 1.5, x, 0.1, 0.05), slot: 'wall', shade: own })),
    ...boards(-1.5, 1.5, 0.32, 1.28, -0.68, false),
    ...[-1.5, 1.5].flatMap((x) => boards(-0.6, 0.74, 0.32, 1.28, x, true)),
    ...[-1.5, -0.5, 0.5, 1.5].map((x) => beam(0.11, 2.1, 0.11, x, 1.2, -0.68)),
    ...[-1.5, 1.5].map((x) => beam(0.13, 2.1, 0.13, x, 1.2, 0.74)),
    ...[1.32, 2.22].map((y) => beam(3.2, 0.1, 0.12, 0, y, -0.68)),
    beam(3.4, 0.15, 0.13, 0, 2.24, 0.74),
    ...[-1.5, 1.5].flatMap((x) => [beam(0.1, 0.1, 1.5, x, 2.24, 0.03), beam(0.1, 0.09, 1.5, x, 1.32, 0.03)]),
    ...[-1, 1].flatMap((side) => Array.from({ length: 7 }, (_, row): Piece => {
      const down = 0.09 + row * 0.158
      return { geometry: box(3.75, 0.035, 0.2, 0, 2.78 - down * Math.sin(slope) + 0.012, 0.03 + side * down * Math.cos(slope), side * (slope - 0.09)), tone: [0.235 + (row % 2) * 0.03, 0.215 + (row % 3) * 0.018, 0.19] }
    })),
    beam(3.8, 0.07, 0.12, 0, 2.80, 0.03),
    ...[-1.6, 1.6].flatMap((x) => [beam(0.05, 0.1, 1.08, x, 2.50, -0.45, -slope), beam(0.05, 0.1, 1.08, x, 2.50, 0.51, slope)]),
    ...[-1.5, 1.5].map((x): Piece => {
      const gable = new THREE.Shape([new THREE.Vector2(-0.78, 2.26), new THREE.Vector2(0.78, 2.26), new THREE.Vector2(0, 2.70)])
      return { geometry: new THREE.ShapeGeometry(gable).rotateY(Math.PI / 2).translate(x, 0, 0.03).toNonIndexed(), slot: 'oak', shade: own }
    }),
    beam(2.7, 0.06, 0.4, 0, 0.50, -0.42),
    ...[-1, 0, 1].map((x) => beam(0.07, 0.3, 0.32, x, 0.33, -0.42)),
    { geometry: box(0.52, 0.66, 0.02, -0.95, 0.94, -0.63), tone: PAPER },
    { geometry: box(0.36, 0.26, 0.02, 0.2, 1.0, -0.63), tone: [0.55, 0.68, 0.42] },
    { geometry: rod(0.035, 2.9, 1.95, 1.45, 0.9, 0, 0, 0, 0.035, 8), tone: STEEL },
    { geometry: box(0.4, 0.4, 0.04, 1.95, 2.72, 0.9), tone: [0.82, 0.60, 0.03] },
    { geometry: box(0.28, 0.07, 0.05, 1.95, 2.74, 0.9), tone: DARK },
  ])
}

export const boat = () => {
  const hull = new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5)
  hull.scale(1.35, 1.05, 4.2)
  const position = hull.getAttribute('position')
  for (let index = 0; index < position.count; index += 1) {
    const z = position.getZ(index)
    if (z > 0) position.setX(index, position.getX(index) * (1 - (z / 4.2) * 0.35))
    else position.setX(index, position.getX(index) * (1 - (-z / 4.2) * 0.08))
  }
  hull.translate(0, 0.72, 0)
  hull.computeVertexNormals()
  const sail = (points: Array<[number, number]>, depth: number) => {
    const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)))
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false })
    g.rotateY(-Math.PI / 2)
    return g
  }
  return bind([
    { geometry: hull, tone: WHITE },
    { geometry: place(new THREE.CylinderGeometry(1, 1, 0.06, 20), 0, 0.74, 0).scale(1.2, 1, 4), tone: OAK },
    { geometry: soft(1.3, 0.5, 1.9, 0.18, 0, 1.0, 0.35), tone: WHITE },
    { geometry: rod(0.05, 8.6, 0, 5, 0.75), tone: STEEL },
    { geometry: rod(0.045, 3.7, 0, 1.75, -1.05, Math.PI / 2), tone: STEEL },
    { geometry: place(sail([[-0.62, 1.9], [2.75, 1.95], [0.4, 5.6], [-0.62, 9.1]], 0.03), 0, 0, 0).rotateY(0).scale(1, 1, -1), slot: 'cloth', tone: WHITE, limb: 7, joint: [0, 2, 0.75] },
    { geometry: place(sail([[0.95, 1.5], [3.95, 1.3], [0.95, 7.9]], 0.03), 0, 0, 0), slot: 'cloth', tone: WHITE, limb: 7, joint: [0, 2, 0.75] },
  ])
}

const streamer = () => {
  const cloth = new THREE.BoxGeometry(5.6, 1.7, 0.03, 22, 2, 1)
  const at = cloth.getAttribute('position')
  for (let index = 0; index < at.count; index += 1) {
    const along = (at.getX(index) + 2.8) / 5.6
    at.setY(index, at.getY(index) * (1 - 0.52 * along) - 0.22 * along + 0.18 * Math.sin(along * 6.2))
    at.setZ(index, at.getZ(index) + 0.34 * Math.sin(along * 7.4) * along)
  }
  cloth.computeVertexNormals()
  return place(cloth, 2.9, 6.1, 0)
}

export const stake = () => bind([
  { geometry: rod(0.20, 7.4, 0, 3.6, 0, 0, 0, 0, 0.15), tone: [0.52, 0.36, 0.20] },
  { geometry: ball(0.26, 0.26, 0.26, 0, 7.3, 0, 8), tone: [0.52, 0.36, 0.20] },
  { geometry: streamer(), slot: 'cloth', tone: [-1, 0, 0], limb: 8, joint: [0, 6.1, 0] },
])

const beam = (a: Vec, b: Vec, r = 0.13): Piece => ({ geometry: tube(a, b, r, r, 6, false), tone: [0.62, 0.43, 0.23] })
const poles = (a: Vec, b: Vec): Piece => ({ geometry: tube(a, b, 0.055, 0.055, 6, false), tone: STEEL })
export const framing = () => bind([
  { geometry: box(9.4, 0.3, 6.6, 0, 0.15, 0), tone: [0.74, 0.70, 0.62] },
  ...[-4.4, -1.5, 1.5, 4.4].flatMap((x): Piece[] => [
    beam([x, 0.2, -3], [x, 3.4, -3]), beam([x, 0.2, 3], [x, 3.4, 3]),
    beam([x, 3.4, -3.4], [x, 6.6, 0]), beam([x, 3.4, 3.4], [x, 6.6, 0]), beam([x, 3.4, -3], [x, 3.4, 3], 0.11),
  ]),
  ...[-3, 0, 3].map((z) => beam([-4.6, z ? 3.4 : 6.6, z], [4.6, z ? 3.4 : 6.6, z], 0.15)),
  beam([-4.4, 0.4, 3], [-1.5, 3.2, 3], 0.09), beam([4.4, 0.4, 3], [1.5, 3.2, 3], 0.09),
  { geometry: box(3.0, 1.5, 0.26, -2.95, 0.95, 3), slot: 'tint' }, { geometry: box(2.9, 1.1, 0.26, 2.95, 0.75, 3), slot: 'tint' },
  { geometry: box(0.26, 1.9, 5.8, 4.4, 1.15, 0), slot: 'tint' }, { geometry: box(0.26, 1.3, 5.8, -4.4, 0.85, 0), slot: 'tint' },
  ...[-5.2, -1.7, 1.7, 5.2].flatMap((x): Piece[] => [poles([x, 0, 4.1], [x, 5.4, 4.1]), poles([x, 0, 5.1], [x, 5.4, 5.1])]),
  ...[2.2, 4.4].flatMap((y): Piece[] => [poles([-5.4, y, 4.1], [5.4, y, 4.1]), poles([-5.4, y, 5.1], [5.4, y, 5.1])]),
  { geometry: box(10.6, 0.1, 0.95, 0, 2.3, 4.6), tone: OAK },
  { geometry: place(new THREE.BoxGeometry(1.9, 1.1, 0.03, 10, 2, 1), 0.98, 8.3, 0), slot: 'cloth', tone: [-1, 0, 0], limb: 8, joint: [0, 8.3, 0] },
  beam([0, 6.5, 0], [0, 9.0, 0], 0.07),
])

export const roller = () => bind([
  { geometry: rod(0.62, 1.7, 0, 0.62, 1.15, 0, 0, Math.PI / 2, 0.62, 22), tone: [0.42, 0.44, 0.45] },
  { geometry: soft(1.45, 0.9, 1.7, 0.16, 0, 1.15, -0.55), tone: [0.80, 0.52, 0.06] },
  { geometry: rod(0.6, 0.42, 0.62, 0.6, -0.9, 0, 0, Math.PI / 2, 0.6, 18), tone: TYRE },
  { geometry: rod(0.6, 0.42, -0.62, 0.6, -0.9, 0, 0, Math.PI / 2, 0.6, 18), tone: TYRE },
  ...[-0.62, 0.62].flatMap((x) => [-1.2, 0.2].map((z): Piece => ({ geometry: rod(0.035, 1.35, x, 2.1, z), tone: DARK }))),
  { geometry: soft(1.6, 0.12, 1.9, 0.05, 0, 2.8, -0.5), tone: [0.80, 0.52, 0.06] },
  { geometry: soft(0.5, 0.5, 0.42, 0.08, 0, 1.75, -0.7), tone: DARK },
])

const planks = (w: number, h: number, d: number, x: number, y: number, z: number, turn = 0): Piece[] => {
  const c = Math.cos(turn)
  const s = Math.sin(turn)
  const at = (u: number, v: number): [number, number] => [x + u * c + v * s, z - u * s + v * c]
  return [
    ...[0.2, 0.5, 0.8].flatMap((row) => [-1, 1].flatMap((side): Piece[] => {
      const [ax, az] = at(0, (side * d) / 2)
      const [bx, bz] = at((side * w) / 2, 0)
      return [{ geometry: box(w, h * 0.24, 0.02, ax, y + row * h, az, 0, turn), tone: PINE }, { geometry: box(0.02, h * 0.24, d, bx, y + row * h, bz, 0, turn), tone: PINE }]
    })),
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz): Piece => {
      const [px, pz] = at((sx * w) / 2, (sz * d) / 2)
      return { geometry: box(0.045, h, 0.045, px, y + h / 2, pz, 0, turn), tone: OAK }
    })),
  ]
}

const produce = (x: number, y: number, z: number, w: number, d: number, tone: Rgb, r = 0.055): Piece[] => [-1, 0, 1].flatMap((i) => [-1, 1].map((j): Piece => ({
  geometry: nub(r, r * 0.9, r, x + i * (w / 2 - r) + j * 0.012, y + Math.abs(i) * -0.012 + (i === 0 ? 0.02 : 0), z + j * (d / 2 - r), 1), tone,
})))

const blooms = (x: number, y: number, z: number, r: number, count: number, slot: Slot, tone: Rgb): Piece[] => Array.from({ length: count }, (_, index): Piece => {
  const angle = index * 2.39996
  const far = Math.sqrt((index + 0.5) / count) * r
  return { geometry: nub(0.065, 0.045, 0.065, x + Math.cos(angle) * far, y + (r - far) * 0.5 + (index % 3) * 0.025, z + Math.sin(angle) * far), slot, tone }
})

const terracotta = (x: number, z: number, r: number, h: number): Piece[] => [
  { geometry: loft([[0, r * 0.68, r * 0.68, x, z], [h * 0.86, r * 0.96, r * 0.96, x, z]], 10, false), tone: [0.48, 0.17, 0.07] },
  { geometry: loft([[h * 0.84, r * 1.08, r * 1.08, x, z], [h, r * 1.08, r * 1.08, x, z]], 10, false), tone: [0.54, 0.20, 0.09] },
  { geometry: loft([[h - 0.02, r, r, x, z], [h - 0.01, 0.01, 0.01, x, z]], 10, false), tone: [0.07, 0.045, 0.03] },
]

const zinc = (x: number, z: number, w: number, h: number): Piece[] => [
  { geometry: box(w, h, w * 0.55, x, h / 2, z), tone: [0.34, 0.37, 0.40] },
  { geometry: box(w + 0.03, 0.035, w * 0.55 + 0.03, x, h, z), tone: [0.50, 0.53, 0.56] },
]

export const olive = () => {
  const roll = seeded('great-olive')
  const pieces: Piece[] = [
    { geometry: loft([[0, 0.24, 0.24], [0.10, 0.27, 0.27], [0.46, 0.38, 0.38], [0.60, 0.39, 0.39]], 18, true), tone: [0.50, 0.205, 0.095] },
    { geometry: loft([[0.58, 0.425, 0.425], [0.60, 0.44, 0.44], [0.68, 0.44, 0.44], [0.70, 0.42, 0.42]], 18, true), tone: [0.56, 0.235, 0.110] },
    { geometry: loft([[0.66, 0.37, 0.37], [0.67, 0.01, 0.01]], 18, false), tone: [0.09, 0.060, 0.040] },
    { geometry: tube([0.01, 0.62, 0], [0.05, 1.20, 0.03], 0.050, 0.036, 7), tone: [0.24, 0.19, 0.14] },
  ]
  const leaves: number[] = []
  const facing: number[] = []
  const tones: Array<[number, number, number]> = []
  for (let limb = 0; limb < 15; limb += 1) {
    const turn = limb * 2.39996
    const rise = 0.30 + ((limb * 0.618) % 1) * 0.72
    const reach = 0.56 * Math.sqrt(Math.max(0.12, 1 - Math.pow(rise * 1.6 - 1.0, 2)))
    const from = new THREE.Vector3(0.05, 1.12 + rise * 0.12, 0.03)
    const to = new THREE.Vector3(0.05 + Math.cos(turn) * reach, 1.16 + rise * 0.86, 0.03 + Math.sin(turn) * reach)
    pieces.push({ geometry: tube(from.toArray() as Vec, to.toArray() as Vec, 0.017, 0.005, 4, false), tone: [0.25, 0.20, 0.15] })
    for (let leaf = 0; leaf < 96; leaf += 1) {
      const root = from.clone().lerp(to, 0.32 + roll() * 0.74).add(new THREE.Vector3((roll() - 0.5) * 0.26, (roll() - 0.5) * 0.22, (roll() - 0.5) * 0.26))
      const run = new THREE.Vector3(Math.cos(turn) + (roll() - 0.5) * 2, 0.2 + roll() * 0.9, Math.sin(turn) + (roll() - 0.5) * 2).normalize()
      const wide = new THREE.Vector3(roll() - 0.5, roll() - 0.5, roll() - 0.5).cross(run).normalize()
      const long = 0.085 + roll() * 0.05
      const tip = root.clone().addScaledVector(run, long)
      const left = root.clone().addScaledVector(run, long * 0.5).addScaledVector(wide, 0.016)
      const right = root.clone().addScaledVector(run, long * 0.5).addScaledVector(wide, -0.016)
      const out = root.clone().sub(new THREE.Vector3(0.05, 1.5, 0.03)).normalize().add(new THREE.Vector3(0, 0.45, 0)).normalize()
      const tone = roll()
      for (const point of [root, left, tip, root, tip, right]) { leaves.push(point.x, point.y, point.z); facing.push(out.x, out.y, out.z); tones.push(tone < 0.2 ? [0.25, 0.31, 0.20] : tone < 0.7 ? [0.105, 0.170, 0.065] : [0.155, 0.225, 0.100]) }
    }
  }
  const crown = new THREE.BufferGeometry()
  crown.setAttribute('position', new THREE.Float32BufferAttribute(leaves, 3))
  crown.setAttribute('normal', new THREE.Float32BufferAttribute(facing, 3))
  let at = 0
  pieces.push({ geometry: crown, shade: () => tones[at++] })
  return bind(pieces)
}

export const can = () => bind([
  { geometry: loft([[0, 0.085, 0.085], [0.02, 0.095, 0.095], [0.20, 0.085, 0.085], [0.21, 0.07, 0.07]], 12, true), tone: [0.075, 0.200, 0.130] },
  { geometry: tube([0, 0.05, 0.08], [0, 0.23, 0.30], 0.014, 0.010, 6, false), tone: [0.075, 0.200, 0.130] },
  { geometry: rod(0.034, 0.02, 0, 0.24, 0.31, 0.9, 0, 0, 0.026, 10), tone: [0.50, 0.40, 0.16] },
  { geometry: torus(0.085, 0.009, 0, 0.21, -0.02, 0, Math.PI / 2, 0, 5, 14), tone: [0.060, 0.160, 0.105] },
])

export const pots = () => bind([
  ...terracotta(-0.04, 0, 0.21, 0.36),
  { geometry: egg(0.19, 0.15, 0.19, -0.04, 0.43, 0, 7), tone: LEAF },
  ...blooms(-0.04, 0.54, 0, 0.17, 9, 'tint', WHITE),
  ...zinc(0.52, 0.02, 0.56, 0.30),
  ...[-0.15, 0, 0.15].map((x): Piece => ({ geometry: egg(0.11, 0.12, 0.11, 0.52 + x, 0.38, 0.02, 7), tone: [0.13, 0.22, 0.10] })),
  ...blooms(0.52, 0.49, 0.02, 0.17, 6, 'fixed', [0.80, 0.78, 0.70]),
  ...terracotta(0.20, 0.26, 0.11, 0.18),
  { geometry: egg(0.10, 0.13, 0.10, 0.20, 0.27, 0.26, 7), tone: [0.07, 0.17, 0.07] },
])

export const bins = () => bind(([[-0.36, [0.035, 0.11, 0.06]], [0.36, [0.045, 0.05, 0.058]]] as Array<[number, Rgb]>).flatMap(([x, tone]): Piece[] => [
  { geometry: slab([[-0.26, 0.08], [0.24, 0.08], [0.33, 1.0], [-0.34, 1.0]], 0.60, 0.04).translate(x, 0, 0), tone, slot: x < 0 ? 'tint' : 'fixed' },
  { geometry: box(0.66, 0.07, 0.74, x, 1.035, 0, 0.03), tone, slot: x < 0 ? 'tint' : 'fixed' },
  { geometry: rod(0.022, 0.56, x, 1.04, -0.40, 0, 0, Math.PI / 2, 0.022, 6), tone: DARK },
  { geometry: box(0.16, 0.16, 0.012, x, 0.72, 0.318, 0.10), tone: PAPER },
  ...[-0.26, 0.26].flatMap((u): Piece[] => wheel(x + u, 0.11, -0.27, 0.11, 0.07, DARK, 8)),
]))

export const postbox = () => bind([
  { geometry: loft([[0, 0.29, 0.29], [0.14, 0.29, 0.29], [0.15, 0.25, 0.25]], 14, false), tone: BLACK },
  { geometry: loft([[0.14, 0.25, 0.25], [1.34, 0.25, 0.25]], 14, false), tone: RED },
  { geometry: loft([[1.32, 0.29, 0.29], [1.38, 0.30, 0.30], [1.41, 0.27, 0.27], [1.50, 0.17, 0.17], [1.54, 0.03, 0.03]], 14), tone: RED },
  { geometry: box(0.26, 0.035, 0.05, 0, 1.16, 0.235), tone: BLACK },
  { geometry: box(0.31, 0.04, 0.07, 0, 1.20, 0.235), tone: RED },
  { geometry: box(0.21, 0.22, 0.02, 0, 0.90, 0.248), tone: PAPER },
  { geometry: box(0.012, 0.52, 0.012, -0.13, 0.72, 0.215), tone: [0.36, 0.02, 0.015] },
  { geometry: box(0.012, 0.52, 0.012, 0.13, 0.72, 0.215), tone: [0.36, 0.02, 0.015] },
])

export const board = () => bind([
  ...[-0.72, 0.72].map((x): Piece => ({ geometry: box(0.1, 2.05, 0.1, x, 1.02, 0), tone: OAK })),
  { geometry: box(1.36, 0.92, 0.07, 0, 1.38, 0), tone: [0.07, 0.17, 0.12] },
  { geometry: box(1.46, 0.07, 0.11, 0, 1.87, 0), tone: OAK },
  { geometry: box(1.46, 0.07, 0.11, 0, 0.89, 0), tone: OAK },
  ...[-1, 1].map((side): Piece => ({ geometry: box(0.86, 0.035, 0.24, side * 0.40, 2.12, 0, 0, 0, -side * 0.26), tone: [0.10, 0.12, 0.14] })),
  ...([[-0.45, 1.55, 0.3, 0.4, PAPER], [-0.08, 1.45, 0.26, 0.2, [0.85, 0.66, 0.08]], [0.32, 1.52, 0.38, 0.28, PAPER], [-0.38, 1.12, 0.34, 0.24, [0.30, 0.55, 0.70]], [0.08, 1.15, 0.24, 0.32, PAPER], [0.44, 1.13, 0.22, 0.22, [0.75, 0.25, 0.15]]] as Array<[number, number, number, number, Rgb]>).flatMap(([x, y, w, h, tone]): Piece[] => [
    { geometry: box(w, h, 0.012, x, y, 0.042, 0, 0, x * 0.08), tone },
    { geometry: box(w * 0.7, 0.022, 0.006, x, y + h * 0.22, 0.05, 0, 0, x * 0.08), tone: DARK },
    { geometry: box(w * 0.55, 0.014, 0.006, x, y - h * 0.08, 0.05, 0, 0, x * 0.08), tone: STEEL },
  ]),
])

export const pole = () => bind([
  { geometry: rod(0.135, 7.6, 0, 3.7, 0, 0, 0, 0, 0.085, 14), slot: 'tar', shade: (u, v, w) => [Math.atan2(u, w) * 0.16, v, 0] },
  { geometry: rod(0.092, 0.05, 0, 7.52, 0, 0, 0, 0, 0.06, 14), tone: STEEL },
  { geometry: box(1.1, 0.09, 0.09, 0, 7.15, 0), slot: 'tar', shade: (u, v, w) => [v + w, u, 0] },
  { geometry: box(0.8, 0.09, 0.09, 0, 6.82, 0), slot: 'tar', shade: (u, v, w) => [v + w, u, 0] },
  ...Array.from({ length: 6 }, (_, step): Piece => ({ geometry: rod(0.011, 0.34, step % 2 ? 0.1 : -0.1, 3.5 + step * 0.42, 0, 0, 0, Math.PI / 2, 0.011, 5), tone: STEEL })),
  { geometry: box(0.15, 0.10, 0.012, 0, 2.55, 0.128), tone: [0.82, 0.62, 0.04] },
  ...[-0.48, -0.2, 0.2, 0.48].map((x): Piece => ({ geometry: egg(0.035, 0.06, 0.035, x, 7.24, 0, 5), tone: [0.7, 0.75, 0.72] })),
  { geometry: rod(0.03, 2.3, 0.125, 1.1, 0.02, 0, 0, 0, 0.03, 6), tone: [0.16, 0.17, 0.17] },
])

export const stall = () => bind([
  { geometry: box(1.7, 0.06, 0.78, 0, 0.80, 0), tone: PINE },
  { geometry: box(1.7, 0.36, 0.03, 0, 0.60, 0.37), tone: OAK },
  { geometry: box(0.62, 0.22, 0.012, -0.3, 0.60, 0.39), tone: BLACK },
  ...[0.66, 0.60, 0.54].map((y, index): Piece => ({ geometry: box(0.46 - index * 0.08, 0.018, 0.006, -0.3, y, 0.398), tone: PAPER })),
  ...[-0.8, 0.8].flatMap((x): Piece[] => [
    { geometry: box(0.07, 0.8, 0.07, x, 0.4, 0.34), tone: OAK },
    { geometry: box(0.07, 2.05, 0.07, x, 1.02, -0.34), tone: OAK },
  ]),
  ...Array.from({ length: 8 }, (_, index): Piece => ({ geometry: box(0.23, 0.03, 0.92, -0.805 + index * 0.23, 2.0, 0.0, 0.27), slot: index % 2 ? 'tint' : 'fixed', tone: PAPER })),
  ...Array.from({ length: 8 }, (_, index): Piece => ({ geometry: box(0.23, 0.13, 0.02, -0.805 + index * 0.23, 1.81, 0.445), slot: index % 2 ? 'tint' : 'fixed', tone: PAPER })),
  ...planks(0.46, 0.14, 0.36, -0.55, 0.83, 0.10),
  ...produce(-0.55, 0.94, 0.10, 0.42, 0.3, [0.66, 0.05, 0.02]),
  ...planks(0.46, 0.14, 0.36, 0.0, 0.83, 0.10),
  ...produce(0.0, 0.94, 0.10, 0.42, 0.3, [0.20, 0.36, 0.05]),
  ...planks(0.46, 0.14, 0.36, 0.55, 0.83, 0.10),
  ...produce(0.55, 0.94, 0.10, 0.42, 0.3, [0.80, 0.34, 0.03], 0.06),
  ...[-0.5, -0.3, -0.1].map((x): Piece => ({ geometry: rod(0.07, 0.18, x, 0.92, -0.22, 0, 0, 0, 0.055, 8), tone: [0.45, 0.14, 0.04] })),
  { geometry: box(0.18, 0.14, 0.14, 0.5, 0.90, -0.2), tone: DARK },
  ...zinc(1.02, 0.18, 0.28, 0.3),
  ...blooms(1.02, 0.42, 0.18, 0.16, 8, 'fixed', [0.82, 0.62, 0.05]),
])

export const crates = () => bind([
  ...planks(0.52, 0.30, 0.38, -0.22, 0, 0, 0.1),
  ...planks(0.52, 0.30, 0.38, 0.34, 0, 0.05, -0.15),
  ...planks(0.52, 0.30, 0.38, 0.02, 0.31, 0.02, 0.25),
  ...produce(0.02, 0.59, 0.02, 0.46, 0.32, [0.62, 0.30, 0.05], 0.06),
])

export const picnic = () => bind([
  ...[-0.26, -0.09, 0.09, 0.26].map((z): Piece => ({ geometry: box(1.6, 0.045, 0.16, 0, 0.76, z), tone: PINE })),
  ...[-0.66, 0.66].map((z): Piece => ({ geometry: box(1.6, 0.05, 0.24, 0, 0.45, z), tone: PINE })),
  ...[-0.62, 0.62].flatMap((x): Piece[] => [
    { geometry: tube([x, 0, -0.52], [x, 0.74, -0.2], 0.035, 0.035, 4, false), tone: OAK },
    { geometry: tube([x, 0, 0.52], [x, 0.74, 0.2], 0.035, 0.035, 4, false), tone: OAK },
    { geometry: box(0.07, 0.07, 1.5, x, 0.40, 0), tone: OAK },
  ]),
  { geometry: rod(0.06, 0.2, 0.1, 0.88, 0.04, 0, 0, 0, 0.05, 8), tone: WHITE },
  ...[-0.35, 0.42].map((x): Piece => ({ geometry: rod(0.035, 0.1, x, 0.83, x * 0.3, 0, 0, 0, 0.042, 7), tone: [0.62, 0.16, 0.08] })),
  { geometry: rod(0.15, 0.02, -0.12, 0.80, -0.08, 0, 0, 0, 0.15, 10), tone: WHITE },
  { geometry: egg(0.09, 0.05, 0.07, -0.12, 0.84, -0.08, 7), tone: [0.55, 0.30, 0.08] },
])

export const cone = () => bind([
  { geometry: box(0.34, 0.04, 0.34, 0, 0.02, 0), tone: BLACK },
  { geometry: loft([[0.04, 0.13, 0.13], [0.26, 0.089, 0.089]], 10, false), tone: [0.90, 0.16, 0.01] },
  { geometry: loft([[0.26, 0.09, 0.09], [0.44, 0.058, 0.058]], 10, false), tone: WHITE },
  { geometry: loft([[0.44, 0.058, 0.058], [0.68, 0.018, 0.018]], 10), tone: [0.90, 0.16, 0.01] },
])

export const trestle = () => bind([
  ...[-0.65, 0.65].flatMap((x): Piece[] => [
    { geometry: tube([x, 0, -0.26], [x, 0.98, 0], 0.028, 0.028, 4, false), tone: STEEL },
    { geometry: tube([x, 0, 0.26], [x, 0.98, 0], 0.028, 0.028, 4, false), tone: STEEL },
  ]),
  ...[0.9, 0.55].flatMap((y): Piece[] => Array.from({ length: 8 }, (_, index): Piece => ({ geometry: box(0.2, 0.17, 0.04, -0.7 + index * 0.2, y, (1 - y) * 0.27 + 0.02), tone: index % 2 ? WHITE : RED }))),
])

export const pram = () => bind([
  { geometry: slab([[-0.20, 0.56], [0.16, 0.52], [0.24, 0.62], [-0.06, 0.70], [-0.20, 0.96], [-0.28, 0.92]], 0.38, 0.05), slot: 'tint' },
  { geometry: place(new THREE.SphereGeometry(0.22, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.92, -0.14, 0.35, 0, 0), slot: 'tint' },
  { geometry: egg(0.10, 0.14, 0.09, 0, 0.74, -0.08, 8), tone: [0.55, 0.30, 0.08] },
  { geometry: egg(0.072, 0.075, 0.07, 0, 0.93, -0.06, 8), tone: [0.62, 0.38, 0.27] },
  ...[-0.19, 0.19].flatMap((x): Piece[] => [
    { geometry: tube([x, 0.55, -0.10], [x, 1.03, -0.50], 0.015, 0.015, 5, false), tone: DARK },
    { geometry: tube([x, 0.14, 0.30], [x, 0.58, -0.06], 0.015, 0.015, 4, false), tone: DARK },
    { geometry: tube([x, 0.14, -0.28], [x, 0.58, -0.06], 0.015, 0.015, 4, false), tone: DARK },
    ...[-0.28, 0.30].flatMap((z): Piece[] => [
      { geometry: torus(0.11, 0.028, x * 1.2, 0.138, z, 0, Math.PI / 2, 0, 4, 10), tone: TYRE, limb: 24, joint: [x * 1.2, 0.138, z] },
      { geometry: box(0.02, 0.19, 0.025, x * 1.2, 0.138, z), tone: SILVER, limb: 24, joint: [x * 1.2, 0.138, z] },
    ]),
  ]),
  { geometry: rod(0.02, 0.42, 0, 1.03, -0.50, 0, 0, Math.PI / 2, 0.02, 6), tone: DARK },
])

export const barrow = () => bind([
  { geometry: slab([[-0.30, 0.66], [-0.12, 0.34], [0.34, 0.36], [0.56, 0.68]], 0.64, 0.05), slot: 'tint' },
  { geometry: egg(0.27, 0.10, 0.34, 0, 0.67, 0.1, 9), tone: [0.11, 0.065, 0.04] },
  { geometry: egg(0.16, 0.12, 0.14, 0.05, 0.73, 0.16, 6), tone: LEAF },
  ...blooms(0.05, 0.83, 0.16, 0.14, 6, 'fixed', [0.70, 0.08, 0.06]),
  { geometry: torus(0.14, 0.05, 0, 0.19, 0.52, 0, Math.PI / 2, 0, 5, 12), tone: TYRE, limb: 24, joint: [0, 0.19, 0.52] },
  { geometry: box(0.04, 0.22, 0.04, 0, 0.19, 0.52), tone: STEEL, limb: 24, joint: [0, 0.19, 0.52] },
  ...[-0.22, 0.22].flatMap((x): Piece[] => [
    { geometry: tube([x * 0.4, 0.19, 0.52], [x * 1.05, 0.90, -0.55], 0.018, 0.018, 5, false), tone: STEEL },
    { geometry: tube([x * 0.95, 0.48, -0.08], [x, 0.0, -0.16], 0.016, 0.016, 4, false), tone: STEEL },
    { geometry: tube([x * 1.0, 0.86, -0.49], [x * 1.08, 0.93, -0.60], 0.027, 0.027, 6), tone: BLACK },
  ]),
])

export const lamp = () => bind([
  { geometry: rod(0.05, 3.4, 0, 1.7, 0, 0, 0, 0, 0.035), tone: [0.14, 0.16, 0.18] },
  { geometry: rod(0.24, 0.1, 0, 3.42, 0, 0, 0, 0, 0.18, 14), tone: [0.14, 0.16, 0.18] },
  { geometry: rod(0.17, 0.05, 0, 3.36, 0, 0, 0, 0, 0.17, 14), slot: 'lamp', tone: [1, 0.95, 0.82] },
])

export const jetty = () => bind([
  { geometry: box(2.6, 0.16, 30, 0, 1.5, 0), tone: [0.44, 0.33, 0.22] },
  ...Array.from({ length: 7 }, (_, index) => index * 4.6 - 13.8).flatMap((z) => [-1.15, 1.15].map((x): Piece => ({ geometry: rod(0.13, 4.6, x, 0, z), tone: [0.33, 0.25, 0.17] }))),
])

const YELLOW: Rgb = [0.80, 0.52, 0.05]

export const bale = () => bind([{ geometry: rod(0.75, 1.25, 0, 0.72, 0, 0, 0, Math.PI / 2, 0.75, 18), tone: [0.72, 0.54, 0.22] }, { geometry: rod(0.5, 1.28, 0, 0.72, 0, 0, 0, Math.PI / 2, 0.5, 14), tone: [0.58, 0.42, 0.16] }])

export const logs = () => bind([[-0.9, 0.4], [-0.3, 0.4], [0.3, 0.4], [0.9, 0.4], [-0.6, 0.92], [0, 0.92], [0.6, 0.92], [-0.3, 1.44], [0.3, 1.44]].flatMap(([z, y]): Piece[] => [
  { geometry: rod(0.31, 5.4, 0, y, z, 0, 0, Math.PI / 2, 0.29, 10), tone: [0.20, 0.13, 0.08] },
  { geometry: rod(0.25, 5.44, 0, y, z, 0, 0, Math.PI / 2, 0.24, 10), tone: [0.66, 0.47, 0.27] },
]))

export const digger = () => bind([
  { geometry: soft(2.3, 0.7, 3.2, 0.3, 0, 0.42, 0), tone: TYRE },
  { geometry: soft(2.2, 0.9, 2.5, 0.12, 0, 1.4, -0.3), tone: YELLOW },
  { geometry: soft(0.95, 1.3, 1.3, 0.1, -0.55, 2.3, 0.3), slot: 'glass' },
  { geometry: box(1.0, 0.1, 1.4, -0.55, 3.0, 0.3), tone: YELLOW },
  { geometry: box(0.34, 0.42, 3.4, 0.45, 2.8, 1.9, -0.62), tone: YELLOW },
  { geometry: box(0.28, 0.34, 2.5, 0.45, 2.55, 3.95, 0.98), tone: YELLOW },
  { geometry: soft(0.95, 0.75, 0.8, 0.14, 0.45, 1.2, 4.5), tone: STEEL },
])

export const dumper = () => bind([
  { geometry: soft(2.3, 1.0, 1.4, 0.14, 0, 1.75, 2.0), tone: YELLOW },
  { geometry: box(1.9, 0.62, 0.08, 0, 2.05, 2.68), slot: 'glass' },
  { geometry: place(new THREE.CylinderGeometry(1.75, 1.15, 1.25, 4, 1), 0, 2.1, -0.9, 0, Math.PI / 4, 0).scale(1, 1, 1.3), tone: YELLOW },
  { geometry: ball(1.15, 0.5, 1.5, 0, 2.75, -1.1, 8), tone: [0.46, 0.15, 0.09] },
  { geometry: box(1.5, 0.4, 5, 0, 1.05, 0), tone: DARK },
  ...[-1.05, 1.05].flatMap((x) => [1.7, -0.7, -2.1].map((z): Piece => ({ geometry: rod(0.68, 0.5, x, 0.68, z, 0, 0, Math.PI / 2, 0.68, 16), tone: TYRE }))),
])

export const turbine = () => bind([
  { geometry: rod(0.75, 30, 0, 15, 0, 0, 0, 0, 0.42, 14), tone: WHITE },
  { geometry: soft(1.2, 1.2, 3, 0.4, 0, 30.4, 0.4), tone: WHITE },
  { geometry: ball(0.6, 0.6, 0.7, 0, 30.4, 2.1), tone: WHITE, limb: 9, joint: [0, 30.4, 2.1] },
  ...[0, 1, 2].map((blade): Piece => ({ geometry: place(new THREE.BoxGeometry(0.72, 12.5, 0.14), Math.sin((blade * Math.PI * 2) / 3) * 6.4, 30.4 + Math.cos((blade * Math.PI * 2) / 3) * 6.4, 2.2, 0, 0, (-blade * Math.PI * 2) / 3), tone: WHITE, limb: 9, joint: [0, 30.4, 2.1] })),
])

export const cabin = () => {
  const roof = new THREE.CylinderGeometry(0.01, 3.1, 1.5, 4, 1)
  roof.rotateY(Math.PI / 4)
  roof.scale(1.28, 1, 0.98)
  roof.translate(0, 3.2, 0)
  return bind([
    { geometry: box(5.2, 2.6, 3.9, 0, 1.2, 0), slot: 'tint' },
    { geometry: roof, tone: [0.13, 0.155, 0.18] },
    { geometry: box(2.2, 1.7, 0.08, 0.7, 1.35, 1.97), slot: 'glass' },
    { geometry: box(0.95, 2, 0.08, -1.5, 1.05, 1.97), tone: WHITE },
    { geometry: box(5.6, 0.16, 1.6, 0, 0.05, 2.6), tone: OAK },
  ])
}

export const trough = () => bind([{ geometry: box(2.2, 0.5, 0.75, 0, 0.35, 0), tone: STEEL }, { geometry: box(2.0, 0.04, 0.58, 0, 0.6, 0), slot: 'glass' }])

export const gate = () => bind([
  ...[-1.75, 1.75].map((x): Piece => ({ geometry: box(0.17, 1.5, 0.17, x, 0.7, 0), slot: 'oak', shade: own })),
  ...[0.3, 0.55, 0.8, 1.08].map((y): Piece => ({ geometry: box(3.3, 0.1, 0.05, 0, y, 0), slot: 'oak', shade: (u, v, q) => [v + q * 0.7 + y * 2.3, u, q] })),
  ...[-1.55, 1.55].map((x): Piece => ({ geometry: box(0.09, 0.95, 0.06, x, 0.68, 0), slot: 'oak', shade: own })),
  { geometry: box(3.2, 0.09, 0.05, 0, 0.7, 0.01, 0, 0, 0.23), slot: 'oak', shade: (u, v, q) => [v - u * 0.23 + q * 0.7, u, q] },
])

export const signpost = () => bind([
  { geometry: rod(0.065, 2.75, 0, 1.37, 0), tone: WHITE },
  { geometry: egg(0.09, 0.09, 0.09, 0, 2.80, 0, 7), tone: BLACK },
  ...([[0, 2.55], [1.9, 2.33], [-1.5, 2.11]] as Array<[number, number]>).flatMap(([turn, y]): Piece[] => {
    const c = Math.cos(turn)
    const s = Math.sin(turn)
    return [
      { geometry: box(0.96, 0.17, 0.045, c * 0.54, y, -s * 0.54, 0, turn), tone: WHITE },
      ...[-1, 1].map((face): Piece => ({ geometry: box(0.62, 0.035, 0.006, c * 0.5 + s * face * 0.027, y + 0.025, -s * 0.5 + c * face * 0.027, 0, turn), tone: BLACK })),
      ...[-1, 1].map((face): Piece => ({ geometry: box(0.34, 0.024, 0.006, c * 0.4 + s * face * 0.027, y - 0.038, -s * 0.4 + c * face * 0.027, 0, turn), tone: BLACK })),
    ]
  }),
])

export const pallet = () => bind([{ geometry: box(1.3, 0.14, 1.1, 0, 0.07, 0), tone: OAK }, { geometry: box(1.16, 0.95, 0.98, 0, 0.62, 0), tone: [0.50, 0.17, 0.10] }])

const own = (u: number, v: number, w: number): Rgb => [u, v, w]

const boulder = (rx: number, ry: number, rz: number, x: number, y: number, z: number, turn: number): Piece => {
  const rough = new THREE.IcosahedronGeometry(1, 1)
  rough.deleteAttribute('normal')
  rough.deleteAttribute('uv')
  const g = mergeVertices(rough)
  const position = g.getAttribute('position')
  for (let index = 0; index < position.count; index += 1) {
    const px = position.getX(index)
    const py = position.getY(index)
    const pz = position.getZ(index)
    const s = 1 + 0.16 * Math.sin(px * 4.3 + pz * 2.9 + turn) * Math.sin(py * 3.7 - px * 2.1 + turn * 2) + 0.09 * Math.sin(pz * 6.1 + py * 4.9 + turn * 3)
    position.setXYZ(index, px * s, Math.min(py * s, 0.78 + px * 0.16 - pz * 0.1), pz * s)
  }
  g.scale(rx, ry, rz)
  g.computeVertexNormals()
  place(g, x, y, z, 0, turn, turn * 0.07)
  return { geometry: g, slot: 'rock', shade: (u, v, w) => [u, v, w] }
}

export const stone = () => bind([boulder(0.46, 0.50, 0.36, -0.04, 0.22, 0, 1), boulder(0.27, 0.24, 0.30, 0.34, 0.06, 0.14, 4)])

export const walling = () => {
  const roll = seeded('walling')
  const body = new THREE.CylinderGeometry(0.235, 0.33, 0.9, 4, 1, true, Math.PI / 4).rotateY(Math.PI / 2).toNonIndexed().translate(0, 0.12, 0)
  const along = body.getAttribute('position')
  for (let index = 0; index < along.count; index += 1) along.setZ(index, Math.sign(along.getZ(index)) * 1.12)
  body.computeVertexNormals()
  const pieces: Piece[] = [{ geometry: body, slot: 'wall', shade: own }]
  for (let at = -1.06; at < 1.02;) {
    const thick = 0.10 + roll() * 0.07
    pieces.push({ ...boulder(0.19 + roll() * 0.03, 0.12 + roll() * 0.035, thick * 0.62, (roll() - 0.5) * 0.03, 0.62, at + thick / 2, Math.floor(roll() * 9)), slot: 'wall', shade: own })
    at += thick
  }
  return bind(pieces)
}

export const rail = () => bind([
  { geometry: box(0.13, 1.25, 0.13, 0, 0.55, 0), slot: 'oak', shade: own },
  { geometry: box(0.05, 0.13, 2.12, 0, 0.95, 0.02, 0.012), slot: 'oak', shade: (u, v, q) => [v + u * 0.7, q, u] },
  { geometry: box(0.045, 0.12, 2.12, 0, 0.55, 0, -0.018), slot: 'oak', shade: (u, v, q) => [v + u * 0.7 + 1.3, q, u] },
])

export const beehive = () => bind([{ geometry: box(0.52, 0.72, 0.5, 0, 0.62, 0), tone: WHITE }, { geometry: box(0.62, 0.1, 0.6, 0, 1.02, 0), tone: STEEL }, { geometry: box(0.5, 0.28, 0.46, 0, 0.14, 0), tone: OAK }])

export const stack = () => bind([{ geometry: rod(1.25, 19, 0, 9, 0, 0, 0, 0, 0.8, 16), tone: [0.47, 0.19, 0.11] }, { geometry: rod(0.95, 0.9, 0, 18.4, 0, 0, 0, 0, 0.95, 16), tone: WHITE }])

const THING_VERTEX = `
uniform float uSwell;
uniform float uStill;
attribute vec3 aTone;
attribute float aSlot;
attribute float aLimb;
attribute vec3 aJoint;
attribute vec4 aSpot;
attribute vec4 aMove;
attribute vec3 aTint;
attribute vec3 aCloth;
varying vec3 vTone;
varying float vSlot;
varying float vSeed;
varying vec3 vTint;
varying vec3 vCloth;
varying float vHigh;
varying float vGrey;
varying vec3 vRest;
vec3 turnX(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); }
vec3 turnZ(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z); }
vec3 turnY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); }
void hinge(inout vec3 p, inout vec3 n, vec3 o, float a) { p = turnX(p - o, a) + o; n = turnX(n, a); }
vec2 pace(float cycle, float reach) {
  float u = fract(cycle);
  float w = u * 2.0 - 1.0;
  return u < 0.5 ? vec2(reach * (1.0 - 4.0 * u), 0.0) : vec2(-reach * cos(3.14159 * w), sin(3.14159 * w));
}
void main() {
  vec3 p = position;
  vec3 n = normal;
  vRest = position;
  float beat = aMove.y;
  float stride = aMove.z;
  float code = floor(aMove.w);
  float seed = fract(aMove.w);
  float outfit = floor(code / 16.0);
  float pose = code - outfit * 16.0;
  float wear = floor(aSlot / 16.0 + 0.01);
  float quiet = 1.0 - 0.75 * uStill;
  vGrey = 0.0;
  if (outfit > 0.5) {
    bool cycling = pose > 4.5 && pose < 5.5;
    bool sitting = pose > 6.5 && pose < 7.5;
    vec2 one = pace(beat / 6.28318, 0.36 * stride);
    vec2 two = pace(beat / 6.28318 + 0.5, 0.36 * stride);
    float held = fract(beat / 6.28318) < 0.5 ? one.x : two.x;
    bool idle = stride < 0.5 && !sitting && !cycling;
    float temper = fract(seed * 9.73);
    bool akimbo = idle && (pose < 0.5 || pose > 7.5 && pose < 8.5) && temper > 0.62;
    float weight = temper < 0.31 || akimbo ? -1.0 : 1.0;
    float lean = 0.04 * stride;
    if (pose > 0.5 && pose < 1.5) lean = 0.42 + sin(uTime * 1.3 + seed * 20.0) * 0.06 * quiet;
    if (cycling) lean = 0.52;
    if (pose > 8.5 && pose < 9.5) lean = 0.13;
    float breath = sin(uTime * 1.7 + seed * 19.0) * (1.0 - uStill);
    vGrey = fract(seed * 29.3) < 0.16 && mod(floor(outfit / 32.0), 2.0) < 0.5 ? 1.0 : 0.0;
    if (aLimb < 4.5 || aLimb > 5.5) {
      float chest = smoothstep(1.08, 1.26, position.y) * (1.0 - smoothstep(1.36, 1.46, position.y));
      p.z *= 1.0 + 0.022 * breath * chest * (1.0 - stride);
      if (aLimb < 0.5) p.y += 0.004 * breath * chest;
    }
    float side = 1.0;
    if ((aLimb > 0.5 && aLimb < 1.5) || (aLimb > 2.5 && aLimb < 3.5) || (aLimb > 12.5 && aLimb < 13.5) || (aLimb > 14.5 && aLimb < 15.5)) side = -1.0;
    bool leg = (aLimb > 0.5 && aLimb < 2.5) || (aLimb > 12.5 && aLimb < 14.5);
    bool arm = (aLimb > 2.5 && aLimb < 4.5) || aLimb > 14.5;
    if (leg) {
      vec2 gait = side < 0.0 ? one : two;
      float a = -asin(gait.x / 0.9);
      float k = gait.y * 1.15 * stride;
      if (idle) { a = -0.025; k = 0.05; }
      if (idle && side != weight) { a = -0.11; k = 0.22; }
      if (sitting) { a = -1.52; k = 1.5; }
      if (cycling) {
        float turn = beat * 1.6 + (side < 0.0 ? 0.0 : 3.14159);
        vec2 to = vec2(-0.57 + 0.16 * cos(turn), 0.18 + 0.16 * sin(turn));
        float far = clamp(length(to), 0.2, 0.855);
        float open = acos(clamp((0.16 + far * far - 0.2116) / (0.8 * far), -1.0, 1.0));
        a = -(atan(to.y, -to.x) + open);
        k = 3.14159 - acos(clamp((0.16 + 0.2116 - far * far) / 0.368, -1.0, 1.0));
      }
      if (aLimb > 12.5) {
        hinge(p, n, vec3(0.0, 0.085, 0.0), -(a + k) * (1.0 - 0.25 * gait.y));
        float u = fract(beat / 6.28318 + (side < 0.0 ? 0.0 : 0.5));
        if (u < 0.5 && !sitting && !cycling) {
          hinge(p, n, vec3(0.0, 0.0, -0.07), -0.30 * stride * (1.0 - smoothstep(0.0, 0.13, u)));
          hinge(p, n, vec3(0.0, 0.0, 0.15), 0.42 * stride * smoothstep(0.36, 0.5, u));
        }
      }
      hinge(p, n, vec3(0.0, 0.50, 0.0), k * aJoint.x);
      hinge(p, n, vec3(0.0, 0.90, 0.0), a);
      if (idle && side != weight) p.x += side * 0.035 * (1.0 - smoothstep(0.1, 0.9, position.y));
    } else {
      if (arm) {
        float swing = (side < 0.0 ? one.x : two.x) / 0.36;
        float a = 0.46 * swing + 0.02;
        float e = -0.22 - 0.30 * max(0.0, -swing);
        float raise = 0.0;
        float tuck = 0.0;
        float say = smoothstep(0.1, 0.8, sin(uTime * 0.9 + seed * 30.0)) * quiet;
        if (pose > 0.5 && pose < 1.5) { a = -0.85 + sin(uTime * 1.6 + seed * 20.0 + side) * 0.2 * quiet; e = -0.45; }
        else if (pose > 1.5 && pose < 2.5 && side > 0.0) { a = 0.0; e = 0.0; raise = 2.35; tuck = -0.25 - sin(uTime * 6.0) * 0.35 * quiet; }
        else if (cycling) { a = -1.22; e = -0.22; raise = 0.0; }
        else if (pose > 5.5 && pose < 6.5) { a = -0.42; e = -1.02; raise = 0.0; }
        else if (sitting) { a = -0.30 - (side < 0.0 ? 0.0 : 0.15); e = -0.95; raise = -0.06; }
        else if (pose > 8.5 && pose < 9.5) { a = -0.62; e = -0.95; }
        else if (akimbo && side > 0.0) { a = 0.16; e = -0.1; raise = 0.66; tuck = 1.45; }
        else if (pose > 7.5 && pose < 8.5 && (side > 0.0 || akimbo)) {
          float other = smoothstep(0.1, 0.8, sin(uTime * 1.7 + seed * 11.0)) * say;
          a = -0.16 - 0.30 * say; e = -0.5 - 0.95 * say - 0.2 * other; raise = 0.08 + 0.14 * other;
        }
        float fore = aJoint.x;
        hinge(p, n, vec3(0.0, 1.12, 0.0), e * fore);
        vec3 elbow = vec3(side * 0.219, 1.12, 0.0);
        p = turnZ(p - elbow, -side * tuck * fore) + elbow; n = turnZ(n, -side * tuck * fore);
        hinge(p, n, vec3(0.0, 1.40, 0.0), a);
        vec3 shoulder = vec3(side * 0.175, 1.40, 0.0);
        p = turnZ(p - shoulder, side * raise) + shoulder; n = turnZ(n, side * raise);
      } else if (aLimb > 4.5 && aLimb < 5.5) {
        if (mod(floor(outfit / 32.0), 2.0) > 0.5) p = (p - aJoint) * 1.2 + aJoint;
        float look = sin(uTime * 0.43 + seed * 40.0) * 0.42 * (1.0 - stride) * quiet;
        float nod = pose > 7.5 && pose < 8.5 ? sin(uTime * 2.2 + seed * 11.0) * 0.06 * quiet : 0.0;
        p = turnY(p - aJoint, look) + aJoint; n = turnY(n, look);
        hinge(p, n, aJoint, nod - lean * 0.55);
      }
      if (idle) p.y -= weight * p.x * 0.085 * smoothstep(0.82, 0.95, position.y) * (1.0 - smoothstep(1.02, 1.2, position.y));
      if (idle) p.y += weight * p.x * 0.045 * smoothstep(1.2, 1.38, position.y) * (1.0 - smoothstep(1.46, 1.52, position.y));
      float upper = arm ? 1.0 : smoothstep(0.94, 1.16, position.y);
      float twist = sin(beat) * 0.09 * stride * (upper * 1.7 - 0.7) * smoothstep(0.8, 1.0, position.y);
      p = turnY(p, twist); n = turnY(n, twist);
      hinge(p, n, vec3(0.0, 0.94, 0.0), lean * upper);
    }
    if (sitting) p.y -= 0.34;
    else if (cycling) { p.y += 0.07; p.z -= 0.20; }
    else {
      p.y += sqrt(max(0.0, 0.81 - held * held)) - 0.9;
      float high = smoothstep(0.05, 0.9, position.y);
      p.x += sin(beat) * 0.022 * stride * high * (1.0 - 0.6 * smoothstep(1.0, 1.5, position.y));
      if (idle) p.x += (weight * 0.034 * (1.0 - 0.55 * smoothstep(1.0, 1.55, position.y)) + sin(uTime * 0.55 + seed * 30.0) * 0.012 * quiet) * high;
    }
    float kind = wear - 8.0;
    if (kind > 5.5) {
      bool jacket = mod(floor(outfit), 2.0) > 0.5;
      bool dress = mod(floor(outfit / 2.0), 2.0) > 0.5;
      bool formal = mod(floor(outfit / 4.0), 2.0) > 0.5 || mod(floor(outfit / 8.0), 2.0) > 0.5;
      float upperKind = fract(seed * 7.77);
      bool bare = dress || !formal && fract(seed * 3.31) < 0.2;
      float feet = fract(seed * 11.13);
      float carry = fract(seed * 17.9);
      bool shown = false;
      if (kind < 6.5) shown = !bare;
      else if (kind < 7.5) shown = bare;
      else if (kind < 8.5) shown = jacket && upperKind < 0.5;
      else if (kind < 9.5) shown = jacket && upperKind >= 0.5;
      else if (kind < 10.5) shown = !jacket && !dress && !formal && upperKind > 0.72;
      else if (kind < 11.5) shown = !formal && !sitting && carry < 0.17;
      else if (kind < 12.5) shown = stride >= 0.0 && !sitting && !cycling && pose < 0.5 && carry > 0.17 && carry < 0.34;
      else if (kind < 13.5) shown = fract(seed * 23.3) < 0.16;
      else if (kind < 14.5) shown = feet < 0.13;
      else if (kind < 15.5) shown = feet >= 0.13 && feet < 0.68;
      else shown = feet >= 0.68;
      if (!shown) p = vec3(0.0);
    } else if (wear > 8.5) {
      float roll = fract(seed * 5.17);
      float chosen = mod(floor(outfit / 16.0), 2.0) > 0.5 ? 1.0 + floor(roll * 4.0) : (roll < 0.34 ? 5.0 : 0.0);
      bool covered = mod(floor(outfit / 8.0), 2.0) > 0.5 || mod(floor(outfit / 64.0), 2.0) > 0.5;
      if (abs(wear - 8.0 - chosen) > 0.5 || covered && chosen > 1.5 && chosen < 3.5 || covered && chosen > 4.5) p = vec3(0.0);
    } else if (wear > 0.5 && mod(floor(outfit / exp2(wear - 1.0)), 2.0) < 0.5) p = vec3(0.0);
  } else if (aLimb > 16.5 && aLimb < 23.5) {
    bool sitting = pose > 6.5 && pose < 7.5;
    vec2 one = pace(beat / 6.28318, 0.13 * stride);
    vec2 two = pace(beat / 6.28318 + 0.5, 0.13 * stride);
    bool paw = aLimb < 18.5;
    bool rear = paw && aJoint.z < 0.0;
    if (paw) {
      vec2 gait = aLimb < 17.5 ? one : two;
      float lower = 1.0 - smoothstep(0.10, 0.22, position.y);
      hinge(p, n, vec3(0.0, 0.17, aJoint.z + (rear ? -0.035 : 0.008)), gait.y * (rear ? -0.55 : 0.85) * lower * stride);
      hinge(p, n, aJoint, sitting ? (rear ? -1.08 : 0.0) : -asin(gait.x / 0.32));
      p.y += gait.y * 0.022 * stride;
    } else if (aLimb < 19.5) {
      p = turnY(p - aJoint, sin(uTime * 7.0 + seed * 20.0) * 0.55 * quiet) + aJoint;
    } else if (aLimb > 22.5) {
      float look = sin(uTime * 0.7 + seed * 40.0) * 0.45 * quiet * (1.0 - stride);
      p = turnY(p - aJoint, look) + aJoint; n = turnY(n, look);
      if (sitting) hinge(p, n, aJoint, 0.45);
    }
    if (sitting) {
      if (rear) p.y -= 0.17;
      else if (!paw) hinge(p, n, vec3(0.0, 0.36, 0.17), -0.55);
      if (rear) p.z += 0.05;
    } else {
      float reach = fract(beat / 6.28318) < 0.5 ? one.x : two.x;
      p.y += sqrt(max(0.0, 0.1024 - reach * reach)) - 0.32;
    }
  } else if (aLimb > 23.5) {
    if (aLimb < 24.5) hinge(p, n, aJoint, beat / max(aJoint.y, 0.05));
    else {
      float turn = beat * 1.6 + (aLimb < 26.5 ? 0.0 : 3.14159);
      p.y += 0.16 * cos(turn) * step(0.001, abs(beat));
      p.z += 0.16 * sin(turn) * step(0.001, abs(beat));
    }
  } else if (aLimb > 0.5) {
    float swing = sin(beat) * stride;
    float a = 0.0;
    vec3 q = p - aJoint;
    if (aLimb < 2.5) { a = aLimb < 1.5 ? -swing * 0.62 : swing * 0.62; q = turnX(q, a); n = turnX(n, a); }
    else if (aLimb < 5.5) {
      if (outfit > 127.5) q *= 1.12;
      float look = sin(uTime * 0.43 + seed * 40.0) * 0.4 * quiet;
      float graze = pose > 2.5 && pose < 3.5 ? 0.55 + 0.45 * smoothstep(-0.2, 0.4, sin(uTime * 0.21 + seed * 30.0)) : 0.0;
      q = turnX(turnY(q, look), graze); n = turnX(turnY(n, look), graze);
    } else if (aLimb < 6.5) {
      float d = -q.y;
      float w = (sin(uTime * 2.1 + position.x * 1.4 + seed * 9.0) * 0.10 + 0.16) * quiet;
      q.z += d * w + sin(uTime * 3.4 + q.x * 5.0 + d * 3.0) * 0.03 * d * quiet;
      n = normalize(n + vec3(cos(uTime * 3.4 + q.x * 5.0) * 0.18, 0.0, 0.0));
    } else if (aLimb < 7.5) {
      float belly = sin(clamp((position.y - 1.2) / 8.0, 0.0, 1.0) * 3.14159) * 0.55;
      q.x += belly * (0.8 + 0.2 * sin(uTime * 0.9 + seed * 6.0));
    } else if (aLimb > 9.5) {
      q.y += abs(q.x) * sin(uTime * 4.2 + seed * 20.0) * 0.34 * smoothstep(-0.3, 0.5, sin(uTime * 0.6 + seed * 9.0));
    } else if (aLimb > 8.5) {
      q = turnZ(q, uTime * 1.5 + seed * 6.0); n = turnZ(n, uTime * 1.5 + seed * 6.0);
    } else {
      float t = q.x / 4.6;
      q.y += sin(uTime * 3.1 - t * 7.5 + seed * 6.0) * 0.42 * t - t * t * 0.55;
      q.z += sin(uTime * 2.6 - t * 6.0 + seed * 4.0 + 1.3) * 0.55 * t;
      n = normalize(n + vec3(cos(uTime * 3.1 - t * 7.5 + seed * 6.0) * 0.5, 0.0, 0.0));
    }
    p = q + aJoint;
  }
  if (pose > 3.5 && pose < 4.5) {
    p = turnZ(p, sin(uTime * 0.7 + seed * 6.0) * 0.045);
    p.y += sin(uTime * 0.9 + seed * 6.0) * 0.12;
  }
  if (outfit > 127.5) p *= vec3(1.10, 0.97, 1.08);
  float grow = aMove.x * (1.0 + uRise * uSwell);
  vHigh = p.y;
  p *= grow;
  float yaw = aSpot.w;
  if (aLimb > 7.5 && aLimb < 8.5) yaw = atan(-uWind.y, uWind.x);
  p = turnY(p, yaw);
  n = turnY(n, yaw);
  vWorld = aSpot.xyz + p;
  vNormalW = n;
  vTone = aTone; vSlot = aSlot - wear * 16.0; vSeed = seed; vTint = aTint; vCloth = aCloth;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`

const THING_FRAGMENT = `
${RUBBLE}
float seat(vec2 q) {
  float head = 1.0 - smoothstep(0.09, 0.11, length(vec2(q.x, (q.y - 0.30) * 0.85)));
  return max(head, (1.0 - smoothstep(0.16, 0.18, abs(q.x))) * (1.0 - smoothstep(0.19, 0.21, q.y)));
}
varying vec3 vTone;
varying float vSlot;
varying float vSeed;
varying vec3 vTint;
varying vec3 vCloth;
varying float vHigh;
varying float vGrey;
varying vec3 vRest;
vec3 dent(vec3 n, float h) {
  vec3 px = dFdx(vWorld), py = dFdy(vWorld);
  vec3 a = cross(py, n), b = cross(n, px);
  float det = dot(px, a);
  return normalize(abs(det) * n - sign(det) * (dFdx(h) * a + dFdy(h) * b));
}
void main() {
  vec3 n = normalize(vNormalW) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 c = vTone;
  float through = 0.0;
  float soft = 0.2;
  vec3 glow = vec3(0.0);
  int slot = int(vSlot + 0.5);
  if (slot == 1) c = vTint;
  else if (slot == 2) { c = mix(vec3(0.74, 0.47, 0.34), vec3(0.24, 0.125, 0.075), smoothstep(0.1, 0.9, fract(vSeed * 7.3))) * vTone * 2.0; soft = 0.55; }
  else if (slot == 3) {
    c = mix(vec3(0.035, 0.022, 0.016), vec3(0.42, 0.24, 0.09), pow(fract(vSeed * 13.7), 2.0));
    if (vGrey > 0.5) c = mix(vec3(0.30, 0.29, 0.28), vec3(0.62, 0.61, 0.58), fract(vSeed * 3.7));
    if (vTone.y > 1.72) c *= 1.0 - 0.35 * (1.0 - smoothstep(0.02, 0.09, abs(vTone.x - 0.63)));
    if (vTone.y > 1.0) c *= 1.0 + 0.24 * sin(vTone.x * 41.0 + sin(vTone.y * 60.0) * 1.6) * sin(vTone.x * 17.0 + vTone.y * 23.0);
  }
  else if (slot == 4 || slot == 5) {
    vec3 dye = slot == 4 ? vTint : vCloth;
    float grey = dot(dye, vec3(0.30, 0.55, 0.15));
    float loud = step(2.6 * dye.g, dye.r) + step(2.6 * dye.r, dye.b);
    c = mix(vec3(grey), dye, loud > 0.5 ? 0.62 : 0.88) * vTone * 2.0;
    float close = 1.0 - smoothstep(9.0, 22.0, length(cameraPosition - vWorld));
    if (close > 0.0) {
      vec2 at = vec2(vRest.x * 0.9 + vRest.z * 0.6, vRest.y);
      float slack = 0.55 + 0.45 * smoothstep(0.10, 0.0, min(min(abs(vRest.y - 1.12), abs(vRest.y - 0.50)), min(abs(vRest.y - 0.90), abs(vRest.y - 0.14))));
      float pull = texture2D(uNoise, vec2(at.x * 0.42 + at.y * 0.20, at.y * 0.52 - at.x * 0.34) + vSeed * 3.1).r;
      float crease = texture2D(uNoise, vec2(at.x * 0.55 - at.y * 0.35, at.y * 1.05 + at.x * 0.2) + vSeed * 5.7).g;
      n = mix(n, dent(n, (pull * 0.055 + crease * 0.016) * slack), close);
      float knit = texture2D(uNoise, at * vec2(19.0, 26.0)).b;
      c *= 1.0 + ((pull - 0.5) * 0.30 + (knit - 0.5) * 0.14) * close;
    }
  }
  else if (slot == 6) {
    vec3 v = normalize(vWorld - cameraPosition);
    vec3 r = reflect(v, n);
    c = vec3(0.045, 0.065, 0.080);
    glow = mix(uFogCol, uSkyCol, smoothstep(0.0, 0.5, abs(r.y))) * (0.16 + 0.8 * pow(1.0 - max(dot(-v, n), 0.0), 4.0));
  } else if (slot == 7) { c = vTone.x < 0.0 ? vTint : vTone; through = 0.8; }
  else if (slot == 8) glow = vTone * 0.5;
  else if (slot == 9) {
    vec3 v = normalize(vWorld - cameraPosition);
    vec3 r = reflect(v, n);
    float dust = (1.0 - smoothstep(0.34, 0.78, vHigh)) * 0.42;
    c = mix(vTone.x < 0.0 ? vTint : vTone, vec3(0.20, 0.17, 0.12), dust);
    glow = mix(uFogCol, uSkyCol, smoothstep(-0.1, 0.5, r.y)) * (0.035 + 0.55 * pow(1.0 - max(dot(-v, n), 0.0), 4.0)) * (1.0 - dust);
  } else if (slot == 10) {
    vec3 v = normalize(vWorld - cameraPosition);
    vec3 r = reflect(v, n);
    float mode = vTone.z;
    vec2 at = vTone.xy;
    float inside = mode > 1.5 && mode < 3.5 ? max(seat(at - vec2(0.36, 0.0)), seat(at + vec2(0.36, 0.0))) : max(seat(at), mode < 1.5 ? seat(at + vec2(0.85, 0.0)) : 0.0);
    if (mode > 1.5 && mode < 2.5) inside = max(inside, 1.0 - smoothstep(0.016, 0.03, abs(length((at - vec2(-0.36, 0.03)) * vec2(1.0, 1.5)) - 0.17)));
    c = mix(vec3(0.090, 0.110, 0.125), vec3(0.016, 0.018, 0.020), inside);
    glow = mix(uFogCol, uSkyCol, smoothstep(0.0, 0.5, abs(r.y))) * (0.07 + 0.75 * pow(1.0 - max(dot(-v, n), 0.0), 4.0));
  } else if (slot == 11) {
    vec2 roam = vec2(fract(vSeed * 17.0), fract(vSeed * 29.0));
    vec3 weigh = abs(n) / (abs(n.x) + abs(n.y) + abs(n.z));
    vec3 wide = texture2D(uNoise, vTone.zy * 0.42 + roam).rgb * weigh.x + texture2D(uNoise, vTone.xz * 0.42 + roam).rgb * weigh.y + texture2D(uNoise, vTone.xy * 0.42 + roam).rgb * weigh.z;
    vec3 grit = texture2D(uNoise, vTone.zy * 2.3 + roam).rgb * weigh.x + texture2D(uNoise, vTone.xz * 2.3 + roam).rgb * weigh.y + texture2D(uNoise, vTone.xy * 2.3 + roam).rgb * weigh.z;
    c = mix(vec3(0.300, 0.295, 0.265), vec3(0.500, 0.485, 0.430), smoothstep(0.30, 0.68, wide.r * 0.6 + grit.g * 0.4));
    c *= 0.70 + 0.60 * grit.r;
    c = mix(c, vec3(0.500, 0.505, 0.430), smoothstep(0.54, 0.66, wide.b * 0.65 + grit.b * 0.35) * 0.55);
    c = mix(c, vec3(0.370, 0.290, 0.100), smoothstep(0.60, 0.70, wide.g * 0.6 + grit.r * 0.4) * 0.45 * smoothstep(0.15, 0.4, vTone.y));
    c = mix(c, vec3(0.150, 0.190, 0.070), smoothstep(0.34, 0.02, vTone.y + (wide.r - 0.5) * 0.35) * 0.75);
    n = normalize(n + (grit - 0.5) * 0.7 + (wide - 0.5) * 0.4);
    soft = 0.1;
  } else if (slot == 12) {
    vec3 facet = abs(cross(dFdx(vTone), dFdy(vTone)));
    vec2 at = vec2(facet.x > facet.z ? vTone.z : vTone.x, vTone.y + (n.y > 0.7 ? vTone.x : 0.0)) + vec2(floor(vSeed * 9.0) * 1.37, 0.0);
    c = rubble(at, n);
    float moss = texture2D(uNoise, at * 0.31 + vSeed).b;
    c *= mix(vec3(1.0), vec3(0.74, 0.86, 0.48), smoothstep(0.52, 0.68, moss) * 0.42);
    c *= mix(vec3(0.66, 0.74, 0.56), vec3(1.0), smoothstep(0.0, 0.26, vTone.y));
    soft = 0.1;
  } else if (slot == 15) {
    float breed = floor(fract(vSeed * 5.31) * 5.0);
    vec3 at = vRest;
    vec3 blot = texture2D(uNoise, vec2(at.z * 0.62 + at.x * 0.35, at.y * 0.7) + vSeed).rgb;
    float socks = smoothstep(0.15, 0.11, at.y + (blot.g - 0.5) * 0.08);
    float bib = smoothstep(0.20, 0.25, at.z + (blot.r - 0.5) * 0.08) * smoothstep(0.53, 0.49, at.y);
    float muzzle = smoothstep(0.37, 0.40, at.z);
    float pale = max(socks, max(bib, muzzle));
    vec3 white = vec3(0.78, 0.75, 0.68);
    if (breed < 0.5) c = mix(white, vec3(0.36, 0.17, 0.07), vTone.x);
    else if (breed < 1.5) c = mix(vec3(0.030, 0.027, 0.026), white, pale);
    else if (breed < 2.5) c = mix(vec3(0.52, 0.355, 0.185), vec3(0.66, 0.52, 0.33), max(pale, 0.6 * smoothstep(0.32, 0.26, at.y)));
    else if (breed < 3.5) c = vec3(0.150, 0.072, 0.036) * (1.0 + 0.3 * pale);
    else c = mix(vec3(0.34, 0.33, 0.32), white, max(pale, step(0.60, blot.b)) * 0.8);
    float close = 1.0 - smoothstep(9.0, 22.0, length(cameraPosition - vWorld));
    float hair = texture2D(uNoise, vec2(at.z * 5.0 + at.y * 3.0, at.y * 17.0 + at.x * 15.0 - at.z * 4.0)).g;
    float tuft = texture2D(uNoise, vec2(at.z * 1.1 - at.x, at.y * 2.4)).r;
    n = mix(n, dent(n, hair * 0.0009 + tuft * 0.004), close);
    c *= 1.0 + ((hair - 0.5) * 0.34 + (tuft - 0.5) * 0.22) * close;
    c *= mix(0.72, 1.0, smoothstep(0.24, 0.40, at.y + step(at.y, 0.24)));
    soft = 0.35;
    through = 0.12;
  } else if (slot == 13 || slot == 14) {
    float across = vTone.x + vTone.z * 0.8;
    vec3 grain = texture2D(uNoise, vec2(across * 2.6, vTone.y * 0.10) + fract(vSeed * 5.0)).rgb;
    vec3 fibre = texture2D(uNoise, vec2(across * 9.0, vTone.y * 0.22)).rgb;
    float board = slot == 13 ? fract(sin(floor(across * 5.9) * 43.1) * 291.7) : 0.5;
    vec3 fresh = slot == 13 ? vec3(0.460, 0.330, 0.205) : vec3(0.225, 0.165, 0.115);
    vec3 grey = slot == 13 ? vec3(0.395, 0.360, 0.310) : vec3(0.330, 0.285, 0.235);
    c = mix(fresh, grey, smoothstep(0.30, 0.70, grain.r * 0.6 + board * 0.4));
    c *= 0.62 + 0.76 * fibre.g;
    c *= 1.0 - 0.55 * smoothstep(0.64, 0.74, fibre.b);
    n = normalize(n + vec3(-n.z, 0.0, n.x) * (fibre.g - 0.5) * 0.5);
    soft = 0.15;
  }
  vec3 lit = light(c, n, 0.75 + 0.25 * smoothstep(0.0, 0.5, vHigh), soft, through);
  gl_FragColor = finish(lit + glow * (1.0 - uClay));
}`

export type Stand = { x: number; y: number; z: number; yaw: number; size?: number; tint?: Rgb; cloth?: Rgb; pose?: number; seed?: number; beat?: number; stride?: number; wear?: number }

export type Things = ReturnType<typeof createThings>

export const createThings = (air: Air) => {
  const group = new THREE.Group()
  const still = { value: 0 }
  const sets: Array<{ geometry: THREE.InstancedBufferGeometry; source?: THREE.BufferGeometry; surface: THREE.Material; depth: THREE.Material }> = []
  const stage = (swell: number, shadow: boolean, source?: THREE.BufferGeometry) => {
    const { surface, depth } = paint({ air, vertex: THING_VERTEX, fragment: THING_FRAGMENT, side: THREE.DoubleSide, uniforms: { uSwell: { value: swell }, uStill: still, ...stoneScan() } })
    const geometry = new THREE.InstancedBufferGeometry()
    geometry.instanceCount = 0
    const mesh = new THREE.Mesh(geometry, surface)
    mesh.customDepthMaterial = depth
    mesh.castShadow = shadow
    mesh.frustumCulled = false
    mesh.visible = false
    group.add(mesh)
    sets.push({ geometry, source, surface, depth })
    return { geometry, mesh }
  }
  const instanced = (geometry: THREE.InstancedBufferGeometry, capacity: number) => {
    const attribute = (name: string, size: number) => {
      const made = new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size).setUsage(THREE.DynamicDrawUsage)
      geometry.setAttribute(name, made)
      return made
    }
    return { spot: attribute('aSpot', 4), move: attribute('aMove', 4), tint: attribute('aTint', 3), cloth: attribute('aCloth', 3) }
  }
  const crowd = (source: THREE.BufferGeometry, capacity: number, swell = 0, shadow = true) => {
    const { geometry, mesh } = stage(swell, shadow, source)
    for (const name of Object.keys(source.attributes)) geometry.setAttribute(name, source.attributes[name])
    const { spot, move, tint, cloth } = instanced(geometry, capacity)
    const put = (index: number, x: number, y: number, z: number, yaw: number, size: number, beat: number, stride: number, pose: number, wear: number, seed: number, top: Rgb = WHITE, bottom: Rgb = CREAM) => {
      if (index >= capacity) return
      spot.setXYZW(index, x, y, z, yaw)
      move.setXYZW(index, size, beat, stride, wear * 16 + pose + Math.min(0.99, seed))
      tint.setXYZ(index, top[0], top[1], top[2])
      cloth.setXYZ(index, bottom[0], bottom[1], bottom[2])
    }
    const show = (count: number) => {
      geometry.instanceCount = Math.min(capacity, count)
      mesh.visible = count > 0
      spot.needsUpdate = move.needsUpdate = tint.needsUpdate = cloth.needsUpdate = true
    }
    const fill = (stands: Stand[]) => {
      for (let index = 0; index < Math.min(capacity, stands.length); index += 1) {
        const stand = stands[index]
        put(index, stand.x, stand.y, stand.z, stand.yaw, stand.size ?? 1, stand.beat ?? 0, stand.stride ?? 0, stand.pose ?? 0, stand.wear ?? 0, stand.seed ?? 0.5, stand.tint, stand.cloth)
      }
      show(stands.length)
    }
    return { fill, put, show, mesh }
  }
  const heap = () => {
    const { geometry, mesh } = stage(0, true)
    const one = instanced(geometry, 1)
    one.spot.setXYZW(0, 0, 0, 0, 0)
    one.move.setXYZW(0, 1, 0, 0, 0)
    let room = 0
    const names = [['position', 3], ['normal', 3], ['aTone', 3], ['aSlot', 1]] as const
    const reserve = (vertices: number) => {
      if (vertices <= room) return
      room = Math.ceil(vertices * 1.2)
      geometry.dispose()
      for (const [name, size] of names) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(room * size), size).setUsage(THREE.DynamicDrawUsage))
    }
    const pour = (chunks: Chunk[], count: number) => {
      let at = 0
      for (let index = 0; index < count; index += 1) {
        const chunk = chunks[index]
        for (const [name, size] of names) (geometry.getAttribute(name).array as Float32Array).set(chunk[name], at * size)
        at += chunk.aSlot.length
      }
      if (room) for (const [name] of names) geometry.getAttribute(name).needsUpdate = true
      geometry.setDrawRange(0, at)
      geometry.instanceCount = at ? 1 : 0
      mesh.visible = at > 0
    }
    return { reserve, pour, mesh }
  }
  return { group, crowd, heap, calm: (value: boolean) => { still.value = value ? 1 : 0 }, dispose: () => { for (const set of sets) { set.geometry.dispose(); set.source?.dispose(); set.surface.dispose(); set.depth.dispose() } } }
}

export type Chunk = { position: Float32Array; normal: Float32Array; aTone: Float32Array; aSlot: Float32Array }
