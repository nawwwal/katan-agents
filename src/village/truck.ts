import * as THREE from 'three'
import { paint, type Air } from './light'

export const PX = 20
export const TILT = (25 * Math.PI) / 180
export const SIN = Math.sin(TILT)
export const COS = Math.cos(TILT)
export const AWAY = 96

export const lens = (depth: number) => (AWAY - depth) / AWAY
export const onDeck = (up: number) => (-up * AWAY) / (SIN * AWAY - up * COS)

const SIDE = { plank: 1, floor: 2, cream: 3, steel: 4, lamp: 5, glass: 6, dark: 7, amber: 8, chrome: 9 } as const
type Side = keyof typeof SIDE
type End = { left?: number; back?: number }

const VERTEX = `
attribute vec4 aHold;
uniform vec4 uFrame;
varying vec3 vLocal;
varying float vSide;
varying vec3 vFlat;
void main() {
  vec3 p = position;
  p.x += mix(uFrame.y, uFrame.x, aHold.x);
  p.z -= uFrame.z * aHold.y;
  vLocal = p;
  vFlat = normal;
  vSide = aHold.z;
  vWorld = (modelMatrix * vec4(p, 1.0)).xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`

const FRAGMENT = `
uniform vec4 uFrame;
varying vec3 vLocal;
varying float vSide;
varying vec3 vFlat;
float hash(float x) { return fract(sin(x * 12.98) * 4375.5); }
vec3 board(vec2 q, float wide, out float gap) {
  float row = floor(q.y / wide);
  float id = hash(row + 3.0);
  float edge = (0.5 - abs(fract(q.y / wide) - 0.5)) * wide;
  float px = fwidth(q.y);
  gap = smoothstep(0.02, 0.075 + px, edge);
  vec2 g = vec2(q.x * 0.012 + id * 5.0, q.y * 0.17 + id);
  float grain = texture2D(uNoise, g).g;
  float fine = texture2D(uNoise, vec2(q.x * 0.045 + id, q.y * 0.95)).g;
  float broad = texture2D(uNoise, vec2(q.x * 0.03, q.y * 0.03 + id)).r;
  vec2 knotAt = vec2((fract(q.x / 17.0 + id * 7.0) - 0.5) * 17.0, (fract(q.y / wide) - 0.35 - id * 0.3) * wide);
  float knot = length(knotAt * vec2(0.62, 1.0));
  vec3 c = mix(vec3(0.215, 0.120, 0.066), vec3(0.318, 0.190, 0.112), clamp(grain * 0.75 + broad * 0.35 - 0.05, 0.0, 1.0));
  c *= 0.90 + 0.20 * fine;
  c *= 0.88 + 0.24 * id;
  c = mix(c, vec3(0.095, 0.045, 0.022), (1.0 - smoothstep(0.05, 0.26, knot)) * step(0.45, id) * 0.8);
  c *= 0.90 + 0.10 * sin(knot * 26.0) * exp(-knot * 1.4);
  return c;
}
void main() {
  int side = int(vSide + 0.5);
  vec3 n = normalize(vNormalW);
  vec3 v = normalize(cameraPosition - vWorld);
  vec3 c = vec3(0.5);
  vec3 glow = vec3(0.0);
  float ao = 1.0, gloss = 0.0, tight = 60.0, soft = 0.12;
  float grime = texture2D(uNoise, vLocal.xy * 0.06 + vLocal.z * 0.05).r;
  if (side == 1) {
    float gap;
    bool top = vFlat.y > 0.6;
    c = board(vec2(vLocal.x, top ? vLocal.z * 1.6 + 4.0 : vLocal.y - 1.02), 1.86, gap);
    if (top) c *= 1.22;
    else c *= mix(0.30, 1.0, gap);
    n = normalize(n + vec3(0.0, top ? 0.0 : (1.0 - gap) * 0.7, 0.0) + (texture2D(uNoise, vLocal.xy * vec2(0.05, 0.9)).rgb - 0.5) * vec3(0.0, 0.22, 0.0));
    float bay = (fract((vLocal.x - uFrame.x) / 11.5) - 0.5) * 11.5;
    float bolt = length(vec2(bay, (fract((vLocal.y - 1.02) / 1.86) - 0.5) * 1.86));
    if (!top) { c *= 1.0 - 0.45 * (1.0 - smoothstep(0.10, 0.22, bolt)); c = mix(c, vec3(0.20, 0.20, 0.20), 1.0 - smoothstep(0.085, 0.10, bolt)); }
    ao = top ? 1.0 : 0.80 + 0.20 * smoothstep(-6.0, 0.6, vLocal.y);
  } else if (side == 2) {
    float gap;
    c = board(vec2(vLocal.x, vLocal.z + 0.3), 1.55, gap) * 1.02;
    c *= mix(0.28, 1.0, gap);
    c = mix(c, c * vec3(1.18, 1.12, 1.02), smoothstep(0.45, 0.75, grime) * 0.6);
    float wall = min(vLocal.z + uFrame.z, 3.0);
    ao = mix(0.52, 1.0, smoothstep(0.0, 2.2, wall)) * mix(0.62, 1.0, smoothstep(0.0, 1.4, 1.1 - vLocal.z));
  } else if (side == 3) {
    c = vec3(0.780, 0.735, 0.620);
    c = mix(c, vec3(0.50, 0.42, 0.30), smoothstep(0.62, 0.86, grime) * 0.35);
    c = mix(c, vec3(0.40, 0.33, 0.23), smoothstep(-1.0, -6.5, vLocal.y) * 0.45);
    gloss = 0.55; tight = 120.0;
  } else if (side == 4) {
    c = vec3(0.060, 0.068, 0.076) * (0.8 + 0.5 * grime);
    c = mix(c, vec3(0.20, 0.105, 0.055), smoothstep(0.66, 0.86, grime) * 0.4);
    gloss = 0.35; tight = 26.0;
  } else if (side == 5 || side == 8) {
    float rib = 0.75 + 0.25 * sin(vLocal.y * 13.0);
    c = (side == 5 ? vec3(0.62, 0.018, 0.012) : vec3(0.80, 0.27, 0.02)) * rib;
    glow = c * 0.30; gloss = 1.0; tight = 160.0;
  } else if (side == 6) {
    vec3 r = reflect(-v, n);
    c = vec3(0.012, 0.018, 0.022);
    glow = mix(vec3(0.05, 0.085, 0.10), uBlue * 0.75, smoothstep(-0.2, 0.7, r.y + (vLocal.x + vLocal.y) * 0.05)) * 0.55;
    gloss = 1.2; tight = 260.0;
  } else if (side == 7) {
    c = vec3(0.017, 0.017, 0.019);
    ao = 0.6;
  } else {
    c = vec3(0.42, 0.42, 0.41);
    gloss = 0.9; tight = 80.0;
  }
  vec3 lit = light(c, n, ao, soft, 0.0) + glow;
  if (gloss > 0.0) {
    vec3 h = normalize(v + uSun);
    float open = castShadow(vWorld, n);
    lit += uSunCol * gloss * open * pow(max(dot(n, h), 0.0), tight) * 0.7;
    lit += uSkyCol * gloss * (0.05 + 0.6 * pow(1.0 - max(dot(n, v), 0.0), 4.0));
  }
  gl_FragColor = finish(lit);
}`

