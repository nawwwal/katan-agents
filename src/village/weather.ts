import * as THREE from 'three'
import type { Land } from './land'
import { paint, type Air } from './light'
import { DRAWN_SKY, LOW_SUN } from './drawn'

const SKY_FRAGMENT = `
varying vec3 vRay;
varying vec2 vAhead;
uniform sampler2D uClouds;
uniform vec3 uCloudLit;
uniform vec3 uCloudShade;
uniform float uCloudy;
${DRAWN_SKY}
void main() {
  vec3 rd = normalize(vRay);
  float h = rd.y * sqrt(1.0 - uDip * uDip) + uDip * dot(rd.xz, vAhead);
  float turn = atan(rd.x, -rd.z);
  vec3 air = airGlow(rd);
  vec3 low = air * 1.15;
  vec3 c = mix(uBlue, uZenith, smoothstep(0.06, 0.70, h));
  c = mix(low, c, smoothstep(-0.01, mix(0.40, 0.17, uRise), h));
  float s = max(dot(rd, uSun), 0.0);
  c += vec3(0.42, 0.20, 0.06) * pow(s, 10.0) + vec3(0.60, 0.32, 0.12) * pow(s, 70.0) + vec3(1.20, 0.75, 0.34) * pow(s, 420.0) + vec3(2.4, 2.25, 1.95) * pow(s, 2600.0) + vec3(5.0, 4.7, 4.1) * smoothstep(0.99962, 0.99992, s);
#if LOUD
  c = printSky(rd, h, turn);
  low = c;
#endif
  float up = asin(clamp(h, 0.0, 1.0));
  vec4 cloud = texture2D(uClouds, vec2(turn / 6.2831853 + 0.5 + uTime * 0.00022, sqrt(up / 1.5707963)));
#if DRAWN
  cloud.a = 0.0;
#endif
  c = mix(c, cloud.rgb, cloud.a * uCloudy * smoothstep(0.05, 0.09, h));
  c = mix(c, low, 0.35 * smoothstep(0.05, 0.0, h));
  for (int row = 0; row < 2; row++) {
    float k = float(1 - row);
    float cell = mix(0.150, 0.082, k);
    float t0 = turn / cell + k * 5.37 + uTime * 0.0012;
    float id = floor(t0) + k * 57.0;
    float r0 = fract(sin(id * 91.17) * 43758.5453), r1 = fract(r0 * 57.3), r2 = fract(r1 * 91.7);
    if (r0 < mix(0.24, 0.12, k)) continue;
    vec2 p = vec2(fract(t0) - 0.5 - (r1 - 0.5) * 0.16, (h - mix(0.0135, 0.0075, k)) / cell);
    if (p.y < -0.06 || p.y > 0.5) continue;
    p += (vec2(texture2D(uNoise, vec2(turn, h) * 5.0).r, texture2D(uNoise, vec2(turn, h) * 5.0 + 0.4).g) - 0.5) * 0.045;
    float size = mix(0.72, 1.05, r2), solid = 0.0, best = -9.0;
    vec3 round1 = vec3(0.0, 0.0, 1.0);
    for (int i = 0; i < 8; i++) {
      float f = float(i) / 7.0 * 2.0 - 1.0;
      float s0 = fract(sin(id * 13.7 + float(i) * 7.13) * 4375.85);
      float shape = 1.0 - f * f * 0.75;
      float r = (0.045 + 0.085 * shape * (0.5 + 0.5 * s0)) * size;
      vec2 o = p - vec2(f * 0.36, 0.02 + 0.15 * shape * fract(s0 * 17.3)) * size;
      float d = r * r - dot(o, o);
      if (d <= 0.0) continue;
      solid = max(solid, d / (r * r));
      if (sqrt(d) > best) { best = sqrt(d); round1 = vec3(o, best) / r; }
    }
    float a = smoothstep(0.0, 0.22, solid) * smoothstep(-0.02, 0.025, p.y);
    float lit = smoothstep(-0.55, 0.75, dot(round1, normalize(vec3(-0.55, 0.85, 0.25)))) * smoothstep(-0.06, 0.12, p.y);
    vec3 puffs = mix(uCloudShade * 1.15, uCloudLit * 0.92, lit);
#if DRAWN
    a = 0.0;
#endif
    c = mix(c, mix(puffs, low, mix(0.06, 0.30, k)), a * 0.96);
  }
  for (int i = 0; i < 21; i++) {
    float k = float(i);
    float r = fract(sin(k * 12.9898) * 43758.5453), r2 = fract(r * 71.7);
    float mid1 = (k - 10.0) * 0.2992 + (r - 0.5) * 0.16;
    float wide = 0.050 + 0.075 * r2;
    float far1 = step(0.5, fract(k * 0.5 + 0.25));
    float t = (turn - mid1) / wide;
    if (abs(t) > 1.0) continue;
    float edge = texture2D(uNoise, vec2(turn * 1.7 + k, 0.4)).r * 0.6 + texture2D(uNoise, vec2(turn * 7.0, 0.8)).g * 0.4;
    float top = pow(1.0 - t * t, 0.8) * mix(0.024, 0.017, far1) * (0.45 + 1.1 * edge);
    float foot = -0.0015;
    float solid = smoothstep(0.0007, -0.0004, h - foot - top) * smoothstep(-0.0004, 0.0004, h - foot);
    float up1 = (h - foot) / 0.012;
    float bluff = smoothstep(0.50, 0.36, up1 + (texture2D(uNoise, vec2(turn * 9.0 + k, 0.15)).r - 0.5) * 1.1);
    vec3 near1 = mix(mix(vec3(0.085, 0.150, 0.060), vec3(0.180, 0.240, 0.090), texture2D(uNoise, vec2(turn * 14.0, h * 60.0)).r), vec3(0.88, 0.88, 0.86), bluff);
#if LOUD
    vec3 rock1 = mix(vec3(0.120, 0.050, 0.330), vec3(0.860, 0.250, 0.240), cutAt(0.50, up1 * 0.34 + edge * 0.5 - t * 0.35));
    c = mix(c, mix(rock1, vec3(0.330, 0.090, 0.420), far1 * 0.75), solid);
    continue;
#endif
    c = mix(c, mix(mix(near1, air, 0.20), mix(vec3(0.14, 0.29, 0.50), air, 0.28), far1), solid);
  }
  c = mix(c, vec3(0.62, 0.64, 0.66), uClay * 0.9);
  gl_FragColor = vec4(c, 1.0);
}`

