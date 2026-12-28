import * as THREE from 'three'
import type { PlayerColor } from '../game/types'
import { paint, type Air } from './light'
import { DRAWN, swatch } from './drawn'
import { barn, church, hall, longCottage, smallCottage, VARIANTS } from './masonry'
import book from './scans.json'
import { SHELF } from './scans'

export type HomeKind = 'long' | 'small' | 'barn' | 'hall' | 'church'

export type Home = {
  kind: HomeKind
  vertexId: string
  playerId: string
  color: PlayerColor
  x: number
  y: number
  z: number
  yaw: number
  scale: number
  seed: number
  pivot: { x: number; z: number }
  variant?: number
}

export const FOOTPRINT: Record<HomeKind, { length: number; width: number }> = {
  long: { length: 11.6, width: 6 },
  small: { length: 8.6, width: 5.2 },
  barn: { length: 10.5, width: 5.4 },
  hall: { length: 17, width: 7.8 },
  church: { length: 5, width: 5 },
}

export const WASH: Record<PlayerColor, [number, number, number]> = {
  coral: [0.88, 0.095, 0.120],
  blue: [0.070, 0.270, 0.760],
  amber: [1.000, 0.434, 0.000],
  ivory: [0.88, 0.875, 0.84],
}

const LIME: Record<PlayerColor, [number, number, number]> = {
  coral: [0.610, 0.100, 0.090],
  blue: [0.120, 0.315, 0.700],
  amber: [0.880, 0.470, 0.070],
  ivory: [0.880, 0.860, 0.800],
}

export const TRIM: Record<PlayerColor, [number, number, number]> = {
  coral: [0.90, 0.88, 0.84],
  blue: [0.90, 0.91, 0.92],
  amber: [0.90, 0.88, 0.82],
  ivory: [0.33, 0.41, 0.36],
}

const OAK: [number, number, number] = [0.460, 0.290, 0.150]
const SHEER: Partial<Record<HomeKind, number[]>> = { long: [2], small: [2], barn: [0] }

export type HeightAt = (x: number, z: number) => number

const HOME_VERTEX = `
attribute float aPart;
attribute vec2 aCoord;
attribute float aShade;
attribute vec4 aPane;
attribute vec4 aSpot;
attribute vec4 aHome;
attribute vec3 aWash;
attribute vec3 aTrim;
attribute vec4 aSign;
attribute float aBorn;
varying vec3 vLocal;
varying vec2 vCoord;
varying float vPart;
varying float vAo;
varying float vSeed;
varying vec3 vWash;
varying vec3 vTrim;
varying float vRaise;
varying vec4 vPane;
varying vec3 vSign;
varying float vScheme;
void main() {
  float c = cos(aSpot.w), s = sin(aSpot.w);
  float size = aHome.z * (1.0 + uRise * 0.92);
  vec2 base = aHome.xy + (aSpot.xz - aHome.xy) * (1.0 + uRise * 0.40);
  float grown = aBorn < 0.0 ? 1.0 : clamp((uTime - aBorn) / 2.6, 0.0, 1.0);
  grown = 1.0 - pow(1.0 - grown, 3.0);
  vec3 p = position;
  float lid = aPart > 0.5 && aPart < 1.5 || aPart > 8.5 && aPart < 9.5 || aPart > 10.5 && aPart < 13.5 || aPart > 19.5 && aPart < 20.5 ? 1.0 : 0.0;
  p.y += uRise * (0.62 * clamp(p.y, 0.0, 3.0) - 0.22 * max(p.y - 3.4, 0.0) * step(p.y, 8.5));
  p.xz *= 1.0 - 0.13 * uRise * lid;
  p.y = p.y < 0.0 ? p.y : p.y * grown - (1.0 - grown) * 0.6;
  vec3 local = p * size;
  vWorld = vec3(base.x + local.x * c + local.z * s, aSpot.y + local.y, base.y - local.x * s + local.z * c);
  vNormalW = vec3(normal.x * c + normal.z * s, normal.y, -normal.x * s + normal.z * c);
  vLocal = position;
  vCoord = aCoord;
  vPane = aPane;
  vPart = aPart;
  vAo = aShade;
  vSeed = aHome.w;
  vWash = aWash;
  vTrim = aTrim;
  vSign = aSign.rgb;
  vScheme = aSign.a;
  vRaise = grown;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`

const mean = (name: 'thatch' | 'plaster' | 'flint') => book.surfaces[name].meanAlbedoLinear
const luma = ([r, g, b]: number[]) => (r * 0.2126 + g * 0.7152 + b * 0.0722).toFixed(4)
const metres = (name: 'thatch' | 'plaster' | 'flint') => book.surfaces[name].sizeMetres.toFixed(3)

