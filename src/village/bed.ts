import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { PlayerColor, Resource } from '../game/types'
import { RESOURCES } from '../game/types'
import { paint, POOLS, type Air } from './light'
import { noise2, seeded } from './noise'
import { slice } from './picture'
import { createPeople } from './people'
import { createRig } from './rig'
import { bind, createThings, type Piece, type Stand } from './things'
import { AWAY, COS, createTruck, lens, onDeck, PX, SIN, TILT } from './truck'

export type BedLayout = {
  phone: boolean; high: number; lip: number; floor: number; left: number; right: number; first: number; goods: number; pitch: (count: number) => number
  slate: { left: number; width: number; bottom: number }; dice: number; die: number; bell: number; bellSize: number
  flags: { width: number; height: number; gap: number; left: number; top: number }
}

export const bedLayout = (width: number, height: number): BedLayout => {
  const phone = width < 760
  if (phone) {
    const goods = width * 0.64
    const flag = Math.min(76, (width - 112) / 4.4)
    return {
      phone, lip: 78, floor: 34, high: 168, left: 10, right: width - 14, first: 16, goods, pitch: (count) => Math.min(84, goods / Math.max(1, count)),
      slate: { left: 14, width: width - 28, bottom: 118 }, dice: width - 100, die: 24, bell: width - 34, bellSize: 1.15,
      flags: { width: flag, height: flag * 1.0, gap: flag * 0.14, left: 10, top: 10 },
    }
  }
  const k = Math.min(1.25, Math.max(0.62, width / 1440))
  const lip = Math.round(Math.min(118, Math.max(78, height * 0.115)))
  const left = width * 0.062
  const right = width * 0.872
  const span = right - left
  const goods = span * 0.545
  return {
    phone, lip, floor: 36, high: lip + 84, left, right, first: left + 14, goods, pitch: (count) => Math.min(178 * k, goods / Math.max(1, count)),
    slate: { left: left + span * 0.572, width: span * 0.20, bottom: lip + 9 },
    dice: left + span * 0.838, die: 46 * k, bell: left + span * 0.945, bellSize: 2.05 * k,
    flags: { width: 92 * k, height: 92 * k, gap: 14 * k, left: 34 * k, top: 14 },
  }
}

export const pileStops = (layout: BedLayout, counts: Record<Resource, number>) => {
  const shown = ORDER.filter((resource) => counts[resource] > 0)
  const pitch = layout.pitch(shown.length)
  return Object.fromEntries(shown.map((resource, index) => [resource, layout.first + pitch * (index + 0.5)])) as Partial<Record<Resource, number>>
}

const PART = { bark: 1, endgrain: 2, stone: 3, clay: 4, wool: 5, straw: 6, twine: 7, brass: 8, enamel: 9, steel: 10, lime: 11, tile: 12, paper: 13, wood: 14, slate: 15, chalk: 16, glass: 17, iron: 18, rubber: 19, bone: 20 } as const
type Part = keyof typeof PART

const CRAFT_VERTEX = `
attribute vec3 aTone;
attribute float aSlot;
attribute vec3 aJoint;
varying vec3 vTone;
varying vec3 vLocal;
varying vec3 vFacing;
varying vec3 vHint;
varying float vPart;
varying float vTinted;
varying float vId;
void craft(float id) {
  vTone = aTone; vLocal = position; vFacing = normal; vHint = aJoint; vId = id;
  vPart = floor(aSlot / 16.0 + 0.01);
  vTinted = aSlot - vPart * 16.0;
}`

const SOLO_VERTEX = `${CRAFT_VERTEX}
void main() {
  craft(0.37);
  vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`

const GOODS_VERTEX = `${CRAFT_VERTEX}
attribute vec4 aSpot;
attribute vec4 aMove;
void main() {
  float id = fract(float(gl_InstanceID) * 0.618 + 0.21);
  craft(id);
  vec3 p = position;
  if (vPart < 2.5) p.z *= 0.90 + 0.19 * fract(id * 5.3);
  else if (vPart < 3.5) p *= vec3(0.90 + 0.22 * fract(id * 3.1), 0.88 + 0.26 * fract(id * 7.7), 0.92 + 0.18 * fract(id * 5.9));
  p *= aMove.x;
  float c = cos(aSpot.w), s = sin(aSpot.w);
  vWorld = aSpot.xyz + vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
  vNormalW = vec3(normal.x * c + normal.z * s, normal.y, -normal.x * s + normal.z * c);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`

