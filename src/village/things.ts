import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { paint, type Air } from './light'

type Rgb = [number, number, number]

export const SLOT = { fixed: 0, tint: 1, skin: 2, hair: 3, top: 4, bottom: 5, glass: 6, cloth: 7, lamp: 8 } as const
type Slot = keyof typeof SLOT

export type Piece = { geometry: THREE.BufferGeometry; slot?: Slot; tone?: Rgb; limb?: number; joint?: Rgb }

const place = (geometry: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z))
  return geometry
}
const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => place(new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz)
const rod = (r: number, h: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, r2 = r, sides = 8) => place(new THREE.CylinderGeometry(r2, r, h, sides), x, y, z, rx, ry, rz)
const ball = (rx: number, ry: number, rz: number, x = 0, y = 0, z = 0, detail = 12) => { const g = new THREE.SphereGeometry(1, detail, Math.max(6, detail * 0.66)); g.scale(rx, ry, rz); return place(g, x, y, z) }
const pill = (r: number, h: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => place(new THREE.CapsuleGeometry(r, h, 3, 9), x, y, z, rx, ry, rz)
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
const torus = (r: number, t: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => place(new THREE.TorusGeometry(r, t, 6, 20), x, y, z, rx, ry, rz)

export const bind = (pieces: Piece[]) => {
  const parts = pieces.map(({ geometry, slot = 'fixed', tone = [0.5, 0.5, 0.5], limb = 0, joint = [0, 0, 0] }) => {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry
    const count = flat.getAttribute('position').count
    const clean = new THREE.BufferGeometry()
    clean.setAttribute('position', flat.getAttribute('position'))
    clean.setAttribute('normal', flat.getAttribute('normal'))
    clean.setAttribute('aTone', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => tone).flat(), 3))
    clean.setAttribute('aSlot', new THREE.Float32BufferAttribute(new Float32Array(count).fill(SLOT[slot]), 1))
    clean.setAttribute('aLimb', new THREE.Float32BufferAttribute(new Float32Array(count).fill(limb), 1))
    clean.setAttribute('aJoint', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => joint).flat(), 3))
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

export const person = () => bind([
  { geometry: ball(0.125, 0.15, 0.135, 0, 1.56, 0.01, 14), slot: 'skin', limb: 5, joint: [0, 1.42, 0] },
  { geometry: ball(0.142, 0.13, 0.15, 0, 1.625, -0.028, 14), slot: 'hair', limb: 5, joint: [0, 1.42, 0] },
  { geometry: ball(0.026, 0.03, 0.03, 0, 1.54, 0.145, 6), slot: 'skin', limb: 5, joint: [0, 1.42, 0] },
  { geometry: rod(0.048, 0.12, 0, 1.41, 0), slot: 'skin' },
  { geometry: place(new THREE.CylinderGeometry(0.165, 0.145, 0.5, 12), 0, 1.14, 0), slot: 'top' },
  { geometry: ball(0.185, 0.09, 0.115, 0, 1.36, 0), slot: 'top' },
  { geometry: ball(0.158, 0.12, 0.125, 0, 0.9, 0), slot: 'bottom' },
  { geometry: pill(0.074, 0.34, -0.085, 0.64, 0), slot: 'bottom', limb: 1, joint: [-0.085, 0.86, 0] },
  { geometry: pill(0.06, 0.34, -0.085, 0.27, 0), slot: 'bottom', limb: 1, joint: [-0.085, 0.86, 0] },
  { geometry: ball(0.06, 0.05, 0.125, -0.085, 0.045, 0.045, 8), tone: WHITE, limb: 1, joint: [-0.085, 0.86, 0] },
  { geometry: pill(0.074, 0.34, 0.085, 0.64, 0), slot: 'bottom', limb: 2, joint: [0.085, 0.86, 0] },
  { geometry: pill(0.06, 0.34, 0.085, 0.27, 0), slot: 'bottom', limb: 2, joint: [0.085, 0.86, 0] },
  { geometry: ball(0.06, 0.05, 0.125, 0.085, 0.045, 0.045, 8), tone: WHITE, limb: 2, joint: [0.085, 0.86, 0] },
  { geometry: pill(0.052, 0.2, -0.225, 1.22, 0, 0, 0, -0.12), slot: 'top', limb: 3, joint: [-0.2, 1.34, 0] },
  { geometry: pill(0.038, 0.24, -0.245, 0.96, 0.02, -0.12), slot: 'skin', limb: 3, joint: [-0.2, 1.34, 0] },
  { geometry: ball(0.045, 0.055, 0.045, -0.248, 0.79, 0.05, 7), slot: 'skin', limb: 3, joint: [-0.2, 1.34, 0] },
  { geometry: pill(0.052, 0.2, 0.225, 1.22, 0, 0, 0, 0.12), slot: 'top', limb: 4, joint: [0.2, 1.34, 0] },
  { geometry: pill(0.038, 0.24, 0.245, 0.96, 0.02, -0.12), slot: 'skin', limb: 4, joint: [0.2, 1.34, 0] },
  { geometry: ball(0.045, 0.055, 0.045, 0.248, 0.79, 0.05, 7), slot: 'skin', limb: 4, joint: [0.2, 1.34, 0] },
])

export const sheep = () => bind([
  { geometry: ball(0.34, 0.33, 0.52, 0, 0.68, 0, 12), tone: [0.78, 0.76, 0.70] },
  { geometry: ball(0.29, 0.28, 0.30, 0, 0.74, 0.34, 9), tone: [0.80, 0.78, 0.72] },
  { geometry: ball(0.28, 0.27, 0.28, 0, 0.72, -0.36, 9), tone: [0.80, 0.78, 0.72] },
  { geometry: ball(0.105, 0.13, 0.19, 0, 0.80, 0.68, 9), tone: [0.07, 0.065, 0.06], limb: 5, joint: [0, 0.8, 0.45] },
  { geometry: ball(0.13, 0.03, 0.05, 0, 0.88, 0.60, 6), tone: [0.07, 0.065, 0.06], limb: 5, joint: [0, 0.8, 0.45] },
  ...[[-0.17, 0.27, 1], [0.17, 0.27, 2], [-0.17, -0.3, 2], [0.17, -0.3, 1]].map(([x, z, limb]) => ({ geometry: rod(0.04, 0.42, x, 0.2, z), tone: [0.07, 0.065, 0.06] as Rgb, limb, joint: [x, 0.42, z] as Rgb })),
])

export const dog = () => bind([
  { geometry: pill(0.115, 0.34, 0, 0.40, 0, Math.PI / 2), tone: [0.80, 0.77, 0.70] },
  { geometry: ball(0.10, 0.10, 0.12, 0, 0.56, 0.32, 10), tone: [0.80, 0.77, 0.70], limb: 5, joint: [0, 0.5, 0.24] },
  { geometry: ball(0.055, 0.05, 0.09, 0, 0.53, 0.43, 8), tone: [0.62, 0.46, 0.30], limb: 5, joint: [0, 0.5, 0.24] },
  { geometry: ball(0.03, 0.08, 0.05, -0.09, 0.60, 0.28, 6), tone: [0.34, 0.20, 0.11], limb: 5, joint: [0, 0.5, 0.24] },
  { geometry: ball(0.03, 0.08, 0.05, 0.09, 0.60, 0.28, 6), tone: [0.34, 0.20, 0.11], limb: 5, joint: [0, 0.5, 0.24] },
  { geometry: pill(0.022, 0.22, 0, 0.56, -0.34, -0.6), tone: [0.80, 0.77, 0.70] },
  ...[[-0.07, 0.17, 1], [0.07, 0.17, 2], [-0.07, -0.17, 2], [0.07, -0.17, 1]].map(([x, z, limb]) => ({ geometry: rod(0.03, 0.32, x, 0.17, z), tone: [0.80, 0.77, 0.70] as Rgb, limb, joint: [x, 0.33, z] as Rgb })),
])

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

export const van = () => bind([
  { geometry: soft(1.86, 1.72, 3.1, 0.3, 0, 1.32, -0.62), slot: 'tint' },
  { geometry: soft(1.80, 1.02, 1.5, 0.28, 0, 0.93, 1.36), slot: 'tint' },
  { geometry: box(1.56, 0.62, 0.06, 0, 1.62, 1.16, -0.62), slot: 'glass' },
  { geometry: box(1.885, 0.5, 0.8, 0, 1.58, 0.42), slot: 'glass' },
  { geometry: box(1.3, 0.5, 0.05, 0, 1.6, -2.24), slot: 'glass' },
  { geometry: box(1.90, 0.2, 4.2, 0, 0.5, 0), tone: [0.18, 0.19, 0.20] },
  { geometry: ball(0.13, 0.13, 0.05, -0.62, 0.95, 2.14, 10), slot: 'lamp', tone: [1, 0.98, 0.9] },
  { geometry: ball(0.13, 0.13, 0.05, 0.62, 0.95, 2.14, 10), slot: 'lamp', tone: [1, 0.98, 0.9] },
  { geometry: box(0.14, 0.28, 0.05, -0.78, 1.0, -2.24), slot: 'lamp', tone: [0.8, 0.06, 0.04] },
  { geometry: box(0.14, 0.28, 0.05, 0.78, 1.0, -2.24), slot: 'lamp', tone: [0.8, 0.06, 0.04] },
  ...[-0.82, 0.82].flatMap((x) => [1.35, -1.35].flatMap((z): Piece[] => [
    { geometry: rod(0.36, 0.24, x, 0.36, z, 0, 0, Math.PI / 2, 0.36, 16), tone: TYRE },
    { geometry: rod(0.2, 0.27, x, 0.36, z, 0, 0, Math.PI / 2, 0.2, 12), tone: WHITE },
  ])),
])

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

export const bicycle = () => bind([
  { geometry: torus(0.33, 0.022, 0, 0.35, 0.52, 0, Math.PI / 2), tone: TYRE },
  { geometry: torus(0.33, 0.022, 0, 0.35, -0.52, 0, Math.PI / 2), tone: TYRE },
  { geometry: rod(0.018, 0.62, 0, 0.62, 0.12, 1.05), slot: 'tint' },
  { geometry: rod(0.018, 0.62, 0, 0.84, 0.08, 1.45), slot: 'tint' },
  { geometry: rod(0.018, 0.56, 0, 0.63, -0.2, -0.3), slot: 'tint' },
  { geometry: rod(0.018, 0.68, 0, 0.66, 0.45, -0.24), slot: 'tint' },
  { geometry: rod(0.018, 0.5, 0, 0.36, -0.28, Math.PI / 2), slot: 'tint' },
  { geometry: rod(0.016, 0.5, 0, 1.0, 0.36, 0, 0, Math.PI / 2), tone: STEEL },
  { geometry: ball(0.07, 0.035, 0.13, 0, 0.93, -0.28, 8), tone: [0.24, 0.12, 0.05] },
  { geometry: box(0.36, 0.24, 0.28, 0, 0.88, 0.66), tone: OAK },
])

export const bench = () => bind([
  { geometry: box(1.8, 0.07, 0.42, 0, 0.45, 0), tone: OAK },
  { geometry: box(1.8, 0.3, 0.05, 0, 0.78, -0.22, -0.18), tone: OAK },
  { geometry: box(0.08, 0.45, 0.4, -0.75, 0.22, 0), tone: STEEL },
  { geometry: box(0.08, 0.45, 0.4, 0.75, 0.22, 0), tone: STEEL },
])

export const terrace = () => bind([
  { geometry: rod(0.62, 0.05, 0, 0.74, 0, 0, 0, 0, 0.62, 20), tone: OAK },
  { geometry: rod(0.035, 0.72, 0, 0.36, 0), tone: STEEL },
  { geometry: rod(0.025, 2.4, 0, 1.4, 0), tone: WHITE },
  { geometry: place(new THREE.ConeGeometry(1.45, 0.5, 8), 0, 2.45, 0), slot: 'tint' },
  ...[0, 1, 2].flatMap((index): Piece[] => {
    const angle = index * 2.1 + 0.4
    const x = Math.cos(angle) * 1.02
    const z = Math.sin(angle) * 1.02
    return [
      { geometry: place(new THREE.BoxGeometry(0.42, 0.05, 0.42), x, 0.45, z, 0, -angle, 0), tone: WHITE },
      { geometry: place(new THREE.BoxGeometry(0.05, 0.42, 0.42), x + Math.cos(angle) * 0.2, 0.68, z + Math.sin(angle) * 0.2, 0, -angle, 0), tone: WHITE },
      { geometry: rod(0.02, 0.45, x, 0.22, z), tone: STEEL },
    ]
  }),
])

export const washing = () => bind([
  { geometry: rod(0.045, 2.1, -2.6, 1.05, 0), tone: WHITE },
  { geometry: rod(0.045, 2.1, 2.6, 1.05, 0), tone: WHITE },
  { geometry: rod(0.01, 5.2, 0, 1.98, 0, 0, 0, Math.PI / 2, 0.01, 4), tone: WHITE },
  ...[[-1.75, 0.9, 1.15], [-0.62, 0.95, 1.2], [0.42, 0.62, 0.72], [1.1, 0.5, 0.66], [1.85, 0.7, 0.95]].map(([x, w, h], index): Piece => ({
    geometry: place(new THREE.BoxGeometry(w, h, 0.02, 4, 5, 1), x, 1.97 - h / 2, 0), slot: index === 3 ? 'tint' : 'cloth', tone: WHITE, limb: 6, joint: [x, 1.97, 0],
  })),
])

export const stop = () => bind([
  { geometry: box(3.2, 0.1, 1.5, 0, 2.5, 0), tone: [0.14, 0.16, 0.18] },
  { geometry: box(3.0, 2.0, 0.05, 0, 1.3, -0.66), slot: 'glass' },
  { geometry: box(0.05, 2.0, 1.2, -1.5, 1.3, -0.1), slot: 'glass' },
  ...[-1.5, 1.5].flatMap((x) => [-0.66, 0.6].map((z): Piece => ({ geometry: box(0.08, 2.5, 0.08, x, 1.25, z), tone: [0.14, 0.16, 0.18] }))),
  { geometry: box(2.4, 0.07, 0.4, 0, 0.5, -0.4), tone: OAK },
])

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

export const stake = () => bind([
  { geometry: rod(0.15, 7.2, 0, 3.5, 0, 0, 0, 0, 0.11), tone: [0.66, 0.50, 0.30] },
  { geometry: ball(0.24, 0.24, 0.24, 0, 7.2, 0, 8), slot: 'tint' },
  { geometry: place(new THREE.BoxGeometry(4.2, 1.55, 0.03, 18, 2, 1), 2.15, 6.1, 0), slot: 'cloth', tone: [-1, 0, 0], limb: 8, joint: [0, 6.1, 0] },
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

export const pots = () => bind([
  { geometry: rod(0.22, 0.42, 0, 0.21, 0, 0, 0, 0, 0.28, 12), tone: [0.50, 0.21, 0.11] },
  { geometry: ball(0.36, 0.34, 0.36, 0, 0.66, 0, 9), slot: 'tint' },
  { geometry: rod(0.17, 0.32, 0.55, 0.16, 0.1, 0, 0, 0, 0.21, 12), tone: WHITE },
  { geometry: ball(0.26, 0.4, 0.26, 0.55, 0.62, 0.1, 9), tone: LEAF },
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
  ...[-1.75, 1.75].map((x): Piece => ({ geometry: box(0.17, 1.5, 0.17, x, 0.7, 0), tone: OAK })),
  ...[0.3, 0.55, 0.8, 1.08].map((y): Piece => ({ geometry: box(3.3, 0.1, 0.05, 0, y, 0), tone: [0.60, 0.44, 0.27] })),
  { geometry: box(0.09, 0.95, 0.06, -1.55, 0.68, 0), tone: OAK },
  { geometry: box(0.09, 0.95, 0.06, 1.55, 0.68, 0), tone: OAK },
  { geometry: box(3.2, 0.09, 0.05, 0, 0.7, 0.01, 0, 0, 0.23), tone: OAK },
])

export const signpost = () => bind([
  { geometry: rod(0.06, 2.8, 0, 1.4, 0), tone: WHITE },
  { geometry: box(1.2, 0.24, 0.05, 0.62, 2.55, 0), tone: WHITE },
  { geometry: box(1.05, 0.24, 0.05, -0.5, 2.26, 0.03, 0, 0.5), tone: WHITE },
])

export const pallet = () => bind([{ geometry: box(1.3, 0.14, 1.1, 0, 0.07, 0), tone: OAK }, { geometry: box(1.16, 0.95, 0.98, 0, 0.62, 0), tone: [0.50, 0.17, 0.10] }])

const lump = (rx: number, ry: number, rz: number, x: number, y: number, z: number, turn: number) => {
  const g = new THREE.IcosahedronGeometry(1, 1)
  const position = g.getAttribute('position')
  for (let index = 0; index < position.count; index += 1) {
    const s = 0.86 + 0.24 * Math.abs(Math.sin(position.getX(index) * 5.1 + position.getY(index) * 3.7 + position.getZ(index) * 4.3 + turn))
    position.setXYZ(index, position.getX(index) * s, position.getY(index) * s, position.getZ(index) * s)
  }
  g.scale(rx, ry, rz)
  g.computeVertexNormals()
  return place(g, x, y, z, 0, turn, 0)
}

export const stone = () => bind([{ geometry: lump(0.42, 0.52, 0.34, 0, 0.3, 0, 1), tone: [0.42, 0.42, 0.40] }])

export const walling = () => bind([
  { geometry: box(0.42, 0.62, 2.12, 0, 0.28, 0), tone: [0.52, 0.51, 0.47] },
  ...[-0.86, -0.43, 0, 0.43, 0.86].map((z, index): Piece => ({ geometry: lump(0.27, 0.17, 0.25, 0, 0.64, z, index * 1.9), tone: index % 2 ? [0.62, 0.61, 0.57] : [0.54, 0.53, 0.49] })),
  ...[-0.8, -0.2, 0.4, 0.95].flatMap((z, index): Piece[] => [-1, 1].map((side) => ({ geometry: lump(0.1, 0.16, 0.27, side * 0.21, 0.28 + (index % 2) * 0.16, z, index * 2.7 + side), tone: [0.60, 0.59, 0.55] }))),
])

export const rail = () => bind([
  { geometry: box(0.13, 1.25, 0.13, 0, 0.55, 0), tone: OAK },
  { geometry: box(0.05, 0.13, 2.12, 0, 0.95, 0), tone: [0.60, 0.44, 0.27] },
  { geometry: box(0.05, 0.13, 2.12, 0, 0.55, 0), tone: [0.60, 0.44, 0.27] },
])

export const beehive = () => bind([{ geometry: box(0.52, 0.72, 0.5, 0, 0.62, 0), tone: WHITE }, { geometry: box(0.62, 0.1, 0.6, 0, 1.02, 0), tone: STEEL }, { geometry: box(0.5, 0.28, 0.46, 0, 0.14, 0), tone: OAK }])

export const stack = () => bind([{ geometry: rod(1.25, 19, 0, 9, 0, 0, 0, 0, 0.8, 16), tone: [0.47, 0.19, 0.11] }, { geometry: rod(0.95, 0.9, 0, 18.4, 0, 0, 0, 0, 0.95, 16), tone: WHITE }])

const THING_VERTEX = `
uniform float uSwell;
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
vec3 turnX(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); }
vec3 turnZ(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z); }
vec3 turnY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); }
void main() {
  vec3 p = position;
  vec3 n = normal;
  float beat = aMove.y;
  float stride = aMove.z;
  float pose = floor(aMove.w);
  float seed = fract(aMove.w);
  float swing = sin(beat) * stride;
  if (aLimb > 0.5) {
    float a = 0.0;
    vec3 q = p - aJoint;
    if (aLimb < 1.5) a = -swing * 0.62;
    else if (aLimb < 2.5) a = swing * 0.62;
    else if (aLimb < 3.5) a = pose > 0.5 && pose < 1.5 ? -1.15 + sin(uTime * 1.6 + seed * 20.0) * 0.12 : swing * 0.5 - 0.06;
    else if (aLimb < 4.5) a = pose > 0.5 && pose < 1.5 ? -1.05 : pose > 1.5 && pose < 2.5 ? -2.5 + sin(uTime * 7.0) * 0.25 : -swing * 0.5 - 0.06;
    if (aLimb < 4.5) { q = turnX(q, a); n = turnX(n, a); }
    else if (aLimb < 5.5) {
      float look = sin(uTime * 0.43 + seed * 40.0) * 0.4 * (1.0 - stride);
      float graze = pose > 2.5 && pose < 3.5 ? 0.55 + 0.45 * smoothstep(-0.2, 0.4, sin(uTime * 0.21 + seed * 30.0)) : 0.0;
      q = turnX(turnY(q, look), graze); n = turnX(turnY(n, look), graze);
    } else if (aLimb < 6.5) {
      float d = -q.y;
      float w = sin(uTime * 2.1 + position.x * 1.4 + seed * 9.0) * 0.10 + 0.16;
      q.z += d * w + sin(uTime * 3.4 + q.x * 5.0 + d * 3.0) * 0.03 * d;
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
  p.y += abs(cos(beat)) * 0.035 * stride;
  if (pose > 3.5 && pose < 4.5) {
    p = turnZ(p, sin(uTime * 0.7 + seed * 6.0) * 0.045);
    p.y += sin(uTime * 0.9 + seed * 6.0) * 0.12;
  }
  float grow = aMove.x * (1.0 + uRise * uSwell);
  vHigh = p.y;
  p *= grow;
  float yaw = aSpot.w;
  if (aLimb > 7.5 && aLimb < 8.5) yaw = atan(-uWind.y, uWind.x);
  p = turnY(p, yaw);
  n = turnY(n, yaw);
  vWorld = aSpot.xyz + p;
  vNormalW = n;
  vTone = aTone; vSlot = aSlot; vSeed = seed; vTint = aTint; vCloth = aCloth;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`

const THING_FRAGMENT = `
varying vec3 vTone;
varying float vSlot;
varying float vSeed;
varying vec3 vTint;
varying vec3 vCloth;
varying float vHigh;
void main() {
  vec3 n = normalize(vNormalW) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 c = vTone;
  float through = 0.0;
  float soft = 0.2;
  vec3 glow = vec3(0.0);
  int slot = int(vSlot + 0.5);
  if (slot == 1) c = vTint;
  else if (slot == 2) c = mix(vec3(0.74, 0.47, 0.34), vec3(0.24, 0.125, 0.075), smoothstep(0.1, 0.9, fract(vSeed * 7.3)));
  else if (slot == 3) c = mix(vec3(0.035, 0.022, 0.016), vec3(0.42, 0.24, 0.09), pow(fract(vSeed * 13.7), 2.0));
  else if (slot == 4) c = vTint;
  else if (slot == 5) c = vCloth;
  else if (slot == 6) {
    vec3 v = normalize(vWorld - cameraPosition);
    vec3 r = reflect(v, n);
    c = vec3(0.045, 0.065, 0.080);
    glow = mix(uFogCol, uSkyCol, smoothstep(0.0, 0.5, abs(r.y))) * (0.16 + 0.8 * pow(1.0 - max(dot(-v, n), 0.0), 4.0));
  } else if (slot == 7) { c = vTone.x < 0.0 ? vTint : vTone; through = 0.8; }
  else if (slot == 8) glow = vTone * 0.5;
  vec3 lit = light(c, n, 0.75 + 0.25 * smoothstep(0.0, 0.5, vHigh), soft, through);
  gl_FragColor = finish(lit + glow * (1.0 - uClay));
}`

export type Stand = { x: number; y: number; z: number; yaw: number; size?: number; tint?: Rgb; cloth?: Rgb; pose?: number; seed?: number; beat?: number; stride?: number }

export type Things = ReturnType<typeof createThings>

export const createThings = (air: Air) => {
  const group = new THREE.Group()
  const sets: Array<{ geometry: THREE.InstancedBufferGeometry; source: THREE.BufferGeometry; surface: THREE.Material; depth: THREE.Material }> = []
  const crowd = (source: THREE.BufferGeometry, capacity: number, swell = 0, shadow = true) => {
    const { surface, depth } = paint({ air, vertex: THING_VERTEX, fragment: THING_FRAGMENT, side: THREE.DoubleSide, uniforms: { uSwell: { value: swell } } })
    const geometry = new THREE.InstancedBufferGeometry()
    for (const name of Object.keys(source.attributes)) geometry.setAttribute(name, source.attributes[name])
    const attribute = (size: number) => new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size).setUsage(THREE.DynamicDrawUsage)
    const spot = attribute(4)
    const move = attribute(4)
    const tint = attribute(3)
    const cloth = attribute(3)
    geometry.setAttribute('aSpot', spot)
    geometry.setAttribute('aMove', move)
    geometry.setAttribute('aTint', tint)
    geometry.setAttribute('aCloth', cloth)
    geometry.instanceCount = 0
    const mesh = new THREE.Mesh(geometry, surface)
    mesh.customDepthMaterial = depth
    mesh.castShadow = shadow
    mesh.frustumCulled = false
    mesh.visible = false
    group.add(mesh)
    sets.push({ geometry, source, surface, depth })
    const fill = (stands: Stand[]) => {
      const count = Math.min(capacity, stands.length)
      for (let index = 0; index < count; index += 1) {
        const stand = stands[index]
        spot.setXYZW(index, stand.x, stand.y, stand.z, stand.yaw)
        move.setXYZW(index, stand.size ?? 1, stand.beat ?? 0, stand.stride ?? 0, (stand.pose ?? 0) + Math.min(0.99, stand.seed ?? 0.5))
        tint.setXYZ(index, ...(stand.tint ?? WHITE))
        cloth.setXYZ(index, ...(stand.cloth ?? CREAM))
      }
      geometry.instanceCount = count
      mesh.visible = count > 0
      spot.needsUpdate = move.needsUpdate = tint.needsUpdate = cloth.needsUpdate = true
    }
    return { fill, mesh }
  }
  return { group, crowd, dispose: () => { for (const set of sets) { set.geometry.dispose(); set.source.dispose(); set.surface.dispose(); set.depth.dispose() } } }
}