const STONES = `
vec3 drawnStones(vec2 q, vec3 tone) {
  vec2 p = q * vec2(2.7, 3.4);
  vec2 i = floor(p);
  float one = 9.0, two = 9.0, id = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
    vec2 g = i + vec2(x, y);
    vec2 h = fract(sin(vec2(dot(g, vec2(127.1, 311.7)), dot(g, vec2(269.5, 183.3)))) * 43758.5453);
    float d = length(g + 0.15 + h * 0.7 - p);
    if (d < one) { two = one; one = d; id = h.x; } else two = min(two, d);
  }
  float far = smoothstep(40.0, 110.0, length(cameraPosition - vWorld));
  float gap = 1.0 - cutAt(0.09, two - one);
  return mix(tone * (0.72 + 0.50 * id), tone * mix(0.55, 0.10, clamp(uLine, 0.0, 1.0)), gap * (1.0 - far));
}
`

export const RUBBLE = `
${STONES}uniform sampler2D uFlint;
uniform sampler2D uFlintN;
uniform float uScan;
vec3 rubble(vec2 q, inout vec3 n) {
#if DRAWN
  return drawnStones(q, vec3(0.560, 0.530, 0.500));
#endif
  vec2 uv = q / ${metres('flint')};
  vec3 stone = texture2D(uFlint, uv).rgb / vec3(${mean('flint').join(', ')});
  float near = uScan * (1.0 - smoothstep(60.0, 180.0, length(cameraPosition - vWorld)) * 0.7);
  vec2 tip = (texture2D(uFlintN, uv).rg * 2.0 - 1.0) * near;
  vec3 along = normalize(vec3(-n.z, 0.0, n.x) + vec3(1e-4, 0.0, 0.0));
  n = normalize(n + along * tip.x * 1.1 + vec3(0.0, tip.y * 1.1, 0.0));
  return vec3(0.520, 0.500, 0.450) * mix(vec3(1.0), clamp(pow(mix(vec3(dot(stone, vec3(0.3, 0.6, 0.1))), stone, 0.6), vec3(1.35)), 0.12, 1.9), near);
}`