const CRAFT_FRAGMENT = `
uniform vec3 uPaint;
varying vec3 vTone;
varying vec3 vLocal;
varying vec3 vFacing;
varying vec3 vHint;
varying float vPart;
varying float vTinted;
varying float vId;
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float hash(float x) { return fract(sin(x * 12.98) * 4375.5); }
vec3 grit(vec3 p, float s) {
  vec3 w = abs(vFacing) * abs(vFacing) + 0.001;
  w /= w.x + w.y + w.z;
  return texture2D(uNoise, p.zy * s).rgb * w.x + texture2D(uNoise, p.xz * s).rgb * w.y + texture2D(uNoise, p.xy * s).rgb * w.z;
}
vec2 curls(vec3 p) {
  vec3 cell = floor(p - 0.5);
  float near = 9.0;
  vec3 best = vec3(0.0);
  for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++) for (int z = 0; z < 2; z++) {
    vec3 g = cell + vec3(x, y, z);
    vec3 o = g + 0.5 + 0.34 * sin(vec3(dot(g, vec3(12.9, 78.2, 37.7)), dot(g, vec3(39.3, 11.1, 83.1)), dot(g, vec3(73.1, 52.2, 9.1))));
    float d = dot(p - o, p - o);
    if (d < near) { near = d; best = p - o; }
  }
  near = sqrt(near);
  return vec2(near, 0.5 + 0.5 * sin(near * 13.0 - atan(best.y + best.z * 0.6, best.x + best.z * 0.4)));
}
void main() {
  vec3 n = normalize(vNormalW) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 v = normalize(cameraPosition - vWorld);
  int part = int(vPart + 0.5);
  bool tinted = vTinted > 0.5;
  vec3 c = tinted ? uPaint * vTone : vTone;
  vec3 p = vLocal + vId * 7.0;
  vec3 fine = grit(p, 0.55);
  vec3 broad = grit(p, 0.13);
  float ao = 0.72 + 0.28 * smoothstep(0.0, 0.5, vLocal.y);
  float soft = 0.15;
  float through = 0.0;
  float metal = 0.0;
  float gloss = 0.0;
  float tight = 40.0;
  vec3 bump = (fine - 0.5) * 0.12;
  if (part == 1) {
    vec2 q = vLocal.xy - vHint.xy;
    float a = atan(q.y, q.x) / TAU;
    vec2 uv = vec2(a, vLocal.z * 0.05 + vId);
    float ridge = texture2D(uNoise, uv).g;
    float next = texture2D(uNoise, uv + vec2(0.012, 0.0)).g;
    float split = texture2D(uNoise, vec2(a * 2.0, vLocal.z * 0.17 + vId)).g;
    c *= mix(0.58, 1.20, smoothstep(0.26, 0.70, ridge)) * (0.86 + 0.28 * split);
    c = mix(c, vec3(0.235, 0.235, 0.150), smoothstep(0.55, 0.72, broad.r) * 0.5 * smoothstep(0.0, 0.7, vFacing.y));
    bump = vec3(-sin(a * TAU), cos(a * TAU), 0.0) * (ridge - next) * 5.0 + vec3(0.0, 0.0, (split - 0.5) * 0.35);
  } else if (part == 2) {
    vec2 q = vLocal.xy - vHint.xy + (vec2(hash(vId), hash(vId + 0.3)) - 0.5) * 0.09;
    float a = atan(q.y, q.x) / TAU;
    float r = length(q) * (0.94 + 0.12 * texture2D(uNoise, vec2(a, 0.2 + vId)).r);
    float turns = r * 66.0 + texture2D(uNoise, vec2(a, 0.7 + vId)).r * 2.0;
    float ring = mix(0.5, 0.5 + 0.5 * sin(turns), 1.0 - smoothstep(1.4, 3.0, fwidth(r * 66.0)));
    float sap = smoothstep(0.285, 0.315, r);
    float edge = length(vLocal.xy - vHint.xy);
    c = mix(vec3(0.385, 0.215, 0.105), vec3(0.590, 0.430, 0.250), sap);
    c *= mix(0.74, 1.14, ring) * (0.88 + 0.24 * fine.g);
    float check = min(abs(fract(a + vId) - 0.5), abs(fract(a + vId * 1.7 + 0.37) - 0.5)) * TAU * length(q);
    c *= 1.0 - 0.72 * (1.0 - smoothstep(0.006, 0.020, check + max(0.0, length(q) - 0.27) * 0.3));
    c = mix(c, vec3(0.105, 0.065, 0.040), smoothstep(0.388, 0.405, edge + (fine.r - 0.5) * 0.02));
    ao = 0.92;
    bump *= 0.4;
  } else if (part == 3) {
    float bed = dot(p, normalize(vec3(0.34, 0.86, 0.38))) + (broad.r - 0.5) * 0.7;
    float layer = texture2D(uNoise, vec2(bed * 0.17, vId)).g;
    c *= (0.72 + 0.50 * fine.g) * (0.80 + 0.44 * layer);
    float rust = smoothstep(0.50, 0.68, grit(p + 3.7, 0.10).b);
    c = mix(c, vec3(0.225, 0.098, 0.043) * (0.6 + 0.8 * fine.r), rust * 0.82 * vHint.y);
    float seam = 1.0 - smoothstep(0.06, 0.135, abs(fract(bed * 1.15 + vHint.x) - 0.5) + (fine.b - 0.5) * 0.10);
    c = mix(c, vec3(0.050, 0.043, 0.040), seam * 0.86 * vHint.y);
    gloss = 0.06 + 0.16 * seam * vHint.y;
    tight = 22.0;
    bump = (fine - 0.5) * 0.42;
  } else if (part == 4) {
    float fired = hash(vId + 0.11);
    c *= mix(vec3(0.70, 0.60, 0.66), vec3(1.20, 1.34, 1.20), fired);
    c *= 0.84 + 0.32 * fine.g;
    c = mix(c, c * vec3(0.46, 0.42, 0.50), smoothstep(0.54, 0.74, broad.r) * 0.75);
    vec3 speck = grit(p, 1.7);
    c = mix(c, vec3(0.50, 0.42, 0.34), smoothstep(0.86, 0.98, speck.g) * 0.35);
    c *= 1.0 - 0.26 * smoothstep(0.70, 0.90, speck.r);
    bump = (fine - 0.5) * 0.30 + (speck - 0.5) * 0.08;
  } else if (part == 5) {
    vec2 lock = curls(p * 3.9);
    float fade = 1.0 - smoothstep(0.9, 2.2, fwidth(lock.x) * 13.0);
    c *= (0.76 + 0.40 * mix(0.5, lock.y, fade)) * mix(1.08, 0.78, smoothstep(0.32, 0.66, lock.x));
    c = mix(c, c * vec3(0.84, 0.76, 0.58), smoothstep(0.46, 0.72, broad.g) * 0.7);
    bump = vec3(lock.y - 0.5, 0.5 - lock.x, lock.y - 0.5) * 0.55 * fade;
    soft = 0.45;
    through = 0.25;
  } else if (part == 6) {
    c *= 0.80 + 0.40 * texture2D(uNoise, vec2((vLocal.x + vLocal.z) * 1.6, vLocal.y * 0.10)).g;
    ao = 0.45 + 0.55 * smoothstep(0.0, 1.5, vLocal.y);
    soft = 0.35;
    through = 0.45;
    gloss = 0.05;
  } else if (part == 7) {
    float lay = 0.5 + 0.5 * sin((vLocal.x + vLocal.y * 1.6 + vLocal.z) * 62.0);
    c *= mix(1.0, 0.62 + 0.62 * lay, 1.0 - smoothstep(1.2, 3.0, fwidth((vLocal.x + vLocal.y * 1.6 + vLocal.z) * 62.0)));
  } else if (part == 8) {
    float age = smoothstep(0.50, 0.78, broad.r * 0.6 + fine.g * 0.4);
    c = mix(c, c * vec3(0.62, 0.60, 0.55), age * 0.55);
    metal = 0.86 - 0.22 * age;
    tight = 46.0;
    ao = 1.0;
    bump = (fine - 0.5) * 0.045;
  } else if (part == 9) {
    float chip = smoothstep(0.86, 0.90, grit(p, 0.9).g);
    c *= 0.90 + 0.18 * fine.g;
    c = mix(c, vec3(0.155, 0.085, 0.050), chip * 0.85);
    c = mix(c, c * vec3(0.62, 0.55, 0.45), (1.0 - smoothstep(0.15, 0.75, vLocal.y + (fine.r - 0.5) * 0.5)) * 0.6);
    gloss = 0.42 * (1.0 - chip);
    bump *= 0.25;
  } else if (part == 10) {
    float brushed = texture2D(uNoise, vec2(vLocal.x * 0.12, (vLocal.y + vLocal.z) * 1.1)).g;
    c *= 0.78 + 0.42 * brushed;
    c = mix(c, vec3(0.205, 0.105, 0.050), smoothstep(0.58, 0.76, broad.g) * 0.45);
    metal = 0.42;
    tight = 20.0;
    bump = (fine - 0.5) * 0.10;
  } else if (part == 11) {
    if (tinted) c = mix(c, vec3(0.44, 0.36, 0.26) * vTone, 0.34) * 0.80;
    c *= 1.0 + (broad.r - 0.5) * 0.42 + (fine.g - 0.5) * 0.16;
    c = mix(c, vec3(lum(c)) * 1.1 + 0.05, smoothstep(0.50, 0.75, fine.b) * 0.22);
    float streak = smoothstep(0.52, 0.74, texture2D(uNoise, vec2((vLocal.x + vLocal.z) * 0.55, vLocal.y * 0.04)).g);
    c *= 1.0 - 0.16 * streak;
    c = mix(c, c * vec3(0.52, 0.53, 0.42), (1.0 - smoothstep(0.10, 0.42, vLocal.y + (fine.r - 0.5) * 0.35)) * 0.75);
  } else if (part == 12) {
    float x = (vHint.y > 0.5 ? vLocal.z : vLocal.x) * 6.2 + vHint.x * 0.5;
    float id = hash(floor(x) + vHint.x * 7.0);
    float side = abs(fract(x) - 0.5);
    c *= (0.74 + 0.48 * id) * (0.86 + 0.28 * fine.g);
    c *= 1.0 - 0.62 * smoothstep(0.40, 0.47, side);
    c = mix(c, vec3(0.30, 0.29, 0.17), smoothstep(0.55, 0.95, broad.g) * 0.22);
    bump += vec3((fract(x) - 0.5) * 0.42, 0.0, 0.0);
  } else if (part == 13) {
    c *= 0.88 + 0.20 * fine.g + 0.08 * smoothstep(0.4, 0.7, broad.r);
    float crease = abs(fract((vLocal.x * 0.8 + vLocal.z * 0.5) * 1.3 + broad.g * 1.6) - 0.5);
    c *= 1.0 + 0.16 * (1.0 - smoothstep(0.0, 0.035, crease));
    bump = (grit(p, 0.22) - 0.5) * 0.45;
  } else if (part == 14) {
    float along = dot(vLocal, vHint);
    vec3 off = vLocal - vHint * along;
    float line = texture2D(uNoise, vec2(along * 0.045 + vId, (off.x + off.y * 0.83 + off.z * 1.21) * 0.62)).g;
    c *= mix(0.60, 1.30, smoothstep(0.26, 0.72, line)) * (0.88 + 0.22 * fine.g);
    c = mix(c, vec3(lum(c)) * vec3(1.05, 1.0, 0.92), smoothstep(0.45, 0.70, broad.b) * 0.40);
    bump = (fine - 0.5) * 0.10 + (line - 0.5) * 0.22 * (vec3(1.0) - abs(vHint));
  } else if (part == 15) {
    float wipe = texture2D(uNoise, vec2(vLocal.x * 0.10 + vLocal.y * 0.05, vLocal.y * 0.32 - vLocal.x * 0.06)).g;
    c = mix(c, vec3(0.27, 0.28, 0.27), smoothstep(0.42, 0.80, wipe) * 0.34);
    c *= 0.9 + 0.2 * fine.g;
    gloss = 0.08;
    bump *= 0.3;
  } else if (part == 16) {
    c = mix(c, vec3(0.12, 0.135, 0.135), smoothstep(0.56, 0.68, grit(p, 1.9).g) * 0.6 * vHint.x);
  } else if (part == 17) {
    vec3 r = reflect(-v, n);
    c = mix(vec3(0.030, 0.038, 0.046), vec3(0.26, 0.34, 0.44), smoothstep(-0.2, 0.75, r.y + (vLocal.y - vHint.y) * 0.9 + (vLocal.x - vHint.x) * 0.5));
    gloss = 0.5;
    bump = vec3(0.0);
  } else if (part == 18) {
    c *= 0.8 + 0.4 * fine.g;
    c = mix(c, vec3(0.175, 0.078, 0.036), smoothstep(0.52, 0.76, broad.g) * 0.5);
    gloss = 0.34;
    tight = 16.0;
  } else if (part == 19) {
    c = mix(c, vec3(0.20, 0.165, 0.120), (1.0 - smoothstep(0.05, 0.55, vLocal.y + (fine.r - 0.5) * 0.5)) * 0.55);
  } else if (part == 20) {
    c *= 0.93 + 0.12 * broad.r;
    gloss = 0.22;
    bump = vec3(0.0);
    ao = 0.9;
  }
  n = normalize(n + bump);
  float open = metal + gloss > 0.01 ? castShadow(vWorld, n) : 0.0;
  vec3 lit = light(c * (1.0 - metal * 0.80), n, ao, soft, through);
  vec3 r = reflect(-v, n);
  vec3 h = normalize(v + uSun);
  if (metal > 0.01) {
    vec3 room = mix(vec3(0.135, 0.090, 0.055), vec3(0.30, 0.25, 0.20), smoothstep(-0.9, -0.05, r.y));
    room = mix(room, vec3(0.030, 0.030, 0.022), smoothstep(-0.18, 0.02, r.y) * (1.0 - smoothstep(0.10, 0.34, r.y)));
    room = mix(room, vec3(0.95, 1.02, 1.12), smoothstep(0.16, 0.62, r.y));
    lit += c * room * metal * (0.55 + 0.45 * open) * 1.35;
    lit += mix(c, vec3(1.0), 0.35) * uSunCol * metal * open * (pow(max(dot(n, h), 0.0), tight * 3.0) * 1.5 + pow(max(dot(n, h), 0.0), tight * 0.35) * 0.12);
  }
  if (gloss > 0.01) lit += uSunCol * gloss * open * pow(max(dot(n, h), 0.0), tight) * 0.55 + uSkyCol * gloss * pow(1.0 - max(dot(n, v), 0.0), 4.0) * 0.5;
  gl_FragColor = vec4(lit, 1.0);
}`

