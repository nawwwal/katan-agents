import * as THREE from 'three'
import type { PlayerColor, Resource } from '../game/types'
import { RESOURCES } from '../game/types'
import { WASH } from './homes'
import { paint, POOLS, type Air } from './light'
import { seeded } from './noise'
import { createRig } from './rig'
import { bind, createThings, type Piece, type Stand } from './things'

const PX = 20
const TILT = (40 * Math.PI) / 180
const SIN = Math.sin(TILT)
const COS = Math.cos(TILT)

export type BedLayout = { phone: boolean; height: number; lip: number; deck: number; pile: number; piles: number[]; tools: number[]; tool: number; dice: number; die: number; bell: number; flags: { width: number; height: number; gap: number; left: number; top: number } }

export const bedLayout = (width: number, height: number): BedLayout => {
  const phone = width < 760
  if (phone) {
    const pile = Math.min(62, (width - 128) / 5)
    return {
      phone, lip: 76, deck: 62, height: 138, pile, piles: [0, 1, 2, 3, 4].map((index) => 8 + pile * (index + 0.5)), tools: [], tool: 0,
      dice: width - 88, die: 27, bell: width - 26, flags: { width: Math.min(96, (width - 26) / 4), height: 50, gap: 4, left: 8, top: 22 },
    }
  }
  const short = height < 700
  const scale = Math.min(1, width / 1430)
  const pile = 118 * scale
  const tool = 92 * scale
  const right = 270 * scale
  const spare = width - pile * 5 - tool * 5 - right
  const side = Math.max(16, spare * 0.24)
  const start = side + pile * 5 + Math.max(10, (spare - side * 2) / 2)
  return {
    phone, lip: 46, deck: short ? 60 : 74, height: (short ? 60 : 74) + 46, pile, piles: [0, 1, 2, 3, 4].map((index) => side + pile * (index + 0.5)),
    tool, tools: [0, 1, 2, 3, 4].map((index) => start + tool * (index + 0.5)),
    dice: width - side - right + 72 * scale, die: 50, bell: width - side - 52 * scale,
    flags: { width: 164 * scale, height: 68, gap: 26, left: Math.min(side, 40), top: 26 },
  }
}

const SOLO_VERTEX = `
attribute vec3 aTone;
attribute float aSlot;
varying vec3 vTone;
varying float vSlot;
void main() {
  vTone = aTone; vSlot = aSlot;
  vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
  vNormalW = mat3(modelMatrix) * normal;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`

const SOLO_FRAGMENT = `
uniform float uShine;
uniform vec3 uPaint;
varying vec3 vTone;
varying float vSlot;
void main() {
  vec3 n = normalize(vNormalW);
  vec3 v = normalize(cameraPosition - vWorld);
  vec3 c = vSlot > 0.5 && vSlot < 1.5 ? uPaint : vTone;
  vec3 lit = light(c, n, 1.0, 0.25, 0.0);
  vec3 h = normalize(v + uSun);
  lit += c * uShine * (pow(max(dot(n, h), 0.0), 24.0) * 2.4 + 0.5 * pow(1.0 - max(dot(n, v), 0.0), 3.0));
  gl_FragColor = vec4(develop(lit), 1.0);
}`

const DECK_VERTEX = `
varying vec3 vLocal;
void main() {
  vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
  vLocal = vWorld;
  vNormalW = normal;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`

const DECK_FRAGMENT = `
varying vec3 vLocal;
void main() {
  vec3 n = normalize(vNormalW);
  bool front = n.z > 0.5;
  float across = front ? vLocal.y * 0.85 + 4.45 : vLocal.z * 0.82;
  float plank = floor(across);
  float seam = abs(fract(across) - 0.5);
  float id = fract(sin(plank * 12.98) * 4375.5);
  float butt = abs(fract(vLocal.x * 0.055 + id * 3.0) - 0.5);
  float grain = texture2D(uNoise, vec2(vLocal.x * 0.012 + id, across * 0.34)).g;
  float fine = texture2D(uNoise, vec2(vLocal.x * 0.05 + id * 2.0, across * 1.7)).g;
  vec3 c = mix(vec3(0.330, 0.215, 0.120), vec3(0.560, 0.405, 0.255), grain * 0.72 + id * 0.28);
  c *= 0.90 + 0.18 * fine;
  c *= 1.0 - 0.55 * smoothstep(0.468, 0.492, seam);
  c *= 1.0 - 0.5 * smoothstep(0.4972, 0.4990, butt);
  if (front) c *= 0.80 + 0.03 * vLocal.y;
  gl_FragColor = vec4(develop(light(c, n, 1.0, 0.2, 0.0)), 1.0);
}`