const HOME_FRAGMENT = `
${STONES}uniform sampler2D uThatch;
uniform sampler2D uThatchN;
uniform sampler2D uPlaster;
uniform sampler2D uPlasterN;
uniform sampler2D uFlint;
uniform sampler2D uFlintN;
uniform float uScan;
varying vec3 vLocal;
varying vec2 vCoord;
varying float vPart;
varying float vAo;
varying float vSeed;
varying vec3 vWash;
varying vec3 vTrim;
varying float vRaise;
varying vec4 vPane;
varying vec3 vSign;
varying float vScheme;

float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

float stroke(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  return 1.0 - smoothstep(0.035, 0.055, length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)));
}

float digit(vec2 p, int d) {
  float s = 0.0;
  if (d != 1 && d != 4) s = max(s, stroke(p, vec2(-0.1, 0.24), vec2(0.1, 0.24)));
  if (d != 1 && d != 2 && d != 3 && d != 7) s = max(s, stroke(p, vec2(-0.1, 0.24), vec2(-0.1, 0.0)));
  if (d != 5 && d != 6) s = max(s, stroke(p, vec2(0.1, 0.24), vec2(0.1, 0.0)));
  if (d != 0 && d != 1 && d != 7) s = max(s, stroke(p, vec2(-0.1, 0.0), vec2(0.1, 0.0)));
  if (d == 0 || d == 2 || d == 6 || d == 8) s = max(s, stroke(p, vec2(-0.1, 0.0), vec2(-0.1, -0.24)));
  if (d != 2) s = max(s, stroke(p, vec2(0.1, 0.0), vec2(0.1, -0.24)));
  if (d != 1 && d != 4 && d != 7) s = max(s, stroke(p, vec2(-0.1, -0.24), vec2(0.1, -0.24)));
  return s;
}

void main() {
  int part = int(vPart + 0.5);
  vec3 n = normalize(vNormalW);
  float dist = length(cameraPosition - vWorld);
  float close = 1.0 - smoothstep(16.0, 70.0, dist);
  float detail = (1.0 - smoothstep(24.0, 80.0, dist)) * uScan;
  vec2 q = vCoord + vSeed * 37.0;
  vec3 broad = texture2D(uNoise, q * 0.045).rgb;
  vec3 fine = texture2D(uNoise, q * 0.33).rgb;
  vec3 grit = texture2D(uNoise, q * 1.9).rgb;
  vec3 across = cross(vec3(0.0, 1.0, 0.0), n);
  vec3 T = dot(across, across) > 0.0004 ? normalize(across) : vec3(1.0, 0.0, 0.0);
  vec3 B = cross(n, T);
  vec3 c = vec3(0.5);
  float ao = vAo;
  float soft = 0.12;
  vec3 glow = vec3(0.0);
  vec3 bump = vec3(0.0);
  vec2 relief = vec2(0.0);
  bool walled = part == 0;
  bool painted = walled || part == 19;
  int scheme = int(vScheme + 0.5);
  if (walled && scheme == 3) part = 22;
  if (part == 18) part = 10;
  if (part == 19) part = scheme == 3 ? 22 : 0;
  if (part == 0 || part == 10) {
    painted = part == 0 || painted;
    vec3 lime = part == 10 ? vec3(0.840, 0.825, 0.775) : vWash;
    float mottle = texture2D(uNoise, q * 0.115 + 0.31).r - 0.5;
    float wide = texture2D(uNoise, q * 0.043 + 0.67).b - 0.5;
    lime *= 1.0 + clamp(mottle * 0.34 + wide * 0.14, -0.13, 0.11);
    lime *= 1.0 + wide * vec3(0.07, 0.0, -0.07);
    float lap = texture2D(uNoise, vec2(q.x * 0.21 + q.y * 0.09, q.y * 0.55 - q.x * 0.12)).g;
    lime = mix(lime, lime * 1.07 + 0.012, smoothstep(0.52, 0.70, lap) * 0.8);
    float grain = lum(texture2D(uPlaster, q / ${metres('plaster')}).rgb) / ${luma(mean('plaster'))};
    lime *= mix(1.0, clamp(grain, 0.65, 1.35), 0.32 * detail);
    float sunned = smoothstep(-0.1, 0.8, dot(n, uSun));
    float chalk = smoothstep(0.9, 3.8, vCoord.y + (fine.r - 0.5) * 1.6) * (0.35 + 0.65 * sunned);
    lime = mix(lime, vec3(lum(lime)) * 1.12 + 0.055, chalk * 0.10);
    float gap = vPane.w > 0.5 ? vPane.x : 9.0;
    float streak = texture2D(uNoise, vec2(q.x * 1.15, q.y * 0.07)).g;
    float drip = smoothstep(0.42, 0.70, streak);
    float wet = vPane.w > 0.5 ? clamp(vPane.y, 0.0, 1.0) : 0.0;
    lime *= 1.0 - wet * (0.03 + 0.10 * drip) * vec3(0.9, 0.95, 1.15);
    lime *= 1.0 - 0.04 * smoothstep(0.62, 0.84, streak);
    float damp = 1.0 - smoothstep(0.62, 1.05, vCoord.y + (fine.r - 0.5) * 0.55 + (broad.r - 0.5) * 0.2);
    lime = mix(lime, lime * vec3(0.60, 0.66, 0.50), damp * 0.38);
    lime *= 1.0 - 0.30 * (1.0 - smoothstep(0.08, 0.70, gap + (fine.r - 0.5) * 0.25));
    lime *= 1.0 - 0.28 * (vPane.w > 0.5 ? vPane.z : 0.0);
    vec3 coat = part == 10 ? vec3(0.840, 0.825, 0.775) : vWash;
    float pale = smoothstep(0.42, 0.74, lum(coat)) * close;
    lime = mix(lime, max(coat * 0.86 + (lime - coat) * 1.4, vec3(0.05)), pale);
#if DRAWN
    lime = coat * mix(1.0, 0.86, cutAt(0.60, texture2D(uNoise, vec2(q.x * 0.10, q.y * 0.34)).g)) * mix(1.0, 0.74, damp);
#endif
    c = lime * mix(0.62, 1.0, smoothstep(0.35, 0.85, vAo));
#ifndef PHONE
    relief = (texture2D(uPlasterN, q / ${metres('plaster')}).rg * 2.0 - 1.0) * 0.55 * detail;
#endif
    bump = (fine - 0.5) * 0.06 + (grit - 0.5) * 0.025 * close;
  } else if (part == 1 || part == 12) {
    vec2 uv = part == 12 ? vec2(q.x, q.y * 1.3) / 1.9 : q / ${metres('thatch')};
    float reed = lum(mix(texture2D(uThatch, uv).rgb, texture2D(uThatch, uv * vec2(0.77, 0.61) + vec2(0.31, 0.47)).rgb, 0.45)) / ${luma(mean('thatch'))};
    float strand = texture2D(uNoise, vec2(q.x * 1.3, q.y * 0.07)).g;
    float straw = texture2D(uNoise, vec2(q.x * 5.1, q.y * 0.22)).g;
    c = mix(vec3(0.430, 0.285, 0.135), vec3(0.330, 0.225, 0.115), smoothstep(0.3, 0.7, broad.r * 0.6 + fract(vSeed * 7.7) * 0.4));
    if (part == 12) c = mix(c, vec3(lum(c)), 0.12) * 1.17;
    c *= 0.92 + 0.16 * strand;
    c *= mix(1.0, 0.88 + 0.24 * straw, close * (1.0 - detail * 0.6));
    c *= mix(1.0, clamp(1.0 + (reed - 1.0) * 1.15, 0.35, 1.8), 0.9 * detail);
    c *= 1.0 - 0.025 * close * smoothstep(0.6, 1.0, fract(vCoord.y * 1.6 + fine.r * 0.7));
#if DRAWN
    float reeds = texture2D(uNoise, vec2(q.x * 2.6, q.y * 0.26)).g;
    float wisps = texture2D(uNoise, vec2(q.x * 0.9 + 0.4, q.y * 0.12)).r;
    c = mix(vec3(0.430, 0.235, 0.075), vec3(0.560, 0.340, 0.110), cutAt(0.52, wisps));
    c *= 1.0 - 0.72 * cutAt(0.60, reeds) * (1.0 - smoothstep(60.0, 180.0, dist) * 0.7);
#endif
    c *= mix(0.48, 1.0, smoothstep(0.3, 0.95, vAo));
#ifndef PHONE
    relief = (texture2D(uThatchN, uv).rg * 2.0 - 1.0) * 0.8 * detail;
#endif
    bump = vec3((strand - 0.5) * 0.3 + (straw - 0.5) * 0.25 * close, 0.0, (strand - 0.5) * 0.3) * (1.0 - detail * 0.5);
    soft = 0.3;
  } else if (part == 6) {
    vec3 stone = texture2D(uFlint, q / ${metres('flint')}).rgb / vec3(${mean('flint').join(', ')});
    c = vec3(0.640, 0.615, 0.545) * (0.94 + 0.12 * broad.r);
    c *= mix(vec3(1.0 + (grit.r - 0.5) * 0.25 * close), clamp(mix(vec3(lum(stone)), stone, 0.55), 0.25, 1.9), detail);
    c *= mix(vec3(1.0), vec3(0.80, 0.82, 0.72), (1.0 - smoothstep(0.02, 0.3, vLocal.y)) * 0.6);
#ifndef PHONE
    relief = (texture2D(uFlintN, q / ${metres('flint')}).rg * 2.0 - 1.0) * 1.1 * detail;
#endif
#if DRAWN
    c = drawnStones(q, vec3(0.640, 0.600, 0.560));
#endif
    bump = (fine - 0.5) * 0.1;
  } else if (part == 2) {
    float board = fract(vCoord.x * 5.2);
    float gap = smoothstep(0.0, 0.06, board) * smoothstep(1.0, 0.94, board);
    float tone = fract(sin(floor(vCoord.x * 5.2) * 12.9) * 4375.5);
    float wood = texture2D(uNoise, vec2(q.x * 3.0, q.y * 0.12)).g;
    c = mix(vec3(0.300, 0.215, 0.135), vec3(0.440, 0.330, 0.215), tone * 0.6 + wood * 0.4);
    c *= mix(1.0, 0.55 + 0.45 * gap, close);
  } else if (part == 3) {
    vec3 v = normalize(vWorld - cameraPosition);
    vec3 r = reflect(v, n);
    float ndv = max(dot(-v, n), 0.0);
    float f = 0.36 + 0.56 * pow(1.0 - ndv, 4.0);
    float id = fract(vPane.z + vSeed * 7.13);
    vec3 d = vec3(dot(v, T), dot(v, B), max(ndv, 0.2));
    vec3 inner = vec3(0.150, 0.190, 0.240);
    if (vPane.w < 0.5) {
      vec2 slope = d.xy / d.z;
      vec2 back = vCoord + slope * 1.7;
      vec2 mid = vCoord + slope * 0.9;
      vec2 near = vCoord + slope * 0.12;
      vec3 room = mix(vec3(0.330, 0.270, 0.195), vec3(0.240, 0.285, 0.290), step(0.6, fract(id * 5.3)));
      room *= 0.70 + 0.30 * smoothstep(0.0, 2.4, back.y);
      room *= 1.0 - 0.40 * smoothstep(vPane.x + 0.2, vPane.x + 1.2, abs(back.x));
      float u = back.x * sign(fract(id * 8.7) - 0.5);
      if (vPane.x > 0.8) {
        float tread = floor((u + 0.35) / 0.27) * 0.21;
        float flight = step(-0.35, u) * step(back.y, tread) * step(tread - 0.34, back.y) * step(back.y, 2.45);
        room = mix(room, vec3(0.180, 0.105, 0.055), flight);
        float rail = step(abs(back.y - (u + 0.35) * 0.78 - 0.88), 0.03) * step(-0.35, u) * step(back.y, 3.3);
        room = mix(room, vec3(0.070, 0.050, 0.040), rail);
      } else {
        float rows = step(abs(back.y - 1.35), 0.025) + step(abs(back.y - 1.80), 0.025);
        float spine = floor(back.x * 17.0);
        float held = step(1.37, back.y) * step(back.y, 1.54 + 0.1 * fract(spine * 0.37)) * step(0.3, fract(spine * 0.61));
        room = mix(room, vec3(0.200, 0.130, 0.075), min(rows, 1.0) * step(0.0, u));
        room = mix(room, mix(vec3(0.260, 0.080, 0.055), vec3(0.075, 0.150, 0.200), fract(spine * 0.29)), held * step(0.0, u));
      }
      if (vPane.y > 3.0) room = mix(room, vec3(0.170, 0.115, 0.070), step(abs(back.y - 2.62), 0.085));
      float seatX = (fract(id * 2.3) - 0.5) * vPane.x;
      room = mix(room, mix(vec3(0.090, 0.110, 0.125), vec3(0.185, 0.075, 0.050), step(0.6, fract(id * 4.7))), step(abs(back.x - seatX), 0.55) * step(back.y, 0.66) * step(0.0, back.y));
      room = mix(room, vec3(0.600, 0.560, 0.470), step(abs(back.y - 0.05), 0.045));
      if (back.y < 0.0) {
        float plank = vCoord.x - d.x * vCoord.y / min(d.y, -0.001);
        room = vec3(0.230, 0.140, 0.070) * (0.82 + 0.18 * step(0.5, fract(plank * 3.5)));
      }
      vec2 lamp = mid - vec2((fract(id * 3.7) - 0.5) * vPane.x * 0.9, min(vPane.y - 0.34, 2.15));
      room += vec3(0.750, 0.430, 0.150) * exp(-dot(lamp, lamp) * 4.5) * 0.55;
      room = mix(room, vec3(0.040, 0.032, 0.026), step(abs(lamp.x), 0.012) * step(0.12, lamp.y));
      room = mix(room, vec3(1.000, 0.700, 0.330), step(abs(lamp.x), 0.19 - lamp.y * 0.8) * step(-0.01, lamp.y) * step(lamp.y, 0.14));
      float cw = vPane.x * (0.16 + 0.20 * fract(id * 9.1));
      float drape = smoothstep(vPane.x - cw - 0.015, vPane.x - cw + 0.015, abs(near.x) + 0.035 * sin(near.y * 2.1 + id * 30.0));
      vec3 cloth = mix(vec3(0.500, 0.450, 0.350), vec3(0.300, 0.370, 0.400), step(0.6, fract(id * 6.1))) * (0.74 + 0.26 * sin(near.x * 46.0));
      inner = mix(vec3(0.190, 0.200, 0.215), mix(room, cloth, drape), 0.2 + 0.8 * close);
    }
    vec2 cell = floor(vec2(vCoord.x / 0.55 + 4.0, vCoord.y / 0.72));
    vec2 tilt = fract(sin(vec2(dot(cell, vec2(12.9, 78.2)), dot(cell, vec2(39.3, 11.1))) + id * 19.0) * 4375.5) - 0.5;
    r = normalize(r + T * tilt.x * 0.20 + B * tilt.y * 0.16);
    float cloud = texture2D(uNoise, r.xz * 0.35 / (abs(r.y) + 0.35) + vSeed).r;
    float high = vPane.w < 0.5 ? vCoord.y / max(vPane.y, 0.6) : 0.9;
    float ridge = texture2D(uNoise, vec2(vCoord.x * 0.11 + r.x * 0.45 + vSeed, 0.37)).r;
    float crown = texture2D(uNoise, vec2(vCoord.x * 0.55 + r.x * 1.7 + vSeed * 3.0, 0.71)).g;
    float over = high + r.y * 0.55 + tilt.y * 0.09 - 0.36 - (ridge - 0.5) * 0.45;
    vec3 sky = mix(uFogCol * 0.86, uSkyCol * vec3(0.72, 0.92, 1.12), smoothstep(0.05, 0.75, over));
    sky = mix(sky, vec3(0.70, 0.74, 0.80), smoothstep(0.52, 0.72, cloud) * 0.6);
    vec3 land = mix(vec3(0.150, 0.215, 0.165), vec3(0.290, 0.385, 0.430), smoothstep(-0.2, -0.02, over));
    land = mix(land, vec3(0.085, 0.130, 0.080), smoothstep(-0.015, 0.015, (crown - 0.5) * 0.3 - over - 0.1) * close);
    vec3 seen = mix(land, sky, smoothstep(-0.015, 0.03, over));
    glow = inner * (1.0 - f) + seen * f;
    c = vec3(0.004);
    ao = 1.0;
  } else if (part == 4) {
    c = vec3(0.500, 0.200, 0.110) * (0.85 + 0.3 * fine.g) * (0.92 + 0.16 * grit.r * close);
  } else if (part == 5) {
    c = vTrim * (0.95 + 0.10 * fine.g);
  } else if (part == 7) {
    c = vec3(0.055, 0.062, 0.070);
  } else if (part == 8) {
    float mood = fract(vSeed * 9.1);
    vec3 door = mood < 0.55 ? vec3(0.205, 0.285, 0.235) : mood < 0.8 ? vec3(0.165, 0.225, 0.235) : vec3(0.300, 0.350, 0.270);
    float plank = fract(vCoord.x * 6.5);
    c = door * (0.92 + 0.12 * fine.g) * mix(1.0, 0.75 + 0.25 * smoothstep(0.0, 0.08, plank), close);
  } else if (part == 9) {
    vec2 slate = vec2(vCoord.x / 0.30, vCoord.y / 0.24);
    slate.x += mod(floor(slate.y), 2.0) * 0.5 + 0.13 * sin(floor(slate.y) * 5.1);
    float tone = fract(sin(dot(floor(slate), vec2(12.9, 78.2))) * 4375.5);
    vec2 lap = fract(slate);
    float slip = 1.0 - smoothstep(30.0, 110.0, dist);
    c = mix(vec3(0.120, 0.138, 0.165), vec3(0.205, 0.222, 0.250), tone * 0.75 * slip + broad.r * 0.5);
    c = mix(c, vec3(0.200, 0.180, 0.150), smoothstep(0.86, 0.94, tone) * slip * 0.7);
    c *= mix(1.0, (0.45 + 0.55 * smoothstep(0.0, 0.16, lap.y)) * (0.62 + 0.38 * smoothstep(0.0, 0.05, min(lap.x, 1.0 - lap.x))), slip);
    c = mix(c, vec3(0.270, 0.260, 0.160), smoothstep(0.60, 0.78, broad.g) * 0.28);
    bump = vec3((tone - 0.5) * 0.10, (0.5 - lap.y) * 0.22, (tone - 0.5) * 0.06) * slip;
    vec3 v = normalize(vWorld - cameraPosition);
    glow = uSkyCol * 0.10 * pow(1.0 - max(dot(-v, n), 0.0), 4.0);
  } else if (part == 11) {
    vec2 cell = abs(fract(vCoord * vec2(5.9, 5.75)) - 0.5);
    float line = smoothstep(0.43, 0.48, max(cell.x, cell.y));
    c = mix(vec3(0.020, 0.036, 0.085), vec3(0.20, 0.23, 0.28), line * 0.7 * close);
    vec3 v = normalize(vWorld - cameraPosition);
    glow = uSkyCol * (0.06 + 0.65 * pow(1.0 - max(dot(-v, n), 0.0), 4.0));
  } else if (part == 13) {
    vec2 p = (vCoord - 0.5) * vec2(1.28, 1.0);
    int number = 2 + int(floor(fract(vSeed * 91.7) * 87.0));
    float ink = number < 10 ? digit(p * 1.35, number) : max(digit((p + vec2(0.2, 0.0)) * 1.35, number / 10), digit((p - vec2(0.2, 0.0)) * 1.35, number - (number / 10) * 10));
    c = mix(vec3(0.82, 0.81, 0.76), vec3(0.03, 0.05, 0.08), ink);
  } else if (part == 20) {
    c = vec3(0.300, 0.325, 0.345) * (0.9 + 0.2 * fine.g);
  } else if (part == 21) {
    vec2 brick = vec2(q.x / 0.225, q.y / 0.075);
    brick.x += mod(floor(brick.y), 2.0) * 0.5;
    float tone = fract(sin(dot(floor(brick), vec2(12.9, 78.2))) * 4375.5);
    vec2 edge = abs(fract(brick) - 0.5);
    float joint = max(smoothstep(0.43, 0.47, edge.x), smoothstep(0.34, 0.41, edge.y));
    vec3 clay = mix(vec3(0.250, 0.078, 0.048), vec3(0.385, 0.150, 0.090), tone);
    c = mix(vec3(0.325, 0.102, 0.063), mix(clay, vec3(0.55, 0.50, 0.42), joint), close);
    c *= (0.86 + 0.28 * broad.r) * mix(0.6, 1.0, smoothstep(0.35, 0.85, vAo));
  } else if (part == 22) {
    float course = q.x / 0.16;
    float lip = fract(course);
    float figure = texture2D(uNoise, vec2(q.y * 0.11, floor(course) * 0.37 + q.x * 0.9)).g;
    c = mix(vec3(0.420, 0.275, 0.150), vec3(0.600, 0.425, 0.250), figure);
    c *= 0.86 + 0.28 * fract(sin(floor(course) * 12.9) * 4375.5);
    c *= mix(1.0, 0.45 + 0.60 * smoothstep(0.0, 0.25, lip), close);
    bump = vec3((0.5 - lip) * 0.3 * close, 0.0, 0.0);
  } else if (part == 15) {
    c = mix(vec3(0.075, 0.165, 0.038), vec3(0.200, 0.330, 0.080), texture2D(uNoise, q * 4.1).g);
    soft = 0.5;
  } else if (part == 23) {
    c = mix(vec3(0.150, 0.205, 0.105), vec3(0.330, 0.390, 0.245), texture2D(uNoise, q * 5.3).g);
    soft = 0.5;
  } else if (part == 16) {
    float petal = texture2D(uNoise, q * 3.7).g;
    c = vSign * vec3(0.98, 0.80, 0.70) * (0.62 + 0.62 * petal) + 0.018;
    soft = 0.45;
  } else if (part == 17) {
    float rings = 0.5 + 0.5 * sin(length(vCoord) * 210.0);
    c = mix(vec3(0.52, 0.36, 0.19), vec3(0.34, 0.22, 0.11), rings * close);
  } else {
    c = vec3(0.30, 0.23, 0.13);
    glow = vec3(0.42, 0.27, 0.11);
  }
  if (walled && scheme > 1) {
    float gap = vPane.w > 0.5 ? vPane.x : 9.0;
    c *= (part == 6 ? 0.86 : 1.0) * (1.0 - 0.30 * (1.0 - smoothstep(0.08, 0.70, gap))) * (1.0 - 0.25 * (vPane.w > 0.5 ? vPane.z : 0.0));
  }
  if (painted) c = mix(c, mix(vWash, vSign, 0.92) * 1.06 * (0.86 + 0.14 * vAo), smoothstep(0.1, 0.9, uRise) * 0.95);
  if (part == 1 || part == 9 || part == 12 || part == 13) c = mix(c, lum(c) * vec3(0.62, 0.50, 0.42), 0.8 * uRise);
  n = normalize(n + bump * (0.35 + 0.35 * close) + T * relief.x + B * relief.y);
  vec3 lit = light(c, n, ao, soft, 0.0);
  lit = mix(lit, lit + glow, 1.0 - uClay);
  gl_FragColor = finish(lit);
}`