const SKY_VERTEX = `
varying vec3 vRay;
varying vec2 vAhead;
void main() {
  vRay = position;
  vAhead = -normalize(vec2(viewMatrix[0][2], viewMatrix[2][2]) + 1e-5);
  vWorld = position; vNormalW = normal;
  vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
  gl_Position = p.xyww;
}`

export const createSky = (air: Air) => {
  const cloudy = { value: 0 }
  const { surface, depth } = paint({ air, vertex: SKY_VERTEX, fragment: SKY_FRAGMENT, uniforms: { uCloudy: cloudy }, side: THREE.BackSide, depthWrite: false })
  depth.dispose()
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), surface)
  mesh.frustumCulled = false
  mesh.renderOrder = 10
  return { mesh, cloudy, dispose: () => { mesh.geometry.dispose(); surface.dispose() } }
}

const SHORE_SPAN = 1120
const SHORE_SIZE = 256

const SEA_VERTEX = `
uniform float uDip;
varying float vFar;
void main() {
  vWorld = vec3(position.x, 0.0, position.z);
  float d = length(vWorld - cameraPosition);
  vFar = d;
  float swell = sin(position.x * 0.052 + position.z * 0.031 + uTime * 0.75) * 0.24 + sin(position.x * -0.027 + position.z * 0.071 + uTime * 0.58) * 0.20;
  vWorld.y += swell * (1.0 - smoothstep(300.0, 900.0, d));
  vNormalW = vec3(0.0, 1.0, 0.0);
  vec2 out1 = vWorld.xz - cameraPosition.xz;
  float along = max(length(out1), 1.0);
  vec2 way = out1 / along;
  float mid = -dot(cameraPosition.xz, way);
  float aside = dot(cameraPosition.xz, cameraPosition.xz) - mid * mid;
  float high = max(cameraPosition.y, 1.0);
  vec2 ahead = -vec2(viewMatrix[0][2], viewMatrix[2][2]);
  float dip = uDip / sqrt(1.0 - uDip * uDip) * max(0.0, dot(way, ahead / max(length(ahead), 0.001)));
  float from = min(max(mid + sqrt(max(0.0, 430.0 * 430.0 - aside)), 1.0), high / max(dip * 1.12, 1e-4));
  vec3 seat = vWorld;
  if (dip > 0.001 && along > from) {
    float se = high / from;
    float slope = dip + (se - dip) * pow(from / along, se / (se - dip));
    float t = from + (along - from) / (1.0 + (along - from) / 900.0);
    seat = vec3(cameraPosition.x + way.x * t, cameraPosition.y - slope * t, cameraPosition.z + way.y * t);
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(seat, 1.0);
}`

