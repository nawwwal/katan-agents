import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { PlayerColor, Resource } from '../game/types'
import { RESOURCES } from '../game/types'
import { WASH } from './homes'
import { paint, POOLS, type Air } from './light'
import { noise2, seeded } from './noise'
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
  vec3 v = normalize(cameraPosition);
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
    c *= mix(0.42, 1.34, smoothstep(0.30, 0.66, ridge)) * (0.80 + 0.40 * split);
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
uniform vec4 uEdge;
varying vec3 vLocal;
float hash(float x) { return fract(sin(x * 12.98) * 4375.5); }
float stud(vec2 d, float r, float px) { return 1.0 - smoothstep(r - px, r + px, length(d)); }
void main() {
  vec3 n = normalize(vNormalW);
  vec3 v = normalize(cameraPosition);
  bool front = n.z > 0.5;
  float rate = front ? 0.85 : 0.82;
  float down = front ? uEdge.y - vLocal.y : uEdge.z - vLocal.z;
  float px = fwidth(vLocal.x) * 0.75;
  float wander = (texture2D(uNoise, vec2(vLocal.x * 0.013, front ? 0.7 : 0.2)).r - 0.5) * 0.10;
  float across = down * rate + wander + (front ? 40.0 : 0.0);
  float plank = floor(across);
  float id = hash(plank);
  float cell = fract(across);
  float edge = min(cell, 1.0 - cell) / rate;
  float run = vLocal.x * 0.055 + id * 3.0;
  float butt = abs(fract(run) - 0.5) / 0.055;
  float piece = hash(plank + floor(run + 0.5) * 3.7);
  float grain = texture2D(uNoise, vec2(vLocal.x * 0.012 + piece, across * 0.34)).g;
  float fine = texture2D(uNoise, vec2(vLocal.x * 0.045 + piece * 2.0, across * 1.7)).g;
  float pore = texture2D(uNoise, vec2(vLocal.x * 0.16, across * 4.1 + piece)).g;
  vec2 q = front ? vLocal.xy : vLocal.xz;
  vec3 wide = texture2D(uNoise, q * 0.021).rgb;
  vec3 grit = texture2D(uNoise, q * 0.17).rgb;
  vec3 c = mix(vec3(0.165, 0.108, 0.064), vec3(0.305, 0.212, 0.132), smoothstep(0.08, 0.92, grain * 0.55 + piece * 0.45));
  c *= 0.86 + 0.28 * fine;
  c *= 0.90 + 0.20 * smoothstep(0.3, 0.6, pore);
  c = mix(c, vec3(dot(c, vec3(0.3, 0.55, 0.15))) * vec3(1.12, 1.06, 0.98), 0.20 + 0.34 * smoothstep(0.42, 0.68, wide.r));
  vec2 eye = vec2((fract(run * 1.7 + piece) - 0.5) / 0.0935, (cell - 0.35 - 0.3 * piece) / rate * 2.2);
  float knot = length(eye) * step(0.45, hash(plank * 1.7 + floor(run * 1.7 + piece)));
  c = knot > 0.0 ? mix(c, vec3(0.075, 0.040, 0.022), (1.0 - smoothstep(0.10, 0.34, knot)) * 0.85) : c;
  float fray = (grit.g - 0.5) * 0.07;
  float seam = min(edge + fray * 0.4, butt);
  c = mix(c, c * 1.32 + 0.018, smoothstep(0.05, 0.09, seam) * (1.0 - smoothstep(0.09, 0.19, seam + fray)) * 0.8);
  c *= mix(0.62, 1.0, smoothstep(0.0, 0.30, seam + (grit.r - 0.5) * 0.22));
  c *= mix(0.16, 1.0, smoothstep(0.018, 0.018 + px + 0.03, min(edge, butt)));
  float beam = (fract(run * 4.0 + 0.5) - 0.5) / 0.22;
  if (butt < 1.0) beam = abs(beam) - 0.30;
  vec2 head = vec2(beam, (min(cell, 1.0 - cell) - 0.22) / rate);
  float reach = length(head * vec2(0.34, 1.0));
  c *= 1.0 - 0.42 * (1.0 - smoothstep(0.03, 0.17, reach));
  float nail = stud(head, 0.072, px);
  c = mix(c, mix(vec3(0.085, 0.072, 0.066), vec3(0.32, 0.30, 0.28), smoothstep(0.03, -0.04, head.x - head.y)), nail);
  float cup = (cell - 0.5) * 0.16 + (piece - 0.5) * 0.09;
  n = normalize(n + (front ? vec3(0.0, -cup, 0.0) : vec3(0.0, 0.0, cup)) + vec3(0.0, (fine - 0.5) * 0.12, (fine - 0.5) * 0.12));
  float ao = front ? 0.78 : 1.0;
  float side = uEdge.x - abs(vLocal.x);
  float strap = front ? down : max(down, 0.0);
  float corner = side - uEdge.w + (front ? 0.0 : strap * 0.9);
  float plate = front ? max(strap - 0.30, corner) : max(strap - 0.24, -9.0);
  if (!front) plate = min(plate, max(corner, strap - uEdge.w * 0.62));
  else plate = min(strap - 0.30, corner);
  float shade = 1.0 - smoothstep(0.0, 0.16, plate);
  c *= 1.0 - 0.42 * shade * step(0.0, plate);
  float zinc = 1.0 - smoothstep(-px, px, plate);
  float glint = 0.0;
  if (zinc > 0.0) {
    vec2 flake = floor(q * 5.5 + (grit.rg - 0.5) * 3.0);
    float tone = hash(dot(flake, vec2(1.0, 17.3)));
    vec3 steel = vec3(0.180, 0.190, 0.197) * (0.86 + 0.24 * tone) * (0.86 + 0.28 * wide.g);
    steel = mix(steel, vec3(0.27, 0.275, 0.27), smoothstep(0.55, 0.85, grit.b) * 0.35);
    steel = mix(steel, vec3(0.200, 0.100, 0.046), smoothstep(0.60, 0.78, grit.r) * 0.5);
    steel = mix(steel, steel * 1.5, 1.0 - smoothstep(0.0, 0.07, abs(plate + 0.03)));
    vec2 rivet = vec2((fract(vLocal.x / 4.6 + 0.5) - 0.5) * 4.6, strap - (front ? 0.155 : 0.11));
    float bolt = length(rivet);
    if (corner < 0.0) for (int i = 0; i < 2; i++) bolt = min(bolt, length(vec2(side - uEdge.w * 0.72, strap - (front ? 0.72 + float(i) * 0.80 : 0.50 + float(i) * 9.0))) * 0.55);
    steel *= 1.0 - 0.5 * (1.0 - smoothstep(0.06, 0.13, bolt));
    steel = mix(steel, mix(vec3(0.13), vec3(0.42, 0.43, 0.43), smoothstep(0.05, -0.05, rivet.x - rivet.y)), 1.0 - smoothstep(0.065 - px, 0.065 + px, bolt));
    c = mix(c, steel, zinc);
    n = normalize(mix(n, normalize(vNormalW) + (vec3(tone, grit.gb) - 0.5) * 0.10, zinc));
    glint = zinc * (0.6 + 0.4 * tone);
  }
  vec3 lit = light(c, n, ao, 0.15, 0.0);
  if (glint > 0.0) lit += c * glint * (uSkyCol * 0.9 + uSunCol * 0.8 * castShadow(vWorld, n) * pow(max(dot(n, normalize(v + uSun)), 0.0), 9.0));
  gl_FragColor = vec4(develop(lit), 1.0);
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
  gl_FragColor = vec4(develop(light(c, normalize(vNormalW), 1.0, 0.6, 0.3)), 1.0);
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
const solid = (part: Part, [w, h, d, r]: [number, number, number, number], tone: Tone, spot: Spot, extra: Partial<Piece> = {}, worn = 1.4): Piece => {
  const back = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(spot[3], spot[4], spot[5])).setPosition(spot[0], spot[1], spot[2]).invert()
  const point = new THREE.Vector3()
  const shade = (x: number, y: number, z: number): Tone => {
    point.set(x, y, z).applyMatrix4(back)
    const out = Number(Math.abs(point.x) > w / 2 - r * 0.6) + Number(Math.abs(point.y) > h / 2 - r * 0.6) + Number(Math.abs(point.z) > d / 2 - r * 0.6)
    return out > 1 ? [tone[0] * worn + 0.02, tone[1] * worn + 0.02, tone[2] * worn + 0.02] : tone
  }
  return { ...made(part, chunk(w, h, d, r), tone, spot, extra), shade }
}
const slab = (part: Part, size: Tone, tone: Tone, spot: Spot, extra: Partial<Piece> = {}) => made(part, new THREE.BoxGeometry(...size), tone, spot, extra)
const rod = (part: Part, [top, bottom, height, sides]: [number, number, number, number], tone: Tone, spot: Spot, extra: Partial<Piece> = {}) => made(part, new THREE.CylinderGeometry(top, bottom, height, sides), tone, spot, extra)
const cord = (part: Part, points: Tone[], r: number, segments: number, tone: Tone, closed = false, sides = 3, extra: Partial<Piece> = {}) => made(part, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)), closed), segments, r, sides, closed), tone, [0, 0, 0], extra)
const spun = (part: Part, profile: Array<[number, number]>, sides: number, tone: Tone, spot: Spot = [0, 0, 0], extra: Partial<Piece> = {}) => made(part, new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), sides), tone, spot, extra)
const along = (x: number, y: number, z: number): Partial<Piece> => ({ joint: [x, y, z] })