const FLAG_VERTEX = `
uniform float uLift;
uniform float uSeat;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec3 p = position;
  float down = 1.0 - uv.y;
  float push = (0.24 + 0.32 * uLift) * down;
  float w = uTime * (1.7 + uLift * 0.8) + uSeat * 1.7;
  p.z += (sin(w + uv.x * 3.4 - down * 2.2) * 0.42 + sin(w * 1.7 + uv.x * 6.0) * 0.12) * push * 1.4;
  p.x += sin(w * 0.8 + down * 2.0) * push * 0.34;
  float slope = cos(w + uv.x * 3.4 - down * 2.2) * push * 0.9;
  vWorld = (modelMatrix * vec4(p, 1.0)).xyz;
  vNormalW = normalize(mat3(modelMatrix) * vec3(-slope, 0.18, 1.0));
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`

const FLAG_FRAGMENT = `
uniform sampler2D uCloth;
uniform float uLift;
varying vec2 vUv;
void main() {
  vec4 cloth = texture2D(uCloth, vUv);
  if (cloth.a < 0.5) discard;
  vec3 c = cloth.rgb * mix(0.86, 1.0, uLift);
  gl_FragColor = vec4(develop(light(c, normalize(vNormalW), 1.0, 0.6, 0.3)), 1.0);
}`

const placed = (geometry: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z))

const lumpy = (r: number, seed: number, squash = 1, detail = 1, rough = 0.2) => {
  const g = new THREE.IcosahedronGeometry(r, detail)
  const position = g.getAttribute('position')
  for (let index = 0; index < position.count; index += 1) {
    const k = 1 - rough / 2 + rough * Math.abs(Math.sin((position.getX(index) * 3.1 + position.getY(index) * 4.7 + position.getZ(index) * 2.3) / r + seed))
    position.setXYZ(index, position.getX(index) * k, position.getY(index) * k * squash, position.getZ(index) * k)
  }
  g.computeVertexNormals()
  return g
}

const chunk = (w: number, h: number, d: number, r: number) => {
  const g = new THREE.BoxGeometry(w, h, d, 4, 4, 4)
  const position = g.getAttribute('position')
  const normal = g.getAttribute('normal')
  const v = new THREE.Vector3()
  const inner = new THREE.Vector3()
  for (let index = 0; index < position.count; index += 1) {
    v.fromBufferAttribute(position, index)
    inner.set(Math.max(-w / 2 + r, Math.min(w / 2 - r, v.x)), Math.max(-h / 2 + r, Math.min(h / 2 - r, v.y)), Math.max(-d / 2 + r, Math.min(d / 2 - r, v.z)))
    v.sub(inner)
    const length = v.length()
    if (length < 1e-5) continue
    v.divideScalar(length)
    normal.setXYZ(index, v.x, v.y, v.z)
    position.setXYZ(index, inner.x + v.x * r, inner.y + v.y * r, inner.z + v.z * r)
  }
  return g
}

export const sheaf = () => {
  const random = seeded('sheaf')
  const pieces: Piece[] = []
  for (let stalk = 0; stalk < 46; stalk += 1) {
    const angle = stalk * 2.39996
    const far = Math.sqrt(stalk / 46)
    const lean = far * 0.34
    const x = Math.cos(angle) * far
    const z = Math.sin(angle) * far
    pieces.push({ geometry: placed(new THREE.CylinderGeometry(0.035, 0.045, 1.9, 4), x * 0.42, 0.95, z * 0.42, z * lean, 0, -x * lean), tone: [0.70 + random() * 0.1, 0.49 + random() * 0.08, 0.15] })
    pieces.push({ geometry: placed(new THREE.SphereGeometry(1, 5, 4).scale(0.085, 0.27, 0.085), x * 0.78, 1.98 - far * 0.16 + random() * 0.16, z * 0.78, z * lean * 1.5, 0, -x * lean * 1.5), tone: [0.86, 0.60 + random() * 0.06, 0.18] })
  }
  pieces.push({ geometry: placed(new THREE.TorusGeometry(0.40, 0.055, 6, 16), 0, 0.92, 0, Math.PI / 2), tone: [0.50, 0.24, 0.13] })
  return bind(pieces)
}
export const fleece = () => bind([
  ...[[0, 0.62, 0, 0.62], [0.52, 0.52, 0.05, 0.48], [-0.52, 0.52, -0.04, 0.48], [0.22, 0.86, 0.1, 0.42], [-0.26, 0.84, 0.02, 0.44], [0.1, 0.46, 0.42, 0.42], [-0.34, 0.42, 0.36, 0.38]].map(([x, y, z, r], index): Piece => ({ geometry: placed(lumpy(r, index * 1.7, 0.92, 2, 0.12), x, y, z), tone: [0.84, 0.81, 0.73] })),
])
export const log = () => bind([
  { geometry: placed(new THREE.CylinderGeometry(0.44, 0.46, 2.3, 14), 0, 0.46, 0, Math.PI / 2), tone: [0.235, 0.145, 0.085] },
  { geometry: placed(new THREE.CylinderGeometry(0.37, 0.37, 2.34, 14), 0, 0.46, 0, Math.PI / 2), tone: [0.74, 0.54, 0.33] },
  { geometry: placed(new THREE.CylinderGeometry(0.21, 0.21, 2.36, 12), 0, 0.46, 0, Math.PI / 2), tone: [0.60, 0.40, 0.22] },
])
export const brick = () => bind([{ geometry: placed(chunk(1.62, 0.62, 0.86, 0.07), 0, 0.31, 0), tone: [0.60, 0.175, 0.105] }, { geometry: placed(chunk(0.9, 0.02, 0.36, 0.01), 0, 0.622, 0), tone: [0.44, 0.115, 0.07] }])
export const rock = () => bind([{ geometry: placed(lumpy(0.66, 2.3, 0.86, 1, 0.34).toNonIndexed(), 0, 0.5, 0), tone: [0.30, 0.375, 0.47] }, { geometry: placed(lumpy(0.3, 5.1, 0.9, 1, 0.3), 0.42, 0.34, 0.34), tone: [0.48, 0.56, 0.66] }])