const rounded = (w: number, h: number, d: number, r: number, steps = 3) => {
  const grid = steps * 2 + 1
  const g = new THREE.BoxGeometry(1, 1, 1, grid, grid, grid)
  const position = g.getAttribute('position')
  const normal = g.getAttribute('normal')
  const v = new THREE.Vector3()
  const inner = new THREE.Vector3()
  const half = new THREE.Vector3(w / 2, h / 2, d / 2)
  const line = (value: number, size: number) => {
    const slot = Math.round((value + 0.5) * grid)
    const step = slot > steps ? slot - steps - 1 : steps - slot
    return (slot > steps ? 1 : -1) * (size - r + r * Math.tan((step / steps) * Math.PI / 4))
  }
  for (let index = 0; index < position.count; index += 1) {
    v.set(line(position.getX(index), half.x), line(position.getY(index), half.y), line(position.getZ(index), half.z))
    inner.set(Math.max(r - half.x, Math.min(half.x - r, v.x)), Math.max(r - half.y, Math.min(half.y - r, v.y)), Math.max(r - half.z, Math.min(half.z - r, v.z)))
    v.sub(inner).normalize()
    position.setXYZ(index, inner.x + v.x * r, inner.y + v.y * r, inner.z + v.z * r)
    normal.setXYZ(index, v.x, v.y, v.z)
  }
  return g
}