const TWINE: Tone = [0.34, 0.235, 0.125]

export const sheaf = () => {
  const random = seeded('sheaf')
  const pieces: Piece[] = []
  const up = new THREE.Vector3(0, 1, 0)
  for (let stalk = 0; stalk < 30; stalk += 1) {
    const angle = stalk * 2.39996
    const far = Math.sqrt((stalk + 0.5) / 30)
    const x = Math.cos(angle)
    const z = Math.sin(angle)
    const high = 1.66 - far * far * 0.30 + random() * 0.20
    const neck = new THREE.Vector3(x * far * 0.80, high, z * far * 0.80)
    const lean = new THREE.Vector3(x * far * 0.95 + (random() - 0.5) * 0.3, 1.15 - far * 0.5, z * far * 0.95 + (random() - 0.5) * 0.3).normalize()
    const straw = 0.82 + random() * 0.36
    pieces.push(cord('straw', [[x * far * 0.50, 0.01, z * far * 0.50], [x * far * 0.29, 0.86, z * far * 0.29], [x * far * 0.42, 1.18, z * far * 0.42], [neck.x, neck.y, neck.z]], 0.032, 4, [0.44 * straw, 0.315 * straw, 0.125 * straw]))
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
  const middle = 0.55
  const [a, b, c] = [0.95, 0.52, 0.70]
  const bands = [-0.36, 0.34]
  const tufts = Array.from({ length: 44 }, (_, index) => {
    const y = 1 - ((index + 0.5) / 44) * 2
    const turn = index * 2.39996 + random() * 0.5
    const flat = Math.sqrt(1 - y * y)
    return { at: new THREE.Vector3(Math.cos(turn) * flat, y, Math.sin(turn) * flat), high: 0.15 + random() * 0.13 }
  })
  const pinch = (x: number) => 1 - bands.reduce((sum, band) => sum + 0.15 * Math.exp(-(((x - band) / 0.10) ** 2)), 0)
  const height = new Map<string, number>()
  const mark = (x: number, y: number, z: number) => `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`
  const body = weld(new THREE.IcosahedronGeometry(1, 6), (point) => {
    let lift = 0
    for (const tuft of tufts) lift = Math.max(lift, Math.sqrt(Math.max(0, 1 - point.distanceToSquared(tuft.at) / 0.125)) * tuft.high)
    const grown = 1 + lift - 0.11
    const tight = pinch(point.x * a)
    point.set(point.x * a * grown, middle + point.y * b * grown * tight, point.z * c * grown * tight)
    height.set(mark(Math.fround(point.x), Math.fround(point.y), Math.fround(point.z)), lift * tight)
  })
  const pieces: Piece[] = [{ geometry: body, ...as('wool'), shade: (x, y, z) => {
    const lit = 0.50 + 2.7 * Math.min(0.20, height.get(mark(x, y, z)) ?? 0.1)
    return [0.680 * lit, 0.615 * lit, 0.485 * lit]
  } }]
  for (const band of bands) {
    const loop = Array.from({ length: 12 }, (_, index): Tone => {
      const turn = (index / 12) * Math.PI * 2
      const r = Math.sqrt(1 - (band / a) ** 2) * 0.90 + 0.035
      return [band + Math.sin(turn * 2) * 0.02, middle + Math.sin(turn) * b * r, Math.cos(turn) * c * r]
    })
    pieces.push(cord('twine', loop, 0.043, 20, [0.27, 0.165, 0.078], true, 4))
  }
  pieces.push(cord('twine', [[0.34, 1.03, 0.02], [0.44, 1.16, 0.12], [0.52, 1.08, 0.22], [0.40, 1.03, 0.10]], 0.026, 6, TWINE), cord('twine', [[0.34, 1.03, 0.02], [0.24, 1.15, 0.12], [0.20, 1.07, 0.24], [0.32, 1.02, 0.12]], 0.026, 6, TWINE))
  for (let lock = 0; lock < 9; lock += 1) {
    const turn = lock * 0.70 + 0.2
    const x = Math.cos(turn) * a * 0.98
    const z = Math.sin(turn) * c * 1.02
    const y = 0.22 + random() * 0.5
    const curl = Array.from({ length: 6 }, (_, index): Tone => {
      const t = index / 5
      const spin = t * 7.2 + lock
      const wide = 0.135 * (1 - t * 0.72)
      return [x + Math.cos(turn) * t * 0.10 + Math.cos(spin) * wide * -Math.sin(turn), y - t * 0.07 + Math.sin(spin) * wide, z + Math.sin(turn) * t * 0.10 + Math.cos(spin) * wide * Math.cos(turn)]
    })
    pieces.push(cord('wool', curl, 0.046, 9, [0.66, 0.60, 0.475]))
  }
  return bind(pieces)
}

export const log = () => {
  const middle = 0.46
  const radius = (turn: number, z: number) => 0.435 * (1 + (noise2(Math.cos(turn) * 1.6 + 7, Math.sin(turn) * 1.6 + z * 0.5 + 9) - 0.5) * 0.11 + Math.sin(turn * 9 + z * 0.7) * 0.014)
  const face = (end: number) => sheet(22, 4, (u, v): Tone => {
    const turn = u * Math.PI * 2 * end
    const r = [0, 0.17, 0.30, 0.385, radius(turn, end)][Math.round(v * 4)]
    return [Math.cos(turn) * r, middle + Math.sin(turn) * r, 1.15 * end]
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
    { geometry: sheet(26, 4, (u, v): Tone => { const turn = u * Math.PI * 2; const z = 1.15 - v * 2.3; const r = radius(turn, z); return [Math.cos(turn) * r, middle + Math.sin(turn) * r, z] }), tone: [0.205, 0.138, 0.088], joint: [0, middle, 0], ...as('bark') },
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
  grain: [[-0.9, 0, -0.5, 0], [0.75, 0, -0.7, 1], [-0.05, 0, 0.35, 2], [1.45, 0, 0.35, 3], [-1.6, 0, 0.45, 4], [0.1, 0, -1.4, 5]],
  wool: [[-0.85, 0, -0.1, 0], [0.75, 0, -0.35, 2], [0, 0.9, -0.3, 4], [-0.1, 0, -1.4, 1], [1.5, 0, 0.6, 3], [-1.6, 0.0, -1.2, 5]],
  lumber: [[-1.0, 0, 0, 0], [0, 0, 0.08, 0.02], [1.0, 0, -0.05, -0.02], [-0.5, 0.82, 0, 0.01], [0.5, 0.82, 0.05, -0.02], [0, 1.64, 0, 0]],
  brick: [[-0.86, 0, 0, 0.03], [0.86, 0, 0.05, -0.04], [0, 0.62, 0, 0.24], [-0.86, 0, -1.0, 0], [0.86, 0, -1.0, 0.05], [0, 1.24, -0.1, -0.1]],
  ore: [[-0.8, 0, 0.1, 0], [0.7, 0, 0.0, 2.1], [0, 0.72, -0.15, 4], [-0.1, 0, -1.15, 1], [1.55, 0, -0.9, 3], [-1.6, 0, -0.8, 5]],
}
const ORDER: Resource[] = ['grain', 'wool', 'lumber', 'brick', 'ore']

const pip = (x: number, y: number, z: number, axis: 'x' | 'y' | 'z'): Piece => ({ geometry: placed(new THREE.CylinderGeometry(0.115, 0.115, 0.03, 14), x, y, z, axis === 'z' ? Math.PI / 2 : 0, 0, axis === 'x' ? Math.PI / 2 : 0), tone: [0.05, 0.10, 0.12], ...as('bone') })
const spots: Record<number, Array<[number, number]>> = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]] }
const die = () => {
  const k = 0.27
  const e = 0.503
  const faces: Array<[number, (a: number, b: number) => [number, number, number], 'x' | 'y' | 'z']> = [
    [1, (a, b) => [a, e, b], 'y'], [6, (a, b) => [a, -e, b], 'y'], [3, (a, b) => [e, a, b], 'x'], [4, (a, b) => [-e, a, b], 'x'], [2, (a, b) => [a, b, e], 'z'], [5, (a, b) => [a, b, -e], 'z'],
  ]
  return bind([{ geometry: chunk(1, 1, 1, 0.14, 2), tone: [0.74, 0.72, 0.64], ...as('bone') }, ...faces.flatMap(([value, at, axis]) => spots[value].map(([a, b]) => pip(...at(a * k, b * k), axis)))])
}
const UP: Record<number, THREE.Vector3> = { 1: new THREE.Vector3(0, 1, 0), 6: new THREE.Vector3(0, -1, 0), 3: new THREE.Vector3(1, 0, 0), 4: new THREE.Vector3(-1, 0, 0), 2: new THREE.Vector3(0, 0, 1), 5: new THREE.Vector3(0, 0, -1) }
const showing = (value: number, yaw: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw).multiply(new THREE.Quaternion().setFromUnitVectors(UP[value], new THREE.Vector3(0, 1, 0)))