const SCANS = ['thatch', 'plaster', 'flint'] as const

let scans: ReturnType<typeof loadScans> | undefined

export const stoneScan = () => {
  const { uFlint, uFlintN, uScan } = (scans ??= loadScans()).uniforms
  return { uFlint, uFlintN, uScan }
}

const loadScans = () => {
  const uScan = { value: 0 }
  const uniforms: Record<string, THREE.IUniform> = { uScan }
  const textures: THREE.Texture[] = []
  let pending = 0
  for (const name of SCANS) {
    const key = `u${name[0].toUpperCase()}${name.slice(1)}`
    for (const normal of [false, true]) {
      const uniform: THREE.IUniform = { value: null }
      uniforms[normal ? `${key}N` : key] = uniform
      if (typeof document === 'undefined') continue
      if (DRAWN) { uniform.value = swatch(mean(name), normal); textures.push(uniform.value); pending = 1; continue }
      pending += 1
      const texture = new THREE.TextureLoader().load(`${SHELF()}surface-${name}${normal ? '-n' : ''}.webp`, () => { pending -= 1 })
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping
      texture.colorSpace = normal ? THREE.NoColorSpace : THREE.SRGBColorSpace
      texture.anisotropy = 16
      uniform.value = texture
      textures.push(texture)
    }
  }
  const step = () => { if (textures.length && pending === 0 && uScan.value < 1) uScan.value = Math.min(1, uScan.value + 0.04) }
  return { uniforms, step, dispose: () => { for (const texture of textures) texture.dispose() } }
}