const PILES: Record<Resource, Array<[number, number, number, number]>> = {
  grain: [[-0.9, 0, -0.5, 0], [0.75, 0, -0.7, 1], [-0.05, 0, 0.35, 2], [1.45, 0, 0.35, 3], [-1.6, 0, 0.45, 4], [0.1, 0, -1.4, 5]],
  wool: [[-0.85, 0, -0.1, 0], [0.75, 0, -0.35, 2], [0, 0.9, -0.3, 4], [-0.1, 0, -1.4, 1], [1.5, 0, 0.6, 3], [-1.6, 0.0, -1.2, 5]],
  lumber: [[-1.0, 0, 0, 0], [0, 0, 0.08, 0.02], [1.0, 0, -0.05, -0.02], [-0.5, 0.82, 0, 0.01], [0.5, 0.82, 0.05, -0.02], [0, 1.64, 0, 0]],
  brick: [[-0.86, 0, 0, 0.03], [0.86, 0, 0.05, -0.04], [0, 0.62, 0, 0.02], [-0.86, 0, -1.0, 0], [0.86, 0, -1.0, 0.05], [0, 1.24, -0.1, -0.1]],
  ore: [[-0.8, 0, 0.1, 0], [0.7, 0, 0.0, 2.1], [0, 0.72, -0.15, 4], [-0.1, 0, -1.15, 1], [1.55, 0, -0.9, 3], [-1.6, 0, -0.8, 5]],
}
const ORDER: Resource[] = ['grain', 'wool', 'lumber', 'brick', 'ore']

const pip = (x: number, y: number, z: number, axis: 'x' | 'y' | 'z'): Piece => ({ geometry: placed(new THREE.CylinderGeometry(0.115, 0.115, 0.03, 14), x, y, z, axis === 'z' ? Math.PI / 2 : 0, 0, axis === 'x' ? Math.PI / 2 : 0), tone: [0.05, 0.10, 0.12] })
const spots: Record<number, Array<[number, number]>> = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]] }
const die = () => {
  const k = 0.27
  const e = 0.503
  const faces: Array<[number, (a: number, b: number) => [number, number, number], 'x' | 'y' | 'z']> = [
    [1, (a, b) => [a, e, b], 'y'], [6, (a, b) => [a, -e, b], 'y'], [3, (a, b) => [e, a, b], 'x'], [4, (a, b) => [-e, a, b], 'x'], [2, (a, b) => [a, b, e], 'z'], [5, (a, b) => [a, b, -e], 'z'],
  ]
  return bind([{ geometry: chunk(1, 1, 1, 0.14), tone: [0.88, 0.87, 0.82] }, ...faces.flatMap(([value, at, axis]) => spots[value].map(([a, b]) => pip(...at(a * k, b * k), axis)))])
}
const UP: Record<number, THREE.Vector3> = { 1: new THREE.Vector3(0, 1, 0), 6: new THREE.Vector3(0, -1, 0), 3: new THREE.Vector3(1, 0, 0), 4: new THREE.Vector3(-1, 0, 0), 2: new THREE.Vector3(0, 0, 1), 5: new THREE.Vector3(0, 0, -1) }
const showing = (value: number, yaw: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw).multiply(new THREE.Quaternion().setFromUnitVectors(UP[value], new THREE.Vector3(0, 1, 0)))

const bellShape = () => bind([
  { geometry: new THREE.LatheGeometry([[0.0, 0], [0.16, -0.02], [0.30, -0.12], [0.38, -0.34], [0.43, -0.66], [0.55, -0.94], [0.72, -1.12], [0.76, -1.20], [0.70, -1.22], [0.6, -1.14]].map(([x, y]) => new THREE.Vector2(x, y)), 28), tone: [0.74, 0.47, 0.13] },
  { geometry: placed(new THREE.SphereGeometry(0.15, 12, 8), 0, -1.24, 0), tone: [0.34, 0.20, 0.07] },
  { geometry: placed(new THREE.TorusGeometry(0.13, 0.045, 8, 16), 0, 0.1, 0), tone: [0.62, 0.38, 0.11] },
])
const bellPost = () => bind([
  { geometry: placed(chunk(0.22, 3.1, 0.22, 0.05), 0.95, 1.5, 0), tone: [0.44, 0.29, 0.16] },
  { geometry: placed(chunk(1.35, 0.2, 0.2, 0.05), 0.42, 2.86, 0), tone: [0.44, 0.29, 0.16] },
  { geometry: placed(chunk(0.9, 0.14, 0.14, 0.03), 0.72, 2.46, 0, 0, 0, 0.8), tone: [0.44, 0.29, 0.16] },
])