const BRASS: Tone = [0.700, 0.425, 0.120]
const OAK: Tone = [0.250, 0.158, 0.088]
const IRON: Tone = [0.070, 0.070, 0.072]
const STEEL: Tone = [0.330, 0.340, 0.345]
const PALE: Tone = [0.660, 0.630, 0.550]

const bellShape = () => {
  const groove = (y: number) => [-0.115, -0.205, -0.865, -0.985].some((line) => Math.abs(y - line) < 0.012)
  const cast = (_x: number, y: number): Tone => { const k = groove(y) ? 0.42 : 1; return [BRASS[0] * k, BRASS[1] * k, BRASS[2] * k] }
  return bind([
    spun('brass', [[0.665, -1.215], [0.715, -1.228], [0.752, -1.205], [0.755, -1.170], [0.700, -1.115], [0.625, -1.045], [0.572, -0.985], [0.590, -0.960], [0.575, -0.915], [0.540, -0.895], [0.512, -0.865], [0.470, -0.760], [0.435, -0.620], [0.412, -0.460], [0.398, -0.320], [0.388, -0.225], [0.372, -0.205], [0.392, -0.180], [0.385, -0.145], [0.345, -0.115], [0.300, -0.066], [0.220, -0.026], [0.120, -0.008], [0, 0]], 30, BRASS, [0, 0, 0], { shade: cast }),
    spun('brass', [[0, -0.12], [0.24, -0.16], [0.33, -0.40], [0.38, -0.72], [0.47, -0.94], [0.58, -1.10], [0.665, -1.215]], 24, [0.11, 0.062, 0.022], [0, 0, 0], { shade: (_x, y) => { const k = 0.35 + 0.9 * Math.max(0, -y - 0.75); return [BRASS[0] * k * 0.5, BRASS[1] * k * 0.42, BRASS[2] * k * 0.34] } }),
    made('brass', new THREE.TorusGeometry(0.105, 0.040, 7, 14), BRASS, [0, 0.085, 0]),
    rod('brass', [0.10, 0.17, 0.07, 14], BRASS, [0, 0.015, 0]),
    rod('iron', [0.030, 0.036, 1.02, 6], IRON, [0, -0.70, 0]),
    made('iron', new THREE.SphereGeometry(0.135, 12, 8), [0.10, 0.092, 0.085], [0, -1.235, 0]),
    rod('iron', [0.045, 0.030, 0.13, 8], IRON, [0, -1.40, 0]),
    cord('twine', [[0, -1.42, 0], [0.012, -1.62, 0.01], [-0.012, -1.84, 0], [0, -2.02, 0]], 0.040, 8, [0.56, 0.50, 0.38], false, 6),
    made('twine', new THREE.SphereGeometry(0.085, 8, 6), [0.56, 0.50, 0.38], [0, -2.02, 0]),
    rod('twine', [0.05, 0.085, 0.16, 8], [0.50, 0.44, 0.33], [0, -2.14, 0]),
  ])
}
const bellPost = () => {
  const bolt = (x: number, y: number, z: number): Piece[] => [rod('steel', [0.062, 0.062, 0.018, 10], STEEL, [x, y, z, Math.PI / 2]), rod('steel', [0.040, 0.044, 0.045, 6], STEEL, [x, y, z + 0.028, Math.PI / 2])]
  return bind([
    solid('wood', [0.25, 3.04, 0.25, 0.035], OAK, [0.95, 1.52, 0], along(0, 1, 0)),
    solid('wood', [0.31, 0.09, 0.31, 0.030], OAK, [0.95, 3.075, 0], along(1, 0, 0)),
    solid('wood', [1.42, 0.21, 0.20, 0.030], OAK, [0.36, 2.88, 0], along(1, 0, 0)),
    solid('iron', [0.44, 0.10, 0.44, 0.02], IRON, [0.95, 0.05, 0]),
    slab('iron', [0.56, 0.13, 0.028], IRON, [0.72, 2.88, 0.128]),
    slab('iron', [0.13, 0.62, 0.028], IRON, [0.95, 2.72, 0.140]),
    slab('iron', [0.15, 0.27, 0.27], IRON, [-0.05, 2.88, 0]),
    cord('iron', [[0.84, 2.06, 0], [0.72, 2.12, 0], [0.48, 2.36, 0], [0.38, 2.62, 0], [0.38, 2.79, 0]], 0.042, 10, IRON, false, 5),
    made('iron', new THREE.TorusGeometry(0.060, 0.024, 5, 10), IRON, [0.735, 2.045, 0]),
    ...bolt(0.52, 2.88, 0.144), ...bolt(0.95, 2.88, 0.156), ...bolt(0.95, 2.50, 0.156), ...bolt(-0.05, 2.88, 0.137),
    ...bolt(0.95, 0.30, 0.126),
  ])
}