const CAPACITY: Record<HomeKind, number> = { long: 180, small: 220, barn: 70, hall: 20, church: 20 }
const SHAPES: Record<HomeKind, (variant: number, far: boolean) => THREE.BufferGeometry> = { long: longCottage, small: smallCottage, barn, hall, church }

const variantOf = (home: Home) => home.variant ?? Math.floor(((home.seed * 7.31) % 1) * VARIANTS[home.kind])

export type Homes = ReturnType<typeof createHomes>

export const createHomes = (air: Air) => {
  const group = new THREE.Group()
  const phone = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
  const reach = phone ? 48 : 85
  const scan = scans ?? (scans = loadScans())
  const { surface, depth } = paint({ air, vertex: HOME_VERTEX, fragment: HOME_FRAGMENT, uniforms: scan.uniforms, defines: phone ? { PHONE: 1 } : {} })
  const shapes: THREE.BufferGeometry[] = []
  const sets = (Object.keys(SHAPES) as HomeKind[]).flatMap((kind) => Array.from({ length: VARIANTS[kind] }, (_, variant) => [false, true].map((far) => {
    const source = SHAPES[kind](variant, far)
    shapes.push(source)
    const geometry = new THREE.InstancedBufferGeometry()
    for (const name of Object.keys(source.attributes)) geometry.setAttribute(name, source.attributes[name])
    geometry.setIndex(source.index)
    const attribute = (size: number) => new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY[kind] * size), size).setUsage(THREE.DynamicDrawUsage)
    const spot = attribute(4)
    const home = attribute(4)
    const wash = attribute(3)
    const trim = attribute(3)
    const born = attribute(1)
    const sign = attribute(4)
    geometry.setAttribute('aSpot', spot)
    geometry.setAttribute('aHome', home)
    geometry.setAttribute('aWash', wash)
    geometry.setAttribute('aTrim', trim)
    geometry.setAttribute('aBorn', born)
    geometry.setAttribute('aSign', sign)
    geometry.instanceCount = 0
    const mesh = new THREE.Mesh(geometry, surface)
    mesh.customDepthMaterial = depth
    mesh.castShadow = true
    mesh.frustumCulled = false
    mesh.visible = false
    group.add(mesh)
    return { kind, variant, far, mesh, geometry, spot, home, wash, trim, born, sign }
  })).flat())
  const seen = new Map<string, number>()
  const keyOf = (home: Home) => `${home.vertexId}-${home.playerId}-${home.kind}-${home.x.toFixed(1)}`
  let first = true
  let standing: Home[] = []
  let closeBy = ''
  const eye = new THREE.Vector3(0, 1e5, 0)

  const schemes = new Map<Home, number>()
  const paintStreets = () => {
    const counts = new Map<string, number>()
    const modern = new Set<string>()
    schemes.clear()
    for (const home of standing) {
      if (home.kind === 'church') continue
      const at = counts.get(home.vertexId) ?? [...home.vertexId].reduce((sum, letter) => sum + letter.charCodeAt(0), 0)
      counts.set(home.vertexId, at + 1)
      const sheer = !modern.has(home.vertexId) && SHEER[home.kind]?.includes(variantOf(home))
      if (sheer) modern.add(home.vertexId)
      schemes.set(home, sheer ? 3 : at % 3 === 1 && home.variant === undefined ? 1 : 0)
    }
  }

  const isNear = (home: Home) => Math.hypot(home.x - eye.x, home.y - eye.y, home.z - eye.z) < reach

  const fill = (force: boolean) => {
    const near = standing.map((home) => (isNear(home) ? '1' : '0')).join('')
    if (!force && near === closeBy) return
    closeBy = near
    for (const set of sets) {
      const members = standing.filter((home, index) => home.kind === set.kind && variantOf(home) === set.variant && (near[index] === '0') === set.far).slice(0, CAPACITY[set.kind])
      members.forEach((home, index) => {
        set.spot.setXYZW(index, home.x, home.y, home.z, home.yaw)
        set.home.setXYZW(index, home.pivot.x, home.pivot.z, home.scale, home.seed)
        const scheme = schemes.get(home) ?? 0
        const wash = scheme === 1 ? LIME[home.color].map((tone) => tone * 0.92 + 0.045) : LIME[home.color]
        const lift = 0.95 + ((home.seed * 13.7) % 1) * 0.1
        const lean = (((home.seed * 29.3) % 1) - 0.5) * 0.1
        set.wash.setXYZ(index, wash[0] * lift * (1 + lean), wash[1] * lift, wash[2] * lift * (1 - lean))
        set.sign.setXYZW(index, ...WASH[home.color], scheme)
        set.trim.setXYZ(index, ...(scheme === 3 ? OAK : TRIM[home.color]))
        set.born.setX(index, seen.get(keyOf(home))!)
      })
      set.geometry.instanceCount = members.length
      set.mesh.visible = members.length > 0
      for (const item of [set.spot, set.home, set.wash, set.trim, set.born, set.sign]) item.needsUpdate = true
    }
  }

  const watch = new THREE.BufferGeometry()
  watch.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3))
  const blind = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
  const sentinel = new THREE.Mesh(watch, blind)
  sentinel.frustumCulled = false
  sentinel.onBeforeRender = (_renderer, _scene, camera) => { eye.setFromMatrixPosition(camera.matrixWorld) }
  group.add(sentinel)
  group.updateMatrixWorld = (force?: boolean) => {
    THREE.Object3D.prototype.updateMatrixWorld.call(group, force)
    scan.step()
    fill(false)
  }

  const sync = (homes: Home[], now: number) => {
    const keys = new Set<string>()
    for (const home of homes) {
      const key = keyOf(home)
      keys.add(key)
      if (!seen.has(key)) seen.set(key, first ? -1 : now + (keys.size % 9) * 0.16)
    }
    for (const key of seen.keys()) if (!keys.has(key)) seen.delete(key)
    first = false
    standing = [...homes]
    paintStreets()
    fill(true)
  }

  return {
    group,
    sync,
    reset: () => { seen.clear(); first = true },
    dispose: () => {
      for (const set of sets) set.geometry.dispose()
      for (const shape of shapes) shape.dispose()
      watch.dispose()
      blind.dispose()
      surface.dispose()
      depth.dispose()
      scan.dispose()
      scans = undefined
    },
  }
}