export const createTruck = (air: Air) => {
  const frame = { value: new THREE.Vector4(-34, 32, 6, 0) }
  const look = paint({ air, vertex: VERTEX, fragment: FRAGMENT, uniforms: { uFrame: frame } })
  const positions: number[] = []
  const normals: number[] = []
  const holds: number[] = []
  const add = (side: Side, source: THREE.BufferGeometry, place: [number, number, number], hold: (x: number, z: number) => End, turn?: THREE.Euler) => {
    const g = source.index ? source.toNonIndexed() : source
    if (turn) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(turn))
    const position = g.getAttribute('position')
    const normal = g.getAttribute('normal')
    for (let index = 0; index < position.count; index += 1) {
      const [x, y, z] = [position.getX(index), position.getY(index), position.getZ(index)]
      const end = hold(x, z)
      positions.push(x + place[0], y + place[1], z + place[2])
      normals.push(normal.getX(index), normal.getY(index), normal.getZ(index))
      holds.push(end.left ?? 0, end.back ?? 0, SIDE[side], 0)
    }
    g.dispose()
    source.dispose()
  }
  const long = (side: Side, h: number, d: number, y: number, z: number, back = 0, r = 0.12) => add(side, rounded(2, h, d, r), [0, y, z], (x) => ({ left: x < 0 ? 1 : 0, back }))
  const leftEnd = (back = 0) => () => ({ left: 1, back })
  const rightEnd = (back = 0) => () => ({ left: 0, back })
  const through = (left: number) => (_: number, z: number) => ({ left, back: z < 0 ? 1 : 0 })

  long('plank', 16, 0.42, -7.02, 1.34)
  long('plank', 2.9, 0.40, 1.35, 0, 1)
  add('floor', new THREE.PlaneGeometry(2, 2, 1, 1).rotateX(-Math.PI / 2), [0, 0, 0], (x, z) => ({ left: x < 0 ? 1 : 0, back: z < 0 ? 1 : 0 }))
  for (const x of [0.2, 1]) long('steel', 0.10, 0.10, x === 1 ? 2.86 : 1.02, x === 1 ? 0.12 : 1.50, x === 1 ? 1 : 0, 0.04)

  add('steel', rounded(1.25, 16, 0.20, 0.06), [0.85, -7.05, 1.58], leftEnd())
  add('steel', rounded(1.25, 16, 0.20, 0.06), [-0.72, -7.05, 1.58], rightEnd())
  for (const y of [0.25, -1.45, -3.1]) for (const [x, hold] of [[0.85, leftEnd()], [-0.72, rightEnd()]] as const) add('chrome', new THREE.SphereGeometry(0.17, 10, 6), [x, y, 1.68], hold)

  add('cream', rounded(2.0, 18.4, 2.2, 0.62, 4), [0.72, -6.4, 0.6], through(0))
  add('cream', rounded(1.5, 3.0, 2, 0.42, 4), [0.55, 1.35, 0.2], through(0))
  add('chrome', rounded(0.62, 3.3, 1.25, 0.16), [1.86, -1.75, 0.95], rightEnd())
  add('lamp', rounded(0.95, 1.75, 1.0, 0.20), [2.12, -1.0, 1.12], rightEnd())
  add('amber', rounded(0.95, 0.95, 1.0, 0.20), [2.12, -2.5, 1.12], rightEnd())

  add('cream', rounded(8.4, 18, 2.4, 0.9, 5), [-3.75, -4.6, 0.72], leftEnd())
  add('cream', rounded(7.6, 8.2, 7, 1.5, 5), [-3.75, 4.05, -2.6], leftEnd())
  add('dark', rounded(3.7, 4.1, 0.4, 0.55), [-3.25, 4.55, 0.82], leftEnd())
  add('glass', rounded(3.2, 3.6, 0.4, 0.45), [-3.25, 4.55, 0.92], leftEnd())

  const arch = new THREE.Vector4(12.4, -8.35, 5.4, 0)
  add('dark', new THREE.CylinderGeometry(arch.z - 0.1, arch.z - 0.1, 0.3, 40).rotateX(Math.PI / 2), [arch.x, arch.y, 1.52], leftEnd())
  add('cream', new THREE.TorusGeometry(arch.z, 0.46, 12, 56, Math.PI), [arch.x, arch.y, 1.72], leftEnd())
  add('dark', new THREE.TorusGeometry(3.5, 1.15, 12, 44, Math.PI), [arch.x, arch.y, 1.5], leftEnd())

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('aHold', new THREE.Float32BufferAttribute(holds, 4))
  const mesh = new THREE.Mesh(geometry, look.surface)
  mesh.customDepthMaterial = look.depth
  mesh.castShadow = true
  mesh.frustumCulled = false
  return {
    mesh,
    set: (left: number, right: number, deep: number) => { frame.value.set(left, right, deep, 0) },
    dispose: () => { geometry.dispose(); look.surface.dispose(); look.depth.dispose() },
  }
}