const SEA_FRAGMENT = `
uniform sampler2D uShore;
varying float vFar;
void main() {
  vec2 q = vWorld.xz;
  vec2 st = q / ${SHORE_SPAN.toFixed(1)} + 0.5;
  float inside = step(0.0, st.x) * step(st.x, 1.0) * step(0.0, st.y) * step(st.y, 1.0);
  float shore = mix(1.0, texture2D(uShore, st).g, inside);
  float off = shore * 160.0;
  float deep = off * 0.30 + smoothstep(10.0, 120.0, off) * 14.0;
  vec2 w = uWind.xy;
  mat2 veer = mat2(0.819, 0.574, -0.574, 0.819);
  vec2 q2 = veer * q;
  vec3 a = texture2D(uNoise, q * 0.013 + w * uTime * 0.011).rgb;
  vec3 b = texture2D(uNoise, q2 * 0.0047 - w.yx * uTime * 0.0042).rgb;
  vec3 k = texture2D(uNoise, q2 * 0.083 + w * uTime * 0.05).rgb;
  vec3 chop = texture2D(uNoise, vec2(q.x * 0.021, q.y * 0.047) + w * uTime * 0.016).rgb;
  float near = 1.0 - smoothstep(60.0, 420.0, vFar);
  float mid = 1.0 - smoothstep(500.0, 2600.0, vFar);
  vec3 wide2 = texture2D(uNoise, veer * q2 * 0.00071 + w * uTime * 0.0011).rgb;
  vec2 slope = (a.rb - 0.5) * 0.16 * mid + (chop.gb - 0.5) * 0.17 * mid + (b.gb - 0.5) * 0.05 * mid + (k.gb - 0.5) * 0.36 * near;
  vec3 n = normalize(vec3(slope.x, 1.0, slope.y));
  vec3 v = normalize(cameraPosition - vWorld);
  float facing = max(dot(n, v), 0.0);
  float f = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
  f = min(f, 0.62);
  vec3 r = reflect(-v, n); r.y = abs(r.y);
  vec3 sky = mix(airGlow(normalize(vec3(r.x, 0.0, r.z))), uBlue, smoothstep(0.02, 0.45, r.y));
  float sunny = mix(1.0, cloudShade(vWorld), 0.8);
  float ragged = off + (b.r - 0.5) * 22.0 + (a.r - 0.5) * 9.0;
  vec3 body = mix(vec3(0.012, 0.135, 0.350), vec3(0.012, 0.250, 0.420), exp(-max(ragged - 30.0, 0.0) * 0.020));
  body = mix(body, vec3(0.070, 0.500, 0.540), exp(-max(ragged, 0.0) * 0.030));
  body *= vec3(0.80, 0.62, 0.62) * (0.70 + 0.42 * sunny);
  body *= 0.92 + 0.16 * wide2.r + (chop.r - 0.5) * 0.13 * mid;
  float shadow = castShadow(vWorld, vec3(0.0, 1.0, 0.0));
  body *= 0.72 + 0.28 * shadow;
  vec3 c = mix(body, sky, f * 0.85);
  float spark = pow(max(dot(r, uSun), 0.0), 260.0) * near;
  float wide = pow(max(dot(r, uSun), 0.0), 18.0);
  float fleck = texture2D(uNoise, vec2(q.x * 0.10, q.y * 0.23) + w * uTime * 0.03).b;
  float glint = smoothstep(0.62, 0.70, chop.g * 0.35 + fleck * 0.65) * smoothstep(0.30, -0.85, normalize(q - cameraPosition.xz).x) * mid * smoothstep(0.42, 0.62, wide2.g * 0.6 + b.r * 0.4);
  vec2 out2 = normalize(q - cameraPosition.xz);
  float path = pow(max(dot(out2, normalize(uSun.xz)), 0.0), 3.0);
  c = mix(c, uGlowCol * 0.62, path * (0.10 + 0.55 * f) * (0.5 + 0.9 * chop.r));
  c += uSunCol * (spark * 1.2 + wide * 0.10 + glint * (0.07 + 0.50 * path)) * sunny * shadow;
  float beat = off * 0.085 + uTime * 0.16 + (b.r - 0.5) * 4.0;
  float crest = pow(0.5 + 0.5 * sin(beat * 6.28318), 9.0);
  float lace = smoothstep(0.40, 0.60, k.r * 0.5 + a.g * 0.5 + 0.06);
  float foam = crest * lace * exp(-off * 0.085) * 0.85;
  foam += smoothstep(7.5, 1.6, off + (a.r - 0.5) * 9.0) * (0.55 + 0.45 * lace);
  float caps = smoothstep(0.66, 0.74, a.r * 0.55 + k.g * 0.45) * smoothstep(0.55, 0.75, b.b) * near * 0.2;
  foam = clamp(foam + caps, 0.0, 1.0);
  c = mix(c, vec3(0.94, 0.97, 0.98) * (0.72 + 0.34 * sunny * shadow), foam);
#if DRAWN
  vec2 sunrun = normalize(${LOW_SUN}.xz);
  float aim = dot(out2, sunrun);
  float side1 = dot(out2, vec2(-sunrun.y, sunrun.x));
  float level = max(log2(max(vFar, 60.0) / 60.0), 0.0);
  float rung = floor(level);
  vec2 dash = vec2(0.0075, 0.060);
  float d0 = texture2D(uNoise, q * dash * exp2(-rung) + rung * 0.37 + uTime * 0.0015).g;
  float d1 = texture2D(uNoise, q * dash * exp2(-rung - 1.0) + rung * 0.37 + 0.37 + uTime * 0.0015).g;
  float stroke1 = mix(d0, d1, fract(level));
  float side2 = step(0.0, side1) * side1;
  vec3 deep1 = mix(vec3(0.075, 0.085, 0.640), vec3(0.012, 0.330, 0.560), cutAt(0.56, side2 * 0.62 + stroke1 * 0.55));
  deep1 = mix(deep1, vec3(0.020, 0.780, 0.760), cutAt(0.52, exp(-max(ragged, 0.0) * 0.030)));
  deep1 = mix(deep1, vec3(0.330, 0.085, 0.880), cutAt(0.70, stroke1 + 0.16 * (1.0 - side2) - 0.06) * (1.0 - side2));
  float near2 = smoothstep(0.60, 1.0, aim);
  deep1 = mix(deep1, vec3(2.250, 0.480, 0.560), cutAt(1.08 - near2 * 0.86, stroke1 + 0.10));
  deep1 = mix(deep1, vec3(2.450, 1.750, 0.900), cutAt(1.36 - smoothstep(0.93, 1.0, aim) * 0.86, stroke1 + 0.06));
  deep1 = mix(deep1, vec3(0.210, 0.060, 0.760), (1.0 - cutAt(0.5, shadow)) * 0.75);
  c = mix(deep1, mix(vec3(0.80, 0.34, 1.90), vec3(2.45, 2.05, 1.60), shadow), cutAt(0.42, foam));
#endif
  c = mix(c, vec3(0.42, 0.45, 0.48) * (0.8 + 0.2 * shadow), uClay);
  gl_FragColor = finish(c);
}`