const gable = (w: number, d: number, h: number, y: number) => {
  const shape = new THREE.Shape([new THREE.Vector2(-d / 2 - 0.12, 0), new THREE.Vector2(d / 2 + 0.12, 0), new THREE.Vector2(0, h)])
  const g = new THREE.ExtrudeGeometry(shape, { depth: w + 0.2, bevelEnabled: false })
  g.rotateY(Math.PI / 2)
  g.translate(-w / 2 - 0.1, y, 0)
  return g
}
const houseToy = () => bind([
  { geometry: placed(chunk(2.0, 1.1, 1.2, 0.04), 0, 0.55, 0), slot: 'tint' }, { geometry: gable(2.0, 1.2, 0.86, 1.06), tone: [0.52, 0.36, 0.18] },
  { geometry: placed(new THREE.BoxGeometry(0.34, 0.66, 0.05), 0, 0.33, 0.61), tone: [0.12, 0.20, 0.24] }, { geometry: placed(new THREE.BoxGeometry(0.36, 0.34, 0.05), -0.62, 0.62, 0.61), tone: [0.86, 0.88, 0.88] }, { geometry: placed(new THREE.BoxGeometry(0.36, 0.34, 0.05), 0.62, 0.62, 0.61), tone: [0.86, 0.88, 0.88] },
  { geometry: placed(new THREE.BoxGeometry(0.26, 0.6, 0.26), 0.6, 1.8, 0), slot: 'tint' },
])
const townToy = () => bind([
  { geometry: placed(chunk(0.72, 2.3, 0.72, 0.04), -0.78, 1.15, -0.1), tone: [0.88, 0.87, 0.83] }, { geometry: placed(new THREE.ConeGeometry(0.62, 0.9, 4), -0.78, 2.74, -0.1, 0, Math.PI / 4), tone: [0.14, 0.17, 0.20] },
  { geometry: placed(new THREE.BoxGeometry(0.3, 0.46, 0.05), -0.78, 1.82, 0.27), tone: [0.10, 0.13, 0.15] },
  { geometry: placed(chunk(1.5, 0.95, 1.1, 0.04), 0.38, 0.47, 0), slot: 'tint' }, { geometry: gable(1.5, 1.1, 0.78, 0.92).translate(0.38, 0, 0), tone: [0.15, 0.18, 0.21] },
  { geometry: placed(new THREE.BoxGeometry(0.62, 0.5, 0.05), 0.38, 0.45, 0.56), tone: [0.70, 0.78, 0.80] },
])
export const roadToy = () => bind([
  { geometry: placed(new THREE.CylinderGeometry(0.62, 0.62, 1.3, 20), 0, 0.62, 0.55, 0, 0, Math.PI / 2), tone: [0.50, 0.52, 0.53] },
  { geometry: placed(chunk(1.0, 0.7, 1.3, 0.12), 0, 1.0, -0.62), tone: [0.80, 0.52, 0.06] }, { geometry: placed(chunk(0.9, 0.12, 0.9, 0.04), 0, 2.1, -0.7), tone: [0.80, 0.52, 0.06] },
  { geometry: placed(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 6), 0.38, 1.65, -0.35), tone: [0.12, 0.13, 0.14] }, { geometry: placed(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 6), -0.38, 1.65, -0.35), tone: [0.12, 0.13, 0.14] },
  { geometry: placed(new THREE.CylinderGeometry(0.48, 0.48, 0.3, 16), 0.5, 0.48, -1.0, 0, 0, Math.PI / 2), tone: [0.05, 0.05, 0.055] }, { geometry: placed(new THREE.CylinderGeometry(0.48, 0.48, 0.3, 16), -0.5, 0.48, -1.0, 0, 0, Math.PI / 2), tone: [0.05, 0.05, 0.055] },
])
const parcelToy = () => bind([
  { geometry: placed(chunk(1.7, 0.9, 1.2, 0.07), 0, 0.45, 0, 0, 0.2), tone: [0.56, 0.39, 0.23] }, { geometry: placed(new THREE.BoxGeometry(1.73, 0.93, 0.07), 0, 0.45, 0, 0, 0.2), tone: [0.86, 0.84, 0.76] }, { geometry: placed(new THREE.BoxGeometry(0.07, 0.93, 1.23), 0, 0.45, 0, 0, 0.2), tone: [0.86, 0.84, 0.76] },
  { geometry: placed(chunk(1.1, 0.12, 0.76, 0.03), 0.1, 0.98, 0.05, 0, -0.2), tone: [0.88, 0.86, 0.80] }, { geometry: placed(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 12), 0.1, 1.06, 0.1), tone: [0.62, 0.10, 0.07] },
])
const slateToy = () => bind([
  { geometry: placed(chunk(2.0, 1.5, 0.12, 0.04), 0, 0.86, 0, -0.42), tone: [0.58, 0.42, 0.25] }, { geometry: placed(new THREE.BoxGeometry(1.74, 1.24, 0.05), 0, 0.87, 0.055, -0.42), tone: [0.065, 0.085, 0.09] },
  { geometry: placed(new THREE.BoxGeometry(0.72, 0.06, 0.02), -0.2, 1.06, 0.0, -0.42), tone: [0.84, 0.84, 0.8] }, { geometry: placed(new THREE.BoxGeometry(0.72, 0.06, 0.02), 0.2, 0.74, 0.14, -0.42), tone: [0.84, 0.84, 0.8] },
])