const CLAY: Tone = [0.330, 0.122, 0.064]
const roof = (w: number, d: number, h: number, y: number, x: number, rows: number, tone: Tone, wall: Partial<Piece>): Piece[] => {
  const half = d / 2 + 0.14
  const slope = Math.atan2(h, half)
  const long = Math.hypot(h, half)
  const shape = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, h * (d / 2 / half) + 0.02)])
  const end = new THREE.ExtrudeGeometry(shape, { depth: w - 0.02, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-w / 2 + 0.01, 0, 0)
  const pieces: Piece[] = [made('lime', end, [1, 1, 1], [x, y, 0], wall)]
  for (const side of [-1, 1]) {
    for (let row = 0; row < rows; row += 1) {
      const t = (row + 0.5) / rows
      pieces.push(slab('tile', [w + 0.22, 0.048, (long / rows) * 1.22], [tone[0] * (0.86 + 0.28 * t), tone[1] * (0.86 + 0.28 * t), tone[2] * (0.86 + 0.28 * t)], [x, y + h * t + 0.035, side * half * (1 - t), side * (slope - 0.075)], { joint: [row, 0, 0] }))
    }
    for (const edge of [-1, 1]) pieces.push(slab('lime', [0.035, 0.085, long], PALE, [x + edge * (w / 2 + 0.105), y + h / 2 - 0.02, side * half / 2, side * slope]))
  }
  pieces.push(rod('tile', [0.070, 0.070, w + 0.24, 8], tone, [x, y + h + 0.025, 0, 0, 0, Math.PI / 2], { joint: [rows, 0, 0] }))
  return pieces
}
const pane = (x: number, y: number, z: number, w: number, h: number, trim: Tone = PALE): Piece[] => [
  slab('lime', [w + 0.12, h + 0.12, 0.05], trim, [x, y, z]),
  slab('glass', [w, h, 0.02], [0.1, 0.12, 0.14], [x, y, z + 0.022], { joint: [x, y, 0] }),
  slab('lime', [0.028, h, 0.02], trim, [x, y, z + 0.034]), slab('lime', [w, 0.028, 0.02], trim, [x, y, z + 0.034]),
  slab('stone', [w + 0.20, 0.05, 0.11], [0.36, 0.34, 0.30], [x, y - h / 2 - 0.075, z + 0.035]),
]
const stack = (x: number, y: number, z: number, h: number): Piece[] => [
  solid('clay', [0.30, h, 0.28, 0.02], CLAY, [x, y + h / 2, z]), solid('clay', [0.37, 0.09, 0.35, 0.02], CLAY, [x, y + h - 0.05, z]),
  rod('clay', [0.075, 0.095, 0.17, 10], [0.42, 0.18, 0.095], [x, y + h + 0.08, z]), rod('rubber', [0.055, 0.055, 0.012, 8], [0.015, 0.013, 0.012], [x, y + h + 0.166, z]),
]
const houseToy = () => bind([
  solid('lime', [2.0, 1.1, 1.2, 0.03], [1, 1, 1], [0, 0.55, 0], { slot: 'tint' }, 1.04),
  solid('stone', [2.07, 0.20, 1.27, 0.03], [0.32, 0.30, 0.26], [0, 0.10, 0]),
  ...roof(2.0, 1.2, 0.86, 1.06, 0, 6, CLAY, { slot: 'tint' }),
  ...stack(0.62, 1.42, -0.06, 0.66),
  ...pane(-0.60, 0.68, 0.605, 0.36, 0.38), ...pane(0.60, 0.68, 0.605, 0.36, 0.38),
  slab('lime', [0.46, 0.80, 0.05], PALE, [0, 0.42, 0.61]), slab('enamel', [0.34, 0.72, 0.03], [0.92, 0.92, 0.92], [0, 0.39, 0.632], { slot: 'tint' }),
  slab('glass', [0.20, 0.13, 0.012], [0.1, 0.12, 0.14], [0, 0.62, 0.649], { joint: [0, 0.62, 0] }), made('brass', new THREE.SphereGeometry(0.026, 6, 5), BRASS, [0.11, 0.38, 0.656]),
  solid('stone', [0.60, 0.08, 0.26, 0.02], [0.38, 0.355, 0.31], [0, 0.04, 0.74]),
  slab('tile', [0.62, 0.035, 0.28], CLAY, [0, 0.905, 0.72, 0.36], { joint: [2, 0, 0] }), slab('wood', [0.035, 0.035, 0.24], OAK, [-0.25, 0.83, 0.70, 0.7], along(0, 0, 1)), slab('wood', [0.035, 0.035, 0.24], OAK, [0.25, 0.83, 0.70, 0.7], along(0, 0, 1)),
])
const townToy = () => {
  const x = -0.78
  const z = -0.1
  const dark: Tone = [0.105, 0.112, 0.122]
  const spire = [0, 1, 2, 3].map((row): Piece => {
    const wide = 0.62 * (1 - row * 0.245)
    return made('tile', new THREE.CylinderGeometry(row === 3 ? 0.012 : 0.62 * (1 - (row + 1) * 0.245) + 0.035, wide, 0.245, 4), [dark[0] * (0.9 + row * 0.12), dark[1] * (0.9 + row * 0.12), dark[2] * (0.9 + row * 0.12)], [x, 2.42 + row * 0.225, z, 0, Math.PI / 4], { joint: [row, 0, 0] })
  })
  const quoins = [-1, 1].flatMap((side) => Array.from({ length: 6 }, (_, row) => slab('stone', [row % 2 ? 0.13 : 0.20, 0.15, row % 2 ? 0.20 : 0.13], [0.40, 0.375, 0.325], [x + side * (row % 2 ? 0.313 : 0.278), 0.32 + row * 0.35, z + (row % 2 ? 0.278 : 0.313)])))
  return bind([
    solid('lime', [0.72, 2.3, 0.72, 0.03], [0.66, 0.635, 0.565], [x, 1.15, z], {}, 1.05),
    solid('stone', [0.80, 0.18, 0.80, 0.03], [0.32, 0.30, 0.26], [x, 0.09, z]), solid('stone', [0.84, 0.09, 0.84, 0.025], [0.40, 0.375, 0.325], [x, 2.31, z]),
    ...quoins, ...spire,
    made('brass', new THREE.SphereGeometry(0.048, 8, 6), BRASS, [x, 3.33, z]), rod('brass', [0.010, 0.016, 0.24, 5], BRASS, [x, 3.44, z]),
    rod('lime', [0.215, 0.215, 0.05, 20], [0.10, 0.10, 0.105], [x, 1.88, z + 0.362, Math.PI / 2]), rod('bone', [0.180, 0.180, 0.03, 20], [0.72, 0.70, 0.62], [x, 1.88, z + 0.380, Math.PI / 2]),
    slab('iron', [0.022, 0.135, 0.012], [0.03, 0.03, 0.035], [x, 1.935, z + 0.400]), slab('iron', [0.105, 0.022, 0.012], [0.03, 0.03, 0.035], [x + 0.045, 1.88, z + 0.400]),
    ...pane(x, 1.12, z + 0.365, 0.20, 0.40),
    solid('lime', [1.5, 0.95, 1.1, 0.03], [1, 1, 1], [0.38, 0.475, 0], { slot: 'tint' }, 1.04), solid('stone', [1.56, 0.17, 1.17, 0.03], [0.32, 0.30, 0.26], [0.38, 0.085, 0]),
    ...roof(1.5, 1.1, 0.78, 0.92, 0.38, 5, dark, { slot: 'tint' }),
    ...pane(-0.03, 0.56, 0.555, 0.26, 0.40), ...pane(0.86, 0.56, 0.555, 0.26, 0.40),
    slab('lime', [0.42, 0.72, 0.05], PALE, [0.415, 0.38, 0.56]), slab('enamel', [0.32, 0.65, 0.03], [0.92, 0.92, 0.92], [0.415, 0.35, 0.582], { slot: 'tint' }), slab('iron', [0.014, 0.62, 0.01], IRON, [0.415, 0.35, 0.600]),
    solid('stone', [0.56, 0.08, 0.24, 0.02], [0.38, 0.355, 0.31], [0.415, 0.04, 0.68]),
    ...stack(0.86, 1.36, -0.12, 0.42),
  ])
}
export const roadToy = () => {
  const yellow: Tone = [0.640, 0.335, 0.022]
  const dark: Tone = [0.050, 0.052, 0.056]
  const black: Tone = [0.030, 0.029, 0.028]
  const flat = Math.PI / 2
  const wheel = (x: number): Piece[] => [
    spun('rubber', [[0.26, -0.15], [0.42, -0.155], [0.475, -0.10], [0.485, 0], [0.475, 0.10], [0.42, 0.155], [0.26, 0.15]], 18, black, [x, 0.48, -0.86, 0, 0, flat]),
    rod('enamel', [0.27, 0.27, 0.24, 14], yellow, [x, 0.48, -0.86, 0, 0, flat]), rod('iron', [0.10, 0.10, 0.31, 8], dark, [x, 0.48, -0.86, 0, 0, flat]),
  ]
  return bind([
    spun('steel', [[0.40, -0.60], [0.53, -0.60], [0.56, -0.575], [0.56, 0.575], [0.53, 0.60], [0.40, 0.60]], 26, [0.36, 0.365, 0.365], [0, 0.56, 0.62, 0, 0, flat]),
    rod('iron', [0.41, 0.41, 1.10, 20], dark, [0, 0.56, 0.62, 0, 0, flat]), rod('steel', [0.11, 0.11, 1.34, 10], STEEL, [0, 0.56, 0.62, 0, 0, flat]),
    ...[-1, 1].flatMap((side): Piece[] => [
      solid('enamel', [0.07, 0.17, 1.16, 0.018], yellow, [side * 0.675, 0.60, 0.42]), solid('enamel', [0.07, 0.36, 0.20, 0.018], yellow, [side * 0.675, 0.74, -0.08]),
      rod('iron', [0.032, 0.032, 0.98, 6], dark, [side * 0.38, 1.60, -1.10]), rod('iron', [0.032, 0.032, 0.98, 6], dark, [side * 0.38, 1.60, -0.34]),
      rod('bone', [0.062, 0.062, 0.05, 10], [0.80, 0.74, 0.56], [side * 0.26, 0.93, 0.115, flat]),
      ...wheel(side * 0.46),
    ]),
    solid('enamel', [1.42, 0.13, 0.10, 0.02], yellow, [0, 0.60, 1.23]), solid('enamel', [1.42, 0.14, 0.12, 0.02], yellow, [0, 0.94, -0.06]),
    slab('iron', [1.18, 0.09, 0.04], dark, [0, 1.13, 0.50, 0.5]),
    solid('iron', [0.62, 0.30, 1.30, 0.03], dark, [0, 0.60, -0.68]),
    solid('enamel', [0.80, 0.46, 0.56, 0.075], yellow, [0, 0.94, -0.20]), solid('enamel', [0.86, 0.30, 0.68, 0.06], yellow, [0, 0.92, -0.90]),
    ...[0, 1, 2, 3].map((row) => slab('iron', [0.40, 0.030, 0.02], [0.02, 0.02, 0.022], [0, 0.82 + row * 0.068, 0.085])),
    solid('rubber', [0.42, 0.10, 0.38, 0.035], black, [0, 1.13, -0.86]), solid('rubber', [0.42, 0.40, 0.09, 0.035], black, [0, 1.34, -1.06, -0.14]),
    rod('iron', [0.022, 0.022, 0.40, 6], dark, [0, 1.28, -0.47, -0.5]), made('rubber', new THREE.TorusGeometry(0.135, 0.022, 5, 14), black, [0, 1.46, -0.57, flat - 0.5]),
    rod('steel', [0.042, 0.042, 0.52, 8], STEEL, [0.28, 1.38, -0.02]), rod('iron', [0.060, 0.060, 0.22, 8], dark, [0.28, 1.28, -0.02]), slab('iron', [0.10, 0.014, 0.10], dark, [0.28, 1.655, -0.03, 0.4]),
    solid('enamel', [0.94, 0.085, 1.00, 0.035], yellow, [0, 2.12, -0.72]), rod('enamel', [0.055, 0.065, 0.10, 10], [0.80, 0.24, 0.015], [0.28, 2.20, -0.42]),
  ])
}
const parcelToy = () => {
  const yaw = 0.2
  const turned = (x: number, z: number): [number, number] => [x * Math.cos(yaw) + z * Math.sin(yaw), -x * Math.sin(yaw) + z * Math.cos(yaw)]
  const on = (x: number, y: number, z: number, spin = 0): Spot => { const [a, b] = turned(x, z); return [a, y, b, 0, yaw + spin, 0] }
  const string: Tone = [0.60, 0.53, 0.40]
  const kraft: Tone = [0.330, 0.205, 0.108]
  const around = (points: Tone[]) => points.map(([x, y, z]): Tone => { const [a, b] = turned(x, z); return [a, y, b] })
  const wrap = (path: Tone[]): Piece[] => path.map((from, index) => {
    const to = path[(index + 1) % path.length]
    return cord('twine', around([from, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], to]), 0.028, 2, string, false, 4)
  })
  const flap = (side: number): Piece[] => [
    slab('paper', [0.012, 0.36, 1.02], [0.365, 0.230, 0.122], on(side * 0.856, 0.66, 0)),
    made('paper', new THREE.CircleGeometry(0.56, 3), [0.400, 0.255, 0.138], (() => { const [a, b] = turned(side * 0.868, 0); return [a, 0.30, b, 0, yaw + side * Math.PI / 2, 0] as Spot })()),
  ]
  const loop = (side: number) => cord('twine', around([[-0.22, 0.94, 0.02], [-0.22 + side * 0.16, 1.07, 0.14], [-0.22 + side * 0.32, 1.03, 0.12], [-0.22 + side * 0.24, 0.95, 0.02], [-0.22, 0.95, 0.02]]), 0.028, 10, string, false, 4)
  const tail = (side: number) => cord('twine', around([[-0.22, 0.95, 0.02], [-0.22 + side * 0.10, 0.96, 0.20], [-0.22 + side * 0.20, 0.925, 0.36]]), 0.026, 5, string, false, 4)
  const teeth = Array.from({ length: 7 }, (_, index) => [-0.147 + index * 0.049]).flat()
  return bind([
    solid('paper', [1.7, 0.9, 1.2, 0.045], kraft, on(0, 0.45, 0), {}, 1.35),
    ...flap(1), ...flap(-1),
    ...wrap([[-0.22, 0.918, -0.618], [-0.22, 0.918, 0.618], [-0.22, 0.0, 0.618], [-0.22, 0.0, -0.618]]),
    ...wrap([[-0.875, 0.918, 0.02], [0.875, 0.918, 0.02], [0.875, 0.0, 0.02], [-0.875, 0.0, 0.02]]),
    made('twine', new THREE.SphereGeometry(0.062, 7, 5), string, on(-0.22, 0.95, 0.02)), loop(1), loop(-1), tail(1), tail(-1),
    slab('paper', [0.36, 0.012, 0.42], [0.74, 0.71, 0.62], on(0.58, 0.906, -0.31)),
    ...teeth.flatMap((t) => [-1, 1].map((side) => slab('paper', [0.026, 0.014, 0.026], [0.74, 0.71, 0.62], on(0.58 + t, 0.906, -0.31 + side * 0.215)))),
    slab('enamel', [0.27, 0.012, 0.33], [0.50, 0.050, 0.040], on(0.58, 0.914, -0.31)), slab('paper', [0.13, 0.010, 0.17], [0.74, 0.56, 0.48], on(0.58, 0.921, -0.33)),
    slab('paper', [0.66, 0.012, 0.36], [0.70, 0.665, 0.565], on(0.32, 0.906, 0.34, 0.05)),
    ...[0.24, 0.33, 0.42].map((z, index) => slab('paper', [index === 2 ? 0.30 : 0.50, 0.010, 0.026], [0.075, 0.085, 0.125], on(index === 2 ? 0.22 : 0.32, 0.914, z, 0.05))),
    ...[0.05, 0.10, 0.15].map((x) => slab('paper', [0.016, 0.010, 0.30], [0.10, 0.10, 0.12], on(0.28 + x, 0.906, -0.30, 0.18))),
  ])
}
const slateToy = () => {
  const tilt = -0.42
  const rise = 0.87
  const on = (x: number, up: number, out: number, spin = 0): Spot => [x, rise + up * Math.cos(tilt) - out * Math.sin(tilt), up * Math.sin(tilt) + out * Math.cos(tilt), tilt, 0, spin]
  const pine: Tone = [0.400, 0.262, 0.138]
  const white: Tone = [0.74, 0.74, 0.69]
  const arrow = (up: number, way: number): Piece[] => [
    slab('chalk', [0.92, 0.062, 0.008], white, on(0, up, 0.045), along(1, 0, 0)),
    ...[-1, 1].map((side) => slab('chalk', [0.27, 0.062, 0.008], white, on(way * 0.36, up + side * 0.082, 0.045, -way * side * 0.70), along(1, 0, 0))),
  ]
  return bind([
    slab('slate', [1.76, 1.26, 0.05], [0.050, 0.060, 0.063], on(0, 0, 0.01)),
    ...[-1, 1].flatMap((side): Piece[] => [
      solid('wood', [2.04, 0.15, 0.13, 0.022], pine, on(0, side * 0.68, 0), { joint: [1, 0, 0] }, 1.35), solid('wood', [0.15, 1.24, 0.12, 0.022], pine, on(side * 0.94, 0, 0), { joint: [0, 0.91, -0.41] }, 1.35),
      ...[-1, 1].map((edge) => rod('brass', [0.026, 0.026, 0.016, 7], BRASS, (() => { const spot = on(side * 0.94, edge * 0.68, 0.070); return [spot[0], spot[1], spot[2], tilt + Math.PI / 2] as Spot })())),
    ]),
    ...arrow(0.24, 1), ...arrow(-0.20, -1),
    solid('wood', [0.10, 1.50, 0.07, 0.015], pine, [0, 0.72, -0.62, 0.30], along(0, 1, 0)),
    solid('wood', [1.30, 0.06, 0.20, 0.015], pine, [0, 0.12, 0.42], along(1, 0, 0)),
    rod('chalk', [0.045, 0.045, 0.34, 8], white, [-0.26, 0.195, 0.43, 0, 0.12, Math.PI / 2]), rod('chalk', [0.042, 0.042, 0.19, 8], [0.72, 0.42, 0.30], [0.12, 0.192, 0.45, 0, -0.35, Math.PI / 2]),
    solid('wood', [0.32, 0.10, 0.12, 0.02], OAK, [0.44, 0.20, 0.42, 0, 0.10], along(1, 0, 0)), slab('wool', [0.30, 0.05, 0.11], [0.34, 0.33, 0.31], [0.44, 0.172, 0.425, 0, 0.10]),
  ])
}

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
    uHush: { value: 0 },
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

  const edge = { value: new THREE.Vector4(36, 0, 0, 3) }
  const deckLook = paint({ air, vertex: DECK_VERTEX, fragment: DECK_FRAGMENT, uniforms: { uEdge: edge } })
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), deckLook.surface)
  deck.customDepthMaterial = deckLook.depth
  deck.castShadow = true
  scene.add(deck)

  const things = createThings(air)
  scene.add(things.group)
  const goodsLook = paint({ air, vertex: GOODS_VERTEX, fragment: CRAFT_FRAGMENT, uniforms: { uPaint: { value: new THREE.Color(1, 1, 1) } }, side: THREE.DoubleSide })
  const goods: Record<Resource, ReturnType<typeof things.crowd>> = { grain: things.crowd(sheaf(), 8), wool: things.crowd(fleece(), 8), lumber: things.crowd(log(), 8), brick: things.crowd(brick(), 8), ore: things.crowd(rock(), 8) }
  const laidOut: Record<Resource, ReturnType<typeof things.crowd>> = { grain: things.crowd(sheaf(), 40), wool: things.crowd(fleece(), 40), lumber: things.crowd(log(), 40), brick: things.crowd(brick(), 40), ore: things.crowd(rock(), 40) }
  for (const { mesh } of [...Object.values(goods), ...Object.values(laidOut)]) { mesh.material = goodsLook.surface; mesh.customDepthMaterial = goodsLook.depth }
  const rig = createRig(air, { sin: SIN, cos: COS }, PX)
  scene.add(rig.mesh)
  let clear = 0
  let rise = 0
  let floor = 0
  let travel = 0
  const shine = { value: 0 }
  const solo = (geometry: THREE.BufferGeometry) => {
    const paintColour = { value: new THREE.Color(...WASH.coral) }
    const look = paint({ air, vertex: SOLO_VERTEX, fragment: CRAFT_FRAGMENT, uniforms: { uPaint: paintColour }, side: THREE.DoubleSide })
    const mesh = new THREE.Mesh(geometry, look.surface)
    mesh.customDepthMaterial = look.depth
    mesh.castShadow = true
    scene.add(mesh)
    return { mesh, paintColour, look }
  }
  const dice = [solo(die()), solo(die())]
  const bell = solo(bellShape())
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
  const lineLook = new THREE.MeshBasicMaterial({ color: 0x9d8a66 })
  const line = new THREE.Mesh(new THREE.BufferGeometry(), lineLook)
  line.frustumCulled = false
  flagGroup.add(line)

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
    context.fillText(layout.phone ? `${flag.cards} in hand` : `${flag.cards} in hand${flag.secrets ? `, ${flag.secrets} ${flag.secrets === 1 ? 'card' : 'cards'}` : ''}`, 34, layout.phone ? 164 : 156, 380)
    if (flag.note) context.fillText(layout.phone ? flag.note.replace('longest ', '').replace('largest ', '') : flag.note, 34, layout.phone ? 226 : 208, 380)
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
    line.geometry.dispose()
    line.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 60, 0.055, 5)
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
    edge.value.set(width / 2 / PX, under, 0, layout.phone ? 1.4 : 3.4)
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
      goodsLook.surface.dispose(); goodsLook.depth.dispose()
      deck.geometry.dispose(); deckLook.surface.dispose(); deckLook.depth.dispose()
      for (const item of [...dice, bell, post, ...toys]) { item.mesh.geometry.dispose(); item.look.surface.dispose(); item.look.depth.dispose() }
      for (const banner of banners) { banner.geometry.dispose(); banner.texture.dispose(); banner.look.surface.dispose(); banner.look.depth.dispose() }
      line.geometry.dispose(); lineLook.dispose()
    },
  }
}