export const createSea = (land: Land, air: Air) => {
  const data = new Uint8Array(SHORE_SIZE * SHORE_SIZE * 4)
  const solid = new Uint8Array(SHORE_SIZE * SHORE_SIZE)
  const place = (index: number) => ((index + 0.5) / SHORE_SIZE - 0.5) * SHORE_SPAN
  for (let j = 0; j < SHORE_SIZE; j += 1) for (let i = 0; i < SHORE_SIZE; i += 1) {
    const x = place(i)
    const z = place(j)
    const at = j * SHORE_SIZE + i
    const { depth } = land.nearest(x, z)
    const height = depth > -80 ? land.height(x, z) : -26
    solid[at] = height > 0 ? 1 : 0
    data[at * 4] = Math.round(Math.min(1, Math.max(0, 1 + height / 26)) * 255)
  }
  const cell = SHORE_SPAN / SHORE_SIZE
  const far = new Float32Array(SHORE_SIZE * SHORE_SIZE).map((_, index) => (solid[index] ? 0 : 1e4))
  const relax = (i: number, j: number, di: number, dj: number, cost: number) => {
    const ni = i + di
    const nj = j + dj
    if (ni < 0 || nj < 0 || ni >= SHORE_SIZE || nj >= SHORE_SIZE) return
    const at = j * SHORE_SIZE + i
    far[at] = Math.min(far[at], far[nj * SHORE_SIZE + ni] + cost)
  }
  for (let j = 0; j < SHORE_SIZE; j += 1) for (let i = 0; i < SHORE_SIZE; i += 1) { relax(i, j, -1, 0, cell); relax(i, j, 0, -1, cell); relax(i, j, -1, -1, cell * 1.414); relax(i, j, 1, -1, cell * 1.414) }
  for (let j = SHORE_SIZE - 1; j >= 0; j -= 1) for (let i = SHORE_SIZE - 1; i >= 0; i -= 1) { relax(i, j, 1, 0, cell); relax(i, j, 0, 1, cell); relax(i, j, 1, 1, cell * 1.414); relax(i, j, -1, 1, cell * 1.414) }
  for (let index = 0; index < far.length; index += 1) data[index * 4 + 1] = Math.round(Math.min(1, far[index] / 160) * 255)
  const shore = new THREE.DataTexture(data, SHORE_SIZE, SHORE_SIZE, THREE.RGBAFormat)
  shore.magFilter = shore.minFilter = THREE.LinearFilter
  shore.needsUpdate = true

  const rings = 90
  const spokes = 128
  const positions: number[] = []
  const indices: number[] = []
  for (let ring = 0; ring <= rings; ring += 1) {
    const r = ring < 60 ? ring * 9 : 531 * Math.pow(1.105, ring - 59)
    for (let spoke = 0; spoke <= spokes; spoke += 1) {
      const angle = (spoke / spokes) * Math.PI * 2
      positions.push(Math.cos(angle) * r, 0, Math.sin(angle) * r)
    }
  }
  for (let ring = 0; ring < rings; ring += 1) for (let spoke = 0; spoke < spokes; spoke += 1) {
    const a = ring * (spokes + 1) + spoke
    indices.push(a, a + 1, a + spokes + 1, a + 1, a + spokes + 2, a + spokes + 1)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  const { surface, depth } = paint({ air, vertex: SEA_VERTEX, fragment: SEA_FRAGMENT, uniforms: { uShore: { value: shore } } })
  depth.dispose()
  const mesh = new THREE.Mesh(geometry, surface)
  mesh.frustumCulled = false
  return { mesh, dispose: () => { geometry.dispose(); surface.dispose(); shore.dispose() } }
}