export type BedFlag = { id: string; name: string; color: PlayerColor; score: number; cards: number; secrets: number; note?: string; active: boolean }
export type BedNews = { counts: Record<Resource, number>; spend?: Partial<Record<Resource, number>>; color: PlayerColor; flags: BedFlag[]; tools: boolean[]; chosen?: number; ring: boolean; roll: boolean; faces?: [number, number]; reduced: boolean }

const DEEP: Record<PlayerColor, string> = { coral: '#c8402f', blue: '#2f63b4', amber: '#e0a02a', ivory: '#f3eee0' }
const WORDS: Record<PlayerColor, string> = { coral: '#fff7ee', blue: '#f4f9ff', amber: '#2f2410', ivory: '#27383d' }

export const createBed = (world: Air, shell: Element | null) => {
  const scene = new THREE.Scene()
  const air: Air = {
    ...world,
    uSun: { value: new THREE.Vector3(-0.46, 0.78, 0.42).normalize() },
    uFog: { value: new THREE.Vector4(0, 0, 0, 0) },
    uCloud: { value: 0 },
    uRise: { value: 0 },
    uClay: { value: 0 },
    uPool: { value: Array.from({ length: POOLS }, () => new THREE.Vector4(0, 0, 1, 0)) },
    uGloom: { value: new THREE.Vector4(0, 0, 1, 0) },
    uShadowMap: { value: null },
    uShadowMatrix: { value: new THREE.Matrix4() },
    uShadowTexel: { value: 1 / 1024 },
  }
  const camera = new THREE.OrthographicCamera(-36, 36, 22, -22, -200, 400)
  const sun = new THREE.DirectionalLight(0xffffff, 1)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  scene.add(sun, sun.target)

  const deckLook = paint({ air, vertex: DECK_VERTEX, fragment: DECK_FRAGMENT })
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), deckLook.surface)
  deck.customDepthMaterial = deckLook.depth
  deck.castShadow = true
  scene.add(deck)

  const things = createThings(air)
  scene.add(things.group)
  const goods: Record<Resource, ReturnType<typeof things.crowd>> = { grain: things.crowd(sheaf(), 8), wool: things.crowd(fleece(), 8), lumber: things.crowd(log(), 8), brick: things.crowd(brick(), 8), ore: things.crowd(rock(), 8) }
  const laidOut: Record<Resource, ReturnType<typeof things.crowd>> = { grain: things.crowd(sheaf(), 40), wool: things.crowd(fleece(), 40), lumber: things.crowd(log(), 40), brick: things.crowd(brick(), 40), ore: things.crowd(rock(), 40) }
  const rig = createRig(air, { sin: SIN, cos: COS }, PX)
  scene.add(rig.mesh)
  let clear = 0
  let rise = 0
  let floor = 0
  let travel = 0
  const shine = { value: 0 }
  const solo = (geometry: THREE.BufferGeometry, gloss = 0) => {
    const paintColour = { value: new THREE.Color(...WASH.coral) }
    const look = paint({ air, vertex: SOLO_VERTEX, fragment: SOLO_FRAGMENT, uniforms: { uShine: { value: gloss }, uPaint: paintColour }, side: THREE.DoubleSide })
    const mesh = new THREE.Mesh(geometry, look.surface)
    mesh.customDepthMaterial = look.depth
    mesh.castShadow = true
    scene.add(mesh)
    return { mesh, paintColour, look }
  }
  const dice = [solo(die(), 0.12), solo(die(), 0.12)]
  const bell = solo(bellShape(), 1)
  const post = solo(bellPost())
  const toys = [solo(roadToy()), solo(houseToy()), solo(townToy()), solo(parcelToy()), solo(slateToy())]

  const flagGroup = new THREE.Group()
  scene.add(flagGroup)
  const banners = [0, 1, 2, 3].map((seat) => {
    const canvas = document.createElement('canvas')
    canvas.width = 640
    canvas.height = 288
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 8
    const lift = { value: 0 }
    const look = paint({ air, vertex: FLAG_VERTEX, fragment: FLAG_FRAGMENT, uniforms: { uCloth: { value: texture }, uLift: lift, uSeat: { value: seat } }, side: THREE.DoubleSide })
    const geometry = new THREE.PlaneGeometry(1, 1, 16, 8)
    geometry.translate(0, -0.5, 0)
    const mesh = new THREE.Mesh(geometry, look.surface)
    mesh.visible = false
    flagGroup.add(mesh)
    return { canvas, texture, lift, look, mesh, geometry, wish: 0, drawn: '' }
  })
  const cordLook = new THREE.MeshBasicMaterial({ color: 0x9d8a66 })
  const cord = new THREE.Mesh(new THREE.BufferGeometry(), cordLook)
  cord.frustumCulled = false
  flagGroup.add(cord)

  let layout = bedLayout(1440, 900)
  let size = { width: 1440, height: 900 }
  let news: BedNews | undefined
  let sunk = 1
  let depth = 1
  let depthSpeed = 0
  const held: Record<Resource, Array<{ born: number; gone?: number }>> = { grain: [], wool: [], lumber: [], brick: [], ore: [] }
  let first = true
  let swing = 0
  let swingSpeed = 0
  let toss: { at: number; long: number; faces: [number, number]; spin: THREE.Vector3[] } | undefined
  let faces: [number, number] = [3, 5]
  let clock = 0
  const lifts = [0, 0, 0, 0, 0]
  const at = (px: number, back: number, up = 0) => new THREE.Vector3((px - size.width / 2) / PX, up, -back)

  const draw = (seat: number, flag: BedFlag) => {
    const banner = banners[seat]
    const key = JSON.stringify([flag, layout.phone])
    if (banner.drawn === key) return
    banner.drawn = key
    const { canvas } = banner
    const context = canvas.getContext('2d')!
    const { width, height } = canvas
    context.clearRect(0, 0, width, height)
    context.fillStyle = DEEP[flag.color]
    context.beginPath()
    context.moveTo(0, 0); context.lineTo(width, 0); context.lineTo(width, height); context.lineTo(width / 2, height - 34); context.lineTo(0, height)
    context.fill()
    context.fillStyle = 'rgba(255,255,255,0.10)'
    context.fillRect(0, 0, width, 14)
    context.fillStyle = WORDS[flag.color]
    context.textBaseline = 'alphabetic'
    const big = layout.phone ? 170 : 176
    context.font = `800 ${big}px Besley, Georgia, serif`
    context.textAlign = 'right'
    context.fillText(String(flag.score), width - 34, 190)
    context.textAlign = 'left'
    const name = layout.phone ? 74 : 66
    context.font = `700 ${name}px Besley, Georgia, serif`
    context.fillText(flag.name, 34, layout.phone ? 92 : 96, layout.phone ? 360 : 370)
    context.font = `600 ${layout.phone ? 58 : 44}px Besley, Georgia, serif`
    context.globalAlpha = 0.86
    context.fillText(layout.phone ? `${flag.cards}` : `${flag.cards} in hand${flag.secrets ? `, ${flag.secrets} ${flag.secrets === 1 ? 'card' : 'cards'}` : ''}`, 34, layout.phone ? 170 : 156, 380)
    if (flag.note && !layout.phone) context.fillText(flag.note, 34, 208, 380)
    context.globalAlpha = 1
    banner.texture.needsUpdate = true
  }

  const arrange = () => {
    const { width, height } = size
    camera.left = -width / 2 / PX
    camera.right = width / 2 / PX
    camera.top = height / PX
    camera.bottom = 0
    camera.updateProjectionMatrix()
    const flags = layout.flags
    flagGroup.rotation.set(-TILT, 0, 0)
    banners.forEach((banner, seat) => {
      banner.mesh.scale.set(flags.width / PX, flags.height / PX, 1)
      banner.mesh.userData.x = (flags.left + flags.width / 2 + seat * (flags.width + flags.gap) - width / 2) / PX
      banner.drawn = ''
    })
    if (news) news.flags.forEach((flag, seat) => draw(seat, flag))
    const count = news?.flags.length ?? 4
    const end = flags.left + count * (flags.width + flags.gap) + 14
    const points = Array.from({ length: 24 }, (_, index) => {
      const t = index / 23
      const x = -20 + (end + 20) * t
      return new THREE.Vector3((x - width / 2) / PX, (-Math.abs(Math.sin(t * Math.PI * count)) * 3) / PX, -0.1)
    })
    cord.geometry.dispose()
    cord.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 60, 0.055, 5)
  }

  const fit = (width: number, height: number) => {
    size = { width, height }
    layout = bedLayout(width, height)
    arrange()
  }

  const sync = (next: BedNews) => {
    const before = news
    news = next
    for (const resource of RESOURCES) {
      const list = held[resource]
      const living = list.filter((item) => item.gone === undefined)
      const want = Math.min(6, next.counts[resource])
      for (let extra = living.length; extra < want; extra += 1) list.push({ born: first ? -9 : clock + (extra - living.length) * 0.09 })
      for (let extra = living.length; extra > want; extra -= 1) living[extra - 1].gone = clock
    }
    next.flags.forEach((flag, seat) => { draw(seat, flag); banners[seat].mesh.visible = true; banners[seat].wish = flag.active ? 1 : 0 })
    for (let seat = next.flags.length; seat < 4; seat += 1) banners[seat].mesh.visible = false
    for (const toy of toys) toy.paintColour.value.setRGB(...WASH[next.color])
    if (next.faces && !toss) faces = next.faces
    if (before?.flags.length !== next.flags.length) arrange()
    first = false
  }

  const step = (dt: number) => {
    clock += dt
    const omega = 11
    const offset = depth - sunk
    const exp = Math.exp(-omega * dt)
    const temp = (depthSpeed + omega * offset) * dt
    depth = sunk + (offset + temp) * exp
    depthSpeed = (depthSpeed - omega * temp) * exp
    swingSpeed += (-swing * 90 - swingSpeed * 2.6) * dt
    swing += swingSpeed * dt
    if (!news) { for (const item of [...dice, bell, post, ...toys]) item.mesh.visible = false; return }
    for (const item of [...dice, bell, post, ...toys]) item.mesh.visible = clear < 0.98
    const calm = news.reduced
    const room = 1 - clear
    const unit = (layout.pile / PX / (layout.phone ? 3.75 : 3.5)) * Math.max(0.0001, room)
    const front = layout.phone ? 1.05 : 1.35
    ORDER.forEach((resource, slot) => {
      const spend = news!.spend?.[resource] ?? 0
      const list = held[resource]
      held[resource] = list.filter((item) => item.gone === undefined || clock - item.gone < 0.42)
      const living = held[resource].filter((item) => item.gone === undefined).length
      const stands: Stand[] = held[resource].map((item, index) => {
        const [x, y, z, yaw] = PILES[resource][Math.min(5, index)]
        const age = Math.max(0, clock - item.born)
        const fall = calm ? 0 : Math.max(0, 1 - age / 0.34)
        const bounce = calm || age > 0.62 || age < 0.34 ? 0 : Math.sin(((age - 0.34) / 0.28) * Math.PI) * 0.16
        const leaving = item.gone === undefined ? 0 : Math.min(1, (clock - item.gone) / 0.42)
        const picked = index >= living - spend && item.gone === undefined ? 0.5 + Math.sin(clock * 4 + index) * 0.05 : 0
        const spot = at(layout.piles[slot], front + 0.2)
        return { x: spot.x + x * unit, y: (y + fall * fall * 9 + bounce + picked + leaving * leaving * 8) * unit, z: spot.z + z * unit, yaw, size: unit * (age <= 0 ? 0.0001 : 1 - leaving * 0.6), seed: 0.5 }
      })
      goods[resource].fill(stands)
    })
    const side = (layout.die / PX) * Math.max(0.0001, room)
    dice.forEach(({ mesh }, index) => {
      const rest = at(layout.dice + (index ? 0.62 : -0.62) * layout.die * 1.12, front + (index ? 0.15 : 0.5), side / 2)
      const face = showing(faces[index], index ? -0.34 : 0.26)
      mesh.scale.setScalar(side)
      mesh.position.copy(rest)
      mesh.quaternion.copy(face)
      if (toss) {
        const t = Math.min(1, (clock - toss.at) / toss.long)
        const air1 = 0.62
        const h = t < air1 ? 4 * (t / air1) * (1 - t / air1) : t < 0.84 ? 4 * ((t - air1) / 0.22) * (1 - (t - air1) / 0.22) * 0.15 : t < 0.94 ? 4 * ((t - 0.84) / 0.10) * (1 - (t - 0.84) / 0.10) * 0.03 : 0
        const reach = 1 - Math.pow(1 - Math.min(1, t / 0.9), 2.2)
        mesh.position.y += h * (layout.phone ? 7 : 10)
        mesh.position.x += (1 - reach) * (index ? -1.4 : -3.2) * (t > 0 ? 1 : 0) + Math.sin(t * Math.PI) * (index ? 1.1 : -1.7)
        mesh.quaternion.copy(new THREE.Quaternion().setFromAxisAngle(toss.spin[index], (1 - Math.pow(Math.min(1, t / 0.92), 0.72)) * 17).multiply(face))
      } else if (news!.roll && !calm) mesh.position.y += Math.max(0, Math.sin(clock * 2.1 + index * 0.6)) * 0.1
    })
    if (toss && clock - toss.at >= toss.long) toss = undefined
    const bellSize = (layout.phone ? 0.95 : 2.1) * Math.max(0.0001, room)
    const foot = at(layout.bell, front + 0.4)
    post.mesh.scale.setScalar(bellSize)
    post.mesh.position.copy(foot)
    bell.mesh.scale.setScalar(bellSize)
    bell.mesh.position.set(foot.x - 0.05 * bellSize, 2.66 * bellSize, foot.z)
    bell.mesh.rotation.set(0, 0, swing + (news.ring && !calm ? Math.sin(clock * 1.6) * 0.03 : 0))
    toys.forEach((toy, slot) => {
      toy.mesh.visible = !layout.phone && clear < 0.98
      if (layout.phone) return
      const live = news!.tools[slot]
      const wish = news!.chosen === slot ? 1 : 0
      lifts[slot] += (wish - lifts[slot]) * (1 - Math.exp(-dt * 14))
      const spot = at(layout.tools[slot], front + 0.35, lifts[slot] * 0.7)
      toy.mesh.position.copy(spot)
      toy.mesh.rotation.y = slot === 0 ? 0.9 : slot === 4 ? 0.1 : 0.42
      toy.mesh.scale.setScalar((live ? 1.5 : 1.15) * Math.max(0.0001, room))
    })
    banners.forEach((banner) => {
      banner.lift.value += (banner.wish - banner.lift.value) * (1 - Math.exp(-dt * 6))
      const grow = 1 + banner.lift.value * 0.10
      banner.mesh.scale.set((layout.flags.width / PX) * (0.94 + banner.lift.value * 0.06), (layout.flags.height / PX) * grow, 1)
      banner.mesh.position.set(banner.mesh.userData.x ?? 0, 0, 0)
    })
  }

  let folded = 0
  const follow = (dt: number, shown: number, reduced: boolean) => {
    const { width, height } = size
    travel = (layout.height - (layout.phone ? 20 : 16)) * depth / PX
    rig.read(shell, { width, height, lip: layout.lip + rise, travel }, dt, reduced)
    const wanted = rig.floor()
    const ease = 1 - Math.exp(-dt * (reduced ? 40 : 13))
    rise += ((wanted ? Math.max(0, rig.ledge() - layout.lip) : 0) - rise) * ease
    clear += ((wanted ? 1 : 0) - clear) * ease
    if (clear < 0.002) clear = 0
    const rest = layout.height * shown
    floor += (Math.max(rest, wanted) - floor) * ease
    const spread = rig.goods()
    for (const resource of RESOURCES) laidOut[resource].fill(spread[resource])
    rig.frame({ width, lip: layout.lip + rise, floor, phone: layout.phone })
    const lip = (layout.lip + rise) / PX / COS + 2
    const long = Math.max(0.01, (floor - layout.lip - rise) / PX / SIN + 0.6)
    deck.scale.set(width / PX + 4, lip, long)
    const under = Math.min(0, floor - layout.lip - rise) / PX / COS
    deck.position.set(0, -lip / 2 + under, -long / 2)
    deck.visible = floor > 2
  }

  const render = (renderer: THREE.WebGLRenderer, shown: number) => {
    const { height } = size
    const back = 60
    camera.position.set(0, back * SIN, back * COS)
    camera.up.set(0, 1, 0)
    camera.lookAt(0, 0, 0)
    camera.top = (height - layout.lip - rise) / PX + travel
    camera.bottom = -(layout.lip + rise) / PX + travel
    camera.near = -60
    camera.far = 200
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const top = (height - layout.lip - rise - layout.flags.top) / PX + travel + (1 - shown) * 8 + folded * 8.5
    flagGroup.position.set(0, top * COS, -top * SIN)
    flagGroup.visible = shown > 0.01
    const half = size.width / 2 / PX + 2
    sun.target.position.set(0, 0, -2)
    sun.position.copy(sun.target.position).addScaledVector(air.uSun.value, 60)
    const shadow = sun.shadow.camera
    shadow.left = -half; shadow.right = half; shadow.top = 26; shadow.bottom = -16; shadow.near = 20; shadow.far = 90
    shadow.updateProjectionMatrix()
    renderer.shadowMap.needsUpdate = true
    renderer.autoClear = false
    renderer.clearDepth()
    renderer.render(scene, camera)
    renderer.autoClear = true
    if (sun.shadow.map) {
      air.uShadowMap.value = sun.shadow.map.texture
      air.uShadowMatrix.value.copy(sun.shadow.matrix)
    }
  }

  document.fonts?.load('800 60px Besley').then(() => { for (const banner of banners) banner.drawn = ''; news?.flags.forEach((flag, seat) => draw(seat, flag)) }, () => undefined)

  return {
    fit, sync, step, follow, render, shine,
    clear: () => clear,
    layout: () => layout,
    sink: (value: number) => { sunk = value },
    fold: (value: number) => { folded = value },
    depth: () => depth * (layout.height - (layout.phone ? 20 : 16)),
    ring: () => { swingSpeed += 9 },
    toss: (next: [number, number], long: number) => {
      const random = seeded(`${next}-${clock}`)
      faces = next
      toss = long > 0.05 ? { at: clock, long, faces: next, spin: [0, 1].map(() => new THREE.Vector3(random() - 0.5, (random() - 0.5) * 0.5, random() - 0.5).normalize()) } : undefined
    },
    dispose: () => {
      things.dispose()
      rig.dispose()
      deck.geometry.dispose(); deckLook.surface.dispose(); deckLook.depth.dispose()
      for (const item of [...dice, bell, post, ...toys]) { item.mesh.geometry.dispose(); item.look.surface.dispose(); item.look.depth.dispose() }
      for (const banner of banners) { banner.geometry.dispose(); banner.texture.dispose(); banner.look.surface.dispose(); banner.look.depth.dispose() }
      cord.geometry.dispose(); cordLook.dispose()
    },
  }
}