const ROPE_VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`

const ROPE_FRAGMENT = `
varying vec2 vUv;
void main() {
  float lay = 0.5 + 0.5 * sin((vUv.x * 520.0 + vUv.y * 2.0) * TAU * 0.5);
  gl_FragColor = vec4(light(vec3(0.44, 0.31, 0.17) * (0.55 + 0.6 * lay), normalize(vNormalW), 1.0, 0.2, 0.0), 1.0);
}`

const FLAG_VERTEX = `
uniform float uLift;
uniform float uSeat;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec3 p = position;
  float down = 1.0 - uv.y;
  float push = (0.24 + 0.32 * uLift) * down * uWind.z;
  float w = uTime * (1.7 + uLift * 0.8) + uSeat * 1.7;
  p.z += (sin(w + uv.x * 3.4 - down * 2.2) * 0.42 + sin(w * 1.7 + uv.x * 6.0) * 0.12) * push * 1.4;
  p.x += sin(w * 0.8 + down * 2.0) * push * 0.13;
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
  gl_FragColor = vec4(light(c, normalize(vNormalW), 1.0, 0.6, 0.3), 1.0);
}`

const placed = (geometry: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z))

const weld = (geometry: THREE.BufferGeometry, move?: (point: THREE.Vector3) => void) => {
  geometry.deleteAttribute('uv')
  geometry.deleteAttribute('normal')
  const g = mergeVertices(geometry, 1e-4)
  if (move) {
    const position = g.getAttribute('position')
    const point = new THREE.Vector3()
    for (let index = 0; index < position.count; index += 1) {
      point.fromBufferAttribute(position, index)
      move(point)
      position.setXYZ(index, point.x, point.y, point.z)
    }
  }
  g.computeVertexNormals()
  return g
}

const sheet = (columns: number, rows: number, at: (u: number, v: number) => [number, number, number]) => {
  const g = new THREE.PlaneGeometry(1, 1, columns, rows)
  const uv = g.getAttribute('uv')
  const position = g.getAttribute('position')
  for (let index = 0; index < position.count; index += 1) position.setXYZ(index, ...at(uv.getX(index), uv.getY(index)))
  return weld(g)
}

const chunk = (w: number, h: number, d: number, r: number, steps = 1) => {
  const count = steps * 2 + 1
  const g = new THREE.BoxGeometry(w, h, d, count, count, count)
  const position = g.getAttribute('position')
  const normal = g.getAttribute('normal')
  const v = new THREE.Vector3()
  const inner = new THREE.Vector3()
  const line = (value: number, size: number) => {
    const slot = Math.round((value / size + 0.5) * count)
    const step = slot > steps ? slot - steps - 1 : steps - slot
    return (slot > steps ? 1 : -1) * (size / 2 - r + r * Math.tan((step / steps) * Math.PI / 4))
  }
  for (let index = 0; index < position.count; index += 1) {
    v.set(line(position.getX(index), w), line(position.getY(index), h), line(position.getZ(index), d))
    inner.set(Math.max(-w / 2 + r, Math.min(w / 2 - r, v.x)), Math.max(-h / 2 + r, Math.min(h / 2 - r, v.y)), Math.max(-d / 2 + r, Math.min(d / 2 - r, v.z)))
    v.sub(inner).normalize()
    normal.setXYZ(index, v.x, v.y, v.z)
    position.setXYZ(index, inner.x + v.x * r, inner.y + v.y * r, inner.z + v.z * r)
  }
  return g
}

type Tone = [number, number, number]
type Spot = [number, number, number, number?, number?, number?]

const as = (part: Part): Partial<Piece> => (PART[part] <= 8 ? { wear: 2 ** (PART[part] - 1) } : { style: PART[part] - 8 })
const made = (part: Part, geometry: THREE.BufferGeometry, tone: Tone, spot: Spot = [0, 0, 0], extra: Partial<Piece> = {}): Piece => ({ geometry: placed(geometry, ...spot), tone, ...as(part), ...extra })
const cord = (part: Part, points: Tone[], r: number, segments: number, tone: Tone, closed = false, sides = 3, extra: Partial<Piece> = {}) => made(part, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)), closed), segments, r, sides, closed), tone, [0, 0, 0], extra)
const spun = (part: Part, profile: Array<[number, number]>, sides: number, tone: Tone, spot: Spot = [0, 0, 0], extra: Partial<Piece> = {}) => made(part, new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), sides), tone, spot, extra)
const along = (x: number, y: number, z: number): Partial<Piece> => ({ joint: [x, y, z] })

export const sheaf = () => {
  const random = seeded('sheaf')
  const pieces: Piece[] = []
  const up = new THREE.Vector3(0, 1, 0)
  for (let stalk = 0; stalk < 30; stalk += 1) {
    const angle = stalk * 2.39996
    const far = Math.sqrt((stalk + 0.5) / 30)
    const x = Math.cos(angle)
    const z = Math.sin(angle)
    const high = 1.66 - far * far * 0.22 + random() * 0.14
    const neck = new THREE.Vector3(x * far * 0.70, high, z * far * 0.62)
    const lean = new THREE.Vector3(x * far * 0.55 + (random() - 0.5) * 0.2, 1.15 - far * 0.25, z * far * 0.55 + (random() - 0.5) * 0.2).normalize()
    const straw = 0.82 + random() * 0.36
    pieces.push(cord('straw', [[x * far * 0.66, 0.01, z * far * 0.60], [x * far * 0.27, 0.86, z * far * 0.27], [x * far * 0.44, 1.18, z * far * 0.42], [neck.x, neck.y, neck.z]], 0.032, 4, [0.44 * straw, 0.315 * straw, 0.125 * straw]))
    const turn = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, lean)).setPosition(neck)
    const size = 0.92 + random() * 0.26
    const ripe = 0.86 + random() * 0.28
    const back = turn.clone().invert()
    const probe = new THREE.Vector3()
    const ear = new THREE.LatheGeometry([[0.020, -0.04], [0.088, 0.07], [0.074, 0.13], [0.108, 0.22], [0.084, 0.29], [0.092, 0.37], [0.004, 0.56]].map(([r, y]) => new THREE.Vector2(r * size, y * size)), 4)
    pieces.push({ geometry: ear.applyMatrix4(turn), tone: [0.5, 0.31, 0.085], shade: (px, py, pz) => {
      probe.set(px, py, pz).applyMatrix4(back)
      const ridge = Math.hypot(probe.x, probe.z) > 0.080 * size ? 1.12 : 0.70
      return [0.500 * ridge * ripe, 0.305 * ridge * ripe, 0.085 * ridge * ripe]
    }, ...as('straw') })
    const awns = new THREE.BufferGeometry()
    const tips = Array.from({ length: 6 }, (_, index) => {
      const a = index * 1.05 + stalk
      const base = 0.12 + index * 0.055
      const cx = Math.cos(a)
      const cz = Math.sin(a)
      return [cx * 0.05 - cz * 0.014, base, cz * 0.05 + cx * 0.014, cx * 0.05 + cz * 0.014, base, cz * 0.05 - cx * 0.014, cx * 0.19, base + 0.50, cz * 0.19]
    }).flat()
    awns.setAttribute('position', new THREE.Float32BufferAttribute(tips.map((value) => value * size), 3))
    awns.computeVertexNormals()
    pieces.push({ geometry: awns.applyMatrix4(turn), tone: [0.62, 0.445, 0.185], ...as('straw') })
  }
  for (const [y, r] of [[0.80, 0.335], [0.875, 0.330], [0.95, 0.345]]) pieces.push(made('twine', new THREE.TorusGeometry(r, 0.042, 3, 13), [0.30, 0.17, 0.085], [0, y, 0, Math.PI / 2 + (y - 0.875) * 0.6]))
  pieces.push(made('twine', new THREE.SphereGeometry(0.075, 6, 5), [0.32, 0.185, 0.095], [0.10, 0.87, 0.35]))
  pieces.push(cord('twine', [[0.10, 0.87, 0.38], [0.20, 0.74, 0.47], [0.17, 0.58, 0.46]], 0.026, 4, [0.32, 0.185, 0.095]), cord('twine', [[0.10, 0.87, 0.38], [0.02, 0.72, 0.46], [0.07, 0.62, 0.50]], 0.026, 4, [0.32, 0.185, 0.095]))
  return bind(pieces)
}

export const fleece = () => {
  const random = seeded('fleece')
  const middle = 0.70
  const [a, b, c] = [0.80, 0.68, 0.76]
  const tufts = Array.from({ length: 44 }, (_, index) => {
    const y = 1 - ((index + 0.5) / 44) * 2
    const turn = index * 2.39996 + random() * 0.5
    const flat = Math.sqrt(1 - y * y)
    return { at: new THREE.Vector3(Math.cos(turn) * flat, y, Math.sin(turn) * flat), high: 0.15 + random() * 0.13 }
  })
  const height = new Map<string, number>()
  const mark = (x: number, y: number, z: number) => `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`
  const body = weld(new THREE.IcosahedronGeometry(1, 6), (point) => {
    let lift = 0
    for (const tuft of tufts) lift = Math.max(lift, Math.sqrt(Math.max(0, 1 - point.distanceToSquared(tuft.at) / 0.125)) * tuft.high)
    const grown = 1 + lift - 0.11
    point.set(point.x * a * grown, middle + point.y * b * grown, point.z * c * grown)
    height.set(mark(Math.fround(point.x), Math.fround(point.y), Math.fround(point.z)), lift)
  })
  const pieces: Piece[] = [{ geometry: body, ...as('wool'), shade: (x, y, z) => {
    const lit = 0.50 + 2.7 * Math.min(0.20, height.get(mark(x, y, z)) ?? 0.1)
    return [0.80 * lit, 0.74 * lit, 0.63 * lit]
  } }]
  for (let lock = 0; lock < 15; lock += 1) {
    const turn = lock * 0.70 + 0.2
    const x = Math.cos(turn) * a * 0.98
    const z = Math.sin(turn) * c * 1.02
    const y = 0.30 + random() * 0.75
    const curl = Array.from({ length: 6 }, (_, index): Tone => {
      const t = index / 5
      const spin = t * 7.2 + lock
      const wide = 0.135 * (1 - t * 0.72)
      return [x + Math.cos(turn) * t * 0.10 + Math.cos(spin) * wide * -Math.sin(turn), y - t * 0.07 + Math.sin(spin) * wide, z + Math.sin(turn) * t * 0.10 + Math.cos(spin) * wide * Math.cos(turn)]
    })
    pieces.push(cord('wool', curl, 0.046, 9, [0.78, 0.72, 0.61]))
  }
  return bind(pieces)
}

export const log = () => {
  const middle = 0.46
  const radius = (turn: number, z: number) => 0.435 * (1 + (noise2(Math.cos(turn) * 1.6 + 7, Math.sin(turn) * 1.6 + z * 0.5 + 9) - 0.5) * 0.11 + Math.sin(turn * 9 + z * 0.7) * 0.014)
  const face = (end: number) => sheet(22, 4, (u, v): Tone => {
    const turn = u * Math.PI * 2 * end
    const r = [0, 0.17, 0.30, 0.385, radius(turn, end)][Math.round(v * 4)]
    return [Math.cos(turn) * r, middle + Math.sin(turn) * r, 1.45 * end]
  })
  const cut = (x: number, y: number): Tone => {
    const r = Math.hypot(x, y - middle)
    return r > 0.40 ? [0.11, 0.07, 0.042] : r > 0.28 ? [0.59, 0.43, 0.25] : r > 0.1 ? [0.44, 0.265, 0.135] : [0.33, 0.18, 0.09]
  }
  const stub = (turn: number, z: number, size: number): Piece[] => {
    const lie: Spot = [Math.cos(turn) * 0.45, middle + Math.sin(turn) * 0.45, z, 0, 0, turn - Math.PI / 2]
    return [
      made('bark', new THREE.CylinderGeometry(size * 0.92, size * 1.35, 0.15, 9, 1, true), [0.155, 0.105, 0.068], lie, { joint: [0, middle, 0] }),
      made('wood', placed(new THREE.CircleGeometry(size * 0.92, 9), 0, 0.075, 0, -Math.PI / 2), [0.50, 0.335, 0.175], lie, along(0, 0, 1)),
    ]
  }
  return bind([
    { geometry: sheet(26, 4, (u, v): Tone => { const turn = u * Math.PI * 2; const z = 1.45 - v * 2.9; const r = radius(turn, z); return [Math.cos(turn) * r, middle + Math.sin(turn) * r, z] }), tone: [0.165, 0.092, 0.050], joint: [0, middle, 0], ...as('bark') },
    { geometry: face(1), joint: [0, middle, 0], shade: cut, ...as('endgrain') },
    { geometry: face(-1), joint: [0, middle, 0], shade: cut, ...as('endgrain') },
    ...stub(1.02, 0.42, 0.095), ...stub(2.42, -0.35, 0.075), ...stub(0.42, -0.62, 0.065),
  ])
}

export const brick = () => {
  const lines = { x: [-0.81, -0.765, -0.47, -0.39, 0, 0.39, 0.47, 0.765, 0.81], y: [-0.31, -0.265, 0.265, 0.31], z: [-0.43, -0.385, -0.215, -0.15, 0.15, 0.215, 0.385, 0.43] }
  const snap = (list: number[], value: number) => list[Math.round(((value + 1) / 2) * (list.length - 1))]
  const edge = (value: number, limit: number) => Math.abs(value) > limit - 0.02
  const body = weld(new THREE.BoxGeometry(2, 2, 2, 8, 3, 7), (point) => {
    const x = snap(lines.x, point.x)
    const y = snap(lines.y, point.y)
    const z = snap(lines.z, point.z)
    const out = Number(edge(x, 0.81)) + Number(edge(y, 0.31)) + Number(edge(z, 0.43))
    const chip = 0.018 + 0.040 * noise2(x * 2.3 + 11, z * 3.1 + y * 5 + 4)
    const trim = (value: number, limit: number) => (out > 1 && edge(value, limit) ? value - Math.sign(value) * chip : value)
    const sway = (noise2(x * 1.7 + 3, z * 2.1 + y * 3 + 8) - 0.5) * 0.035
    const frog = y > 0.3 && Math.abs(x) < 0.40 && Math.abs(z) < 0.16 ? 0.13 : 0
    point.set(trim(x, 0.81) + sway, 0.31 + trim(y, 0.31) - frog, trim(z, 0.43) + sway)
  })
  return bind([{ geometry: body, ...as('clay'), shade: (x, y, z) => {
    const worn = Number(Math.abs(x) > 0.755) + Number(y > 0.57 || y < 0.05) + Number(Math.abs(z) > 0.375)
    const deep = y > 0.4 && y < 0.55 && Math.abs(x) < 0.45 && Math.abs(z) < 0.2
    const k = deep ? 0.52 : worn > 1 ? 1.28 : 1
    return [0.375 * k, 0.128 * k, 0.074 * k]
  } }])
}

const boulder = (seed: string, size: Tone, detail: number, spot: Tone, tone: Tone): Piece => {
  const random = seeded(seed)
  const cuts = Array.from({ length: 13 }, (_, index) => {
    const y = 1 - ((index + 0.5) / 13) * 2
    const turn = index * 2.39996 + (random() - 0.5) * 0.9
    const flat = Math.sqrt(1 - y * y)
    return { n: new THREE.Vector3(Math.cos(turn) * flat, y + (random() - 0.5) * 0.35, Math.sin(turn) * flat).normalize(), h: 0.68 + random() * 0.38 }
  })
  const g = new THREE.IcosahedronGeometry(1, detail)
  const position = g.getAttribute('position')
  const normal = g.getAttribute('normal')
  const d = new THREE.Vector3()
  const n = new THREE.Vector3()
  const edges = new Map<string, number>()
  const mark = (x: number, y: number, z: number) => `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`
  for (let index = 0; index < position.count; index += 1) {
    d.fromBufferAttribute(position, index).normalize()
    const pulls = cuts.map((cut) => Math.max(0, d.dot(cut.n)) / cut.h)
    const sum = pulls.reduce((total, pull) => total + pull ** 36, 0)
    const r = sum ** (-1 / 36)
    n.set(0, 0, 0)
    pulls.forEach((pull, slot) => n.addScaledVector(cuts[slot].n, (pull ** 35) / cuts[slot].h))
    n.set(n.x / size[0], n.y / size[1], n.z / size[2]).normalize()
    position.setXYZ(index, spot[0] + d.x * r * size[0], spot[1] + d.y * r * size[1], spot[2] + d.z * r * size[2])
    normal.setXYZ(index, n.x, n.y, n.z)
    edges.set(mark(position.getX(index), position.getY(index), position.getZ(index)), 1 - Math.max(...pulls) ** 36 / sum)
  }
  return { geometry: g, joint: [random(), 1, 0], ...as('stone'), shade: (x, y, z) => {
    const k = 0.84 + 1.15 * (edges.get(mark(x, y, z)) ?? 0)
    return [tone[0] * k, tone[1] * k, tone[2] * k]
  } }
}
export const rock = () => bind([
  boulder('limestone', [0.80, 0.62, 0.68], 5, [-0.04, 0.50, -0.06], [0.262, 0.218, 0.164]),
  boulder('ironstone', [0.36, 0.30, 0.33], 2, [0.56, 0.24, 0.42], [0.185, 0.092, 0.052]),
  boulder('spall', [0.28, 0.21, 0.24], 2, [-0.50, 0.17, 0.52], [0.345, 0.300, 0.235]),
])

const PILES: Record<Resource, Array<[number, number, number, number]>> = {
  grain: [[-1.22, 0, 0.0, 0], [1.22, 0, -0.10, 1], [0.0, 0, 0.12, 2], [0.62, 0, -1.25, 3], [-0.62, 0, -1.25, 4], [1.75, 0, -1.25, 5]],
  wool: [[-0.74, 0, 0.05, 0], [0.74, 0, 0.12, 2.2], [0.02, 0, -0.85, 4], [0.0, 0.98, -0.30, 1], [1.42, 0, -0.80, 3], [-1.42, 0, -0.80, 5]],
  lumber: [[0.0, 0, 0.20, 1.18], [0.28, 0, -0.66, 1.24], [0.10, 0.76, -0.22, 1.20], [-0.12, 1.50, -0.44, 1.16], [0.55, 0, -1.50, 1.18], [0.42, 0.76, -1.06, 1.22]],
  brick: [[-0.86, 0, 0.05, 0.03], [0.86, 0, 0.08, -0.03], [-0.80, 0.62, 0.03, -0.03], [0.90, 0.62, 0.04, 0.05], [0.04, 1.24, 0.0, 0.04], [-0.86, 0, -0.95, 0]],
  ore: [[-0.80, 0, 0.1, 0], [0.76, 0, 0.0, 2.1], [0, 0.0, -1.0, 4], [0.02, 0.72, -0.35, 1], [1.5, 0, -0.9, 3], [-1.5, 0, -0.8, 5]],
}
const SCALE: Record<Resource, number> = { grain: 1.18, wool: 0.92, lumber: 0.98, brick: 0.84, ore: 0.86 }
export const ORDER: Resource[] = ['grain', 'wool', 'lumber', 'brick', 'ore']

const pip = (x: number, y: number, z: number, axis: 'x' | 'y' | 'z'): Piece => ({ geometry: placed(new THREE.CylinderGeometry(0.115, 0.115, 0.03, 14), x, y, z, axis === 'z' ? Math.PI / 2 : 0, 0, axis === 'x' ? Math.PI / 2 : 0), tone: [0.022, 0.020, 0.020], ...as('bone') })
const spots: Record<number, Array<[number, number]>> = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]] }
const die = () => {
  const k = 0.27
  const e = 0.503
  const faces: Array<[number, (a: number, b: number) => [number, number, number], 'x' | 'y' | 'z']> = [
    [1, (a, b) => [a, e, b], 'y'], [6, (a, b) => [a, -e, b], 'y'], [3, (a, b) => [e, a, b], 'x'], [4, (a, b) => [-e, a, b], 'x'], [2, (a, b) => [a, b, e], 'z'], [5, (a, b) => [a, b, -e], 'z'],
  ]
  return bind([{ geometry: chunk(1, 1, 1, 0.17, 2), tone: [0.80, 0.77, 0.69], ...as('bone') }, ...faces.flatMap(([value, at, axis]) => spots[value].map(([a, b]) => pip(...at(a * k, b * k), axis)))])
}
const UP: Record<number, THREE.Vector3> = { 1: new THREE.Vector3(0, 1, 0), 6: new THREE.Vector3(0, -1, 0), 3: new THREE.Vector3(1, 0, 0), 4: new THREE.Vector3(-1, 0, 0), 2: new THREE.Vector3(0, 0, 1), 5: new THREE.Vector3(0, 0, -1) }
const showing = (value: number, yaw: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw).multiply(new THREE.Quaternion().setFromUnitVectors(UP[value], new THREE.Vector3(0, 1, 0)))

const BRASS: Tone = [0.700, 0.425, 0.120]
const TURNED: Tone = [0.205, 0.062, 0.030]

const handbell = () => bind([
  spun('brass', [[0.665, 0.015], [0.735, 0], [0.770, 0.030], [0.765, 0.075], [0.700, 0.135], [0.625, 0.215], [0.572, 0.285], [0.590, 0.310], [0.565, 0.360], [0.512, 0.420], [0.470, 0.530], [0.435, 0.680], [0.412, 0.840], [0.398, 0.980], [0.385, 1.090], [0.345, 1.170], [0.260, 1.230], [0.150, 1.260], [0, 1.268]], 34, BRASS),
  spun('brass', [[0, 1.10], [0.24, 1.06], [0.33, 0.82], [0.38, 0.50], [0.47, 0.28], [0.58, 0.12], [0.665, 0.015]], 24, [0.11, 0.062, 0.022]),
  spun('brass', [[0.20, 1.24], [0.215, 1.29], [0.165, 1.33], [0.180, 1.37], [0.150, 1.40]], 20, BRASS),
  spun('bone', [[0.125, 1.38], [0.150, 1.43], [0.105, 1.50], [0.115, 1.60], [0.175, 1.82], [0.205, 2.02], [0.185, 2.20], [0.130, 2.33], [0.165, 2.40], [0.190, 2.50], [0.165, 2.60], [0.090, 2.66], [0, 2.675]], 22, TURNED),
])
const binding = () => bind([0, 0.18].map((shift) => cord('twine', [[shift, 0.02, -0.76], [shift, 0.02, 0.30], [shift, 0.26, 0.74], [shift, 0.62, 0.74], [shift, 1.32, 0.32], [shift, 1.74, -0.22], [shift, 1.36, -0.76], [shift, 0.62, -1.24], [shift, 0.28, -1.24]], 0.082, 40, [0.44, 0.29, 0.15], true, 6)))

export type BedFlag = { id: string; name: string; color: PlayerColor; score: number; cards: number; secrets: number; note?: string; active: boolean }
export type BedNews = { counts: Record<Resource, number>; spend?: Partial<Record<Resource, number>>; color: PlayerColor; flags: BedFlag[]; ring: boolean; roll: boolean; faces?: [number, number]; reduced: boolean }

const DEEP: Record<PlayerColor, string> = { coral: '#c8402f', blue: '#2f63b4', amber: '#d8952a', ivory: '#efe8d6' }
const WORDS: Record<PlayerColor, string> = { coral: '#fff7ee', blue: '#f4f9ff', amber: '#fffaf0', ivory: '#3b3f42' }

export const createBed = (world: Air, shell: Element | null) => {
  const scene = new THREE.Scene()
  const air: Air = {
    ...world,
    uSun: { value: new THREE.Vector3(-0.82, 0.46, 0.34).normalize() },
    uSunCol: { value: world.uSunCol.value.clone().multiply(new THREE.Color(0.98, 1.0, 1.12)) },
    uSkyCol: { value: world.uSkyCol.value.clone().multiply(new THREE.Color(1.15, 0.98, 0.80)) },
    uCloud: { value: 0 },
    uHush: { value: 0 },
    uRise: { value: 0.8 },
    uClay: { value: 0 },
    uPool: { value: Array.from({ length: POOLS }, () => new THREE.Vector4(0, 0, 1, 0)) },
    uGloom: { value: new THREE.Vector4(0, 0, 1, 0) },
    uShadowMap: { value: null },
    uShadowMatrix: { value: new THREE.Matrix4() },
    uShadowTexel: { value: 1 / 2048 },
  }
  const camera = new THREE.PerspectiveCamera()
  const sun = new THREE.DirectionalLight(0xffffff, 1)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  scene.add(sun, sun.target)

  const truck = createTruck(air)
  scene.add(truck.mesh)

  const things = createThings(air)
  scene.add(things.group)
  const goodsLook = paint({ air, vertex: GOODS_VERTEX, fragment: CRAFT_FRAGMENT, uniforms: { uPaint: { value: new THREE.Color(1, 1, 1) } }, side: THREE.DoubleSide })
  const goods: Record<Resource, ReturnType<typeof things.crowd>> = { grain: things.crowd(sheaf(), 8), wool: things.crowd(fleece(), 8), lumber: things.crowd(log(), 8), brick: things.crowd(brick(), 8), ore: things.crowd(rock(), 8) }
  const laidOut: Record<Resource, ReturnType<typeof things.crowd>> = { grain: things.crowd(sheaf(), 40), wool: things.crowd(fleece(), 40), lumber: things.crowd(log(), 40), brick: things.crowd(brick(), 40), ore: things.crowd(rock(), 40) }
  for (const { mesh } of [...Object.values(goods), ...Object.values(laidOut)]) { mesh.material = goodsLook.surface; mesh.customDepthMaterial = goodsLook.depth }
  const rig = createRig(air)
  scene.add(rig.mesh)
  let clear = 0
  let rise = 0
  let floor = 0
  let travel = 0
  const solo = (geometry: THREE.BufferGeometry) => {
    const look = paint({ air, vertex: SOLO_VERTEX, fragment: CRAFT_FRAGMENT, uniforms: { uPaint: { value: new THREE.Color(1, 1, 1) } }, side: THREE.DoubleSide })
    const mesh = new THREE.Mesh(geometry, look.surface)
    mesh.customDepthMaterial = look.depth
    mesh.castShadow = true
    mesh.visible = false
    scene.add(mesh)
    return { mesh, look }
  }
  const dice = [solo(die()), solo(die())]
  const bell = solo(handbell())
  const rope = solo(binding())
  const solos = [...dice, bell, rope]

  const people = createPeople(air)
  scene.add(people.group)

  const flagGroup = new THREE.Group()
  scene.add(flagGroup)
  const banners = [0, 1, 2, 3].map((seat) => {
    const canvas = document.createElement('canvas')
    canvas.width = 320
    canvas.height = 320
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 8
    const lift = { value: 0 }
    const look = paint({ air, vertex: FLAG_VERTEX, fragment: FLAG_FRAGMENT, uniforms: { uCloth: { value: texture }, uLift: lift, uSeat: { value: seat } }, side: THREE.DoubleSide })
    const geometry = new THREE.PlaneGeometry(1, 1, 16, 12)
    geometry.translate(0, -0.5, 0)
    const mesh = new THREE.Mesh(geometry, look.surface)
    mesh.visible = false
    flagGroup.add(mesh)
    return { canvas, texture, lift, look, mesh, geometry, wish: 0, drawn: '' }
  })
  const lineLook = paint({ air, vertex: ROPE_VERTEX, fragment: ROPE_FRAGMENT })
  const line = new THREE.Mesh(new THREE.BufferGeometry(), lineLook.surface)
  line.frustumCulled = false
  flagGroup.add(line)

  let layout = bedLayout(1440, 900)
  let size = { width: 1440, height: 900 }
  let news: BedNews | undefined
  let sunk = 1
  let depth = 1
  let depthSpeed = 0
  const held: Record<Resource, Array<{ born: number; gone?: number }>> = { grain: [], wool: [], lumber: [], brick: [], ore: [] }
  const slots: Partial<Record<Resource, number>> = {}
  let first = true
  let swing = 0
  let swingSpeed = 0
  let toss: { at: number; long: number; faces: [number, number]; spin: THREE.Vector3[] } | undefined
  let faces: [number, number] = [3, 5]
  let clock = 0
  const at = (px: number, up: number, high = 0) => {
    const z = onDeck(up / PX)
    return new THREE.Vector3(((px - size.width / 2) / PX) * lens(z * COS), high, z)
  }

  const draw = (seat: number, flag: BedFlag) => {
    const banner = banners[seat]
    const key = JSON.stringify([flag, layout.phone])
    if (banner.drawn === key) return
    banner.drawn = key
    const { canvas } = banner
    const context = canvas.getContext('2d')!
    const { width, height } = canvas
    context.fillStyle = DEEP[flag.color]
    context.fillRect(0, 0, width, height)
    for (let thread = 0; thread < height; thread += 4) {
      context.fillStyle = `rgba(255,255,255,${0.035 + 0.05 * Math.abs(Math.sin(thread * 1.7))})`
      context.fillRect(0, thread, width, 2)
      context.fillStyle = `rgba(0,0,0,${0.02 + 0.045 * Math.abs(Math.sin(thread * 2.3 + 1))})`
      context.fillRect(thread, 0, 2, height)
    }
    context.strokeStyle = 'rgba(0,0,0,0.20)'
    context.lineWidth = 2
    context.setLineDash([9, 6])
    context.strokeRect(13, 13, width - 26, height - 26)
    context.setLineDash([])
    context.fillStyle = WORDS[flag.color]
    context.textAlign = 'center'
    context.textBaseline = 'alphabetic'
    context.font = '800 188px Besley, Georgia, serif'
    context.fillText(String(flag.score), width / 2, 178)
    context.font = `700 ${layout.phone ? 58 : 52}px Besley, Georgia, serif`
    context.fillText(flag.name, width / 2, layout.phone ? 262 : 242, width - 46)
    if (!layout.phone) {
      context.font = '600 40px Besley, Georgia, serif'
      context.fillText(`${flag.cards} in hand`, width / 2, 290, width - 40)
    }
    banner.texture.needsUpdate = true
  }

  const sag = (x: number) => {
    const t = Math.min(1, Math.max(0, x / size.width))
    return (4 * t * (1 - t) * (layout.phone ? 20 : 26)) / PX
  }
  const arrange = () => {
    const { width } = size
    const flags = layout.flags
    flagGroup.rotation.set(-TILT, 0, 0)
    banners.forEach((banner, seat) => {
      const middle = flags.left + flags.width / 2 + seat * (flags.width + flags.gap)
      banner.mesh.userData.x = (middle - width / 2) / PX
      banner.mesh.userData.y = -sag(middle)
      banner.mesh.rotation.z = (sag(middle - 30) - sag(middle + 30)) / 3
      banner.drawn = ''
    })
    if (news) news.flags.forEach((flag, seat) => draw(seat, flag))
    const points = Array.from({ length: 30 }, (_, index) => {
      const x = -30 + ((width + 60) * index) / 29
      return new THREE.Vector3((x - width / 2) / PX, -sag(x) + 0.06, -0.1)
    })
    line.geometry.dispose()
    line.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 120, 0.13, 7)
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
    const out = Boolean(news) && clear < 0.98 && hidden < 0.98
    for (const item of solos) item.mesh.visible = out
    if (!news) return
    const calm = news.reduced
    const room = Math.max(0.0001, 1 - clear)
    const stops = pileStops(layout, news.counts)
    const unit = (layout.pitch(Object.keys(stops).length) / PX / (layout.phone ? 1.95 : 2.55)) * room
    for (const resource of ORDER) {
      const spend = news.spend?.[resource] ?? 0
      const wish = stops[resource]
      if (wish !== undefined) slots[resource] = slots[resource] === undefined ? wish : slots[resource]! + (wish - slots[resource]!) * (1 - Math.exp(-dt * 9))
      const list = held[resource]
      held[resource] = list.filter((item) => item.gone === undefined || clock - item.gone < 0.42)
      const living = held[resource].filter((item) => item.gone === undefined).length
      const s = unit * SCALE[resource]
      const base = at(slots[resource] ?? 0, layout.phone ? 12 : 15)
      const lone = living === 1 ? 1 : 0
      const stands: Stand[] = held[resource].map((item, index) => {
        const [x, y, z, yaw] = PILES[resource][Math.min(5, index)]
        const age = Math.max(0, clock - item.born)
        const fall = calm ? 0 : Math.max(0, 1 - age / 0.34)
        const bounce = calm || age > 0.62 || age < 0.34 ? 0 : Math.sin(((age - 0.34) / 0.28) * Math.PI) * 0.16
        const leaving = item.gone === undefined ? 0 : Math.min(1, (clock - item.gone) / 0.42)
        const picked = index >= living - spend && item.gone === undefined ? 0.5 + Math.sin(clock * 4 + index) * 0.05 : 0
        return { x: base.x + x * (1 - lone) * s, y: (y + fall * fall * 9 + bounce + picked + leaving * leaving * 8) * s, z: base.z + z * s, yaw, size: s * (age <= 0 ? 0.0001 : 1 - leaving * 0.6), seed: 0.5 }
      })
      goods[resource].fill(hidden < 0.98 ? stands : [])
      if (resource === 'lumber') {
        rope.mesh.visible = out && living > 2 && !spend
        rope.mesh.position.set(base.x + 0.15 * s, base.y, base.z - 0.05 * s)
        rope.mesh.rotation.y = -0.38
        rope.mesh.scale.setScalar(s)
      }
    }
    const side = (layout.die / PX) * room
    dice.forEach(({ mesh }, index) => {
      const rest = at(layout.dice + (index ? 0.60 : -0.60) * layout.die * 1.12, index ? 20 : 13, side / 2)
      const face = showing(faces[index], index ? -0.42 : 0.30)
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
      } else if (news!.roll && !calm) mesh.position.y += Math.max(0, Math.sin(clock * 2.1 + index * 0.6)) * 0.12
    })
    if (toss && clock - toss.at >= toss.long) toss = undefined
    const bellSize = layout.bellSize * room
    bell.mesh.scale.setScalar(bellSize)
    bell.mesh.position.copy(at(layout.bell, 15, Math.abs(swing) * bellSize * 0.5))
    bell.mesh.rotation.set(0, 0, swing * 0.7 + (news.ring && !calm ? Math.sin(clock * 1.6) * 0.02 : 0))
    banners.forEach((banner) => {
      banner.lift.value += (banner.wish - banner.lift.value) * (1 - Math.exp(-dt * 6))
      const grow = 1 + banner.lift.value * 0.10
      banner.mesh.scale.set((layout.flags.width / PX) * grow, (layout.flags.height / PX) * grow, 1)
      banner.mesh.position.set(banner.mesh.userData.x ?? 0, banner.mesh.userData.y ?? 0, 0)
    })
  }

  let folded = 0
  let hidden = 1
  const follow = (dt: number, shown: number, reduced: boolean) => {
    const { width, height } = size
    const down = layout.lip + layout.floor + 24
    travel = ((down * depth + (layout.high + 170) * hidden) / PX)
    const lip = layout.lip + rise
    rig.read(shell, { width, height, lip, travel, back: onDeck(floor / PX) }, dt, reduced)
    const wanted = rig.floor()
    const ease = 1 - Math.exp(-dt * (reduced ? 40 : 13))
    rise += ((wanted ? Math.max(0, rig.ledge() - layout.lip) : 0) - rise) * ease
    clear += ((wanted ? 1 : 0) - clear) * ease
    if (clear < 0.002) clear = 0
    hidden += ((wanted ? 0 : 1 - shown) - hidden) * ease
    if (hidden < 0.002) hidden = 0
    floor += (Math.max(layout.floor, wanted ? wanted - rig.ledge() : 0) - floor) * ease
    const spread = rig.goods()
    for (const resource of RESOURCES) laidOut[resource].fill(spread[resource])
    people.follow(dt, rig.guest(), onDeck(floor / PX), reduced)
    people.arrange(rig.stills())
    people.bush((layout.right - width / 2) / PX, layout.phone || hidden > 0.98 ? 0 : 1)
    truck.mesh.visible = hidden < 0.98
    truck.set((layout.left - width / 2) / PX, (layout.right - width / 2) / PX, -onDeck(floor / PX))
  }

  const render = (renderer: THREE.WebGLRenderer, shown: number) => {
    const { width, height } = size
    const lip = layout.lip + rise
    camera.position.set(0, AWAY * SIN, AWAY * COS)
    camera.up.set(0, 1, 0)
    camera.lookAt(0, 0, 0)
    camera.updateMatrixWorld()
    const near = 40
    const k = near / AWAY / PX
    camera.projectionMatrix.makePerspective((-width / 2) * k, (width / 2) * k, (height - lip + travel * PX) * k, (travel * PX - lip) * k, near, 240)
    const top = (height - lip - layout.flags.top) / PX + travel + (1 - shown) * 8 + folded * 8.5
    flagGroup.position.set(0, top * COS, -top * SIN)
    flagGroup.visible = shown > 0.01
    const half = width / 2 / PX + 3
    sun.target.position.set(0, 0, -2)
    sun.position.copy(sun.target.position).addScaledVector(air.uSun.value, 60)
    const shadow = sun.shadow.camera
    shadow.left = -half; shadow.right = half; shadow.top = 20; shadow.bottom = -18; shadow.near = 10; shadow.far = 110
    shadow.updateProjectionMatrix()
    slice(camera, true)
    renderer.shadowMap.needsUpdate = true
    renderer.render(scene, camera)
    if (sun.shadow.map) {
      air.uShadowMap.value = sun.shadow.map.texture
      air.uShadowMatrix.value.copy(sun.shadow.matrix)
    }
  }

  document.fonts?.load('800 60px Besley').then(() => { for (const banner of banners) banner.drawn = ''; news?.flags.forEach((flag, seat) => draw(seat, flag)) }, () => undefined)

  return {
    fit, sync, step, follow, render, camera,
    clear: () => clear,
    layout: () => layout,
    sink: (value: number) => { sunk = value },
    fold: (value: number) => { folded = value },
    depth: () => depth * (layout.lip + layout.floor + 24),
    ring: () => { swingSpeed += 11 },
    toss: (next: [number, number], long: number) => {
      const random = seeded(`${next}-${clock}`)
      faces = next
      toss = long > 0.05 ? { at: clock, long, faces: next, spin: [0, 1].map(() => new THREE.Vector3(random() - 0.5, (random() - 0.5) * 0.5, random() - 0.5).normalize()) } : undefined
    },
    dispose: () => {
      things.dispose()
      rig.dispose()
      truck.dispose()
      people.dispose()
      goodsLook.surface.dispose(); goodsLook.depth.dispose()
      for (const item of solos) { item.mesh.geometry.dispose(); item.look.surface.dispose(); item.look.depth.dispose() }
      for (const banner of banners) { banner.geometry.dispose(); banner.texture.dispose(); banner.look.surface.dispose(); banner.look.depth.dispose() }
      line.geometry.dispose(); lineLook.surface.dispose(); lineLook.depth.dispose()
    },
  }
}
