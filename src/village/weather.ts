import * as THREE from 'three'
import type { Land } from './land'
import { paint, type Air } from './light'

const SKY_FRAGMENT = `
varying vec3 vRay;
float puff(vec2 p) {
  float a = texture2D(uNoise, p).r;
  float b = texture2D(uNoise, p * 2.9 + 0.17).b;
  float c = texture2D(uNoise, p * 7.7 + 0.53).g;
  return a * 0.62 + b * 0.27 + c * 0.11;
}
void main() {
  vec3 rd = normalize(vRay);
  float h = rd.y + uDip;
  vec3 low = airGlow(rd);
  vec3 c = mix(vec3(0.355, 0.640, 0.960), vec3(0.120, 0.340, 0.800), smoothstep(0.06, 0.75, h));
  c = mix(low, c, smoothstep(0.0, 0.12, h));
  float s = max(dot(rd, uSun), 0.0);
  c += vec3(0.30, 0.26, 0.20) * pow(s, 18.0) + vec3(6.0, 5.6, 4.8) * smoothstep(0.99955, 0.99985, s);
  if (h > 0.0) {
    vec2 drift = uWind.xy * uTime * 0.0006;
    float turn = atan(rd.x, -rd.z);
    vec2 p = vec2(turn * 0.42 + drift.x, h * 0.86);
    float heap = puff(p) + (texture2D(uNoise, vec2(turn * 0.16 + drift.x * 0.6, 0.31)).r - 0.5) * 0.9 - abs(h - 0.12) * 1.15;
    float body = smoothstep(0.47, 0.545, heap) * smoothstep(0.012, 0.05, h);
    float heap2 = puff(p + vec2(-0.012, 0.028)) + (texture2D(uNoise, vec2(turn * 0.16 + drift.x * 0.6, 0.31)).r - 0.5) * 0.9 - abs(h + 0.03 - 0.12) * 1.15;
    float shade = clamp((heap - heap2) * 6.0 + 0.55, 0.0, 1.0);
    vec3 cloud = mix(vec3(0.60, 0.72, 0.90), vec3(1.02, 1.02, 1.02), smoothstep(0.15, 0.85, shade));
    c = mix(c, mix(cloud, low, 0.22 * (1.0 - smoothstep(0.02, 0.2, h))), body);
    vec2 q = rd.xz / (h + 0.22) * 0.11 + drift * 1.4;
    float veil = smoothstep(0.52, 0.72, puff(q)) * smoothstep(0.18, 0.42, h);
    float veilLit = clamp((puff(q) - puff(q + normalize(uSun.xz) * 0.02)) * 5.0 + 0.6, 0.0, 1.0);
    c = mix(c, mix(vec3(0.66, 0.77, 0.93), vec3(1.0), veilLit), veil * 0.9);
  }
  c = mix(c, vec3(0.62, 0.64, 0.66), uClay * 0.9);
  gl_FragColor = vec4(develop(c), 1.0);
}`

const SKY_VERTEX = `
varying vec3 vRay;
void main() {
  vRay = position;
  vWorld = position; vNormalW = normal;
  vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
  gl_Position = p.xyww;
}`

export const createSky = (air: Air) => {
  const { surface, depth } = paint({ air, vertex: SKY_VERTEX, fragment: SKY_FRAGMENT, side: THREE.BackSide, depthWrite: false })
  depth.dispose()
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), surface)
  mesh.frustumCulled = false
  mesh.renderOrder = 10
  return { mesh, dispose: () => { mesh.geometry.dispose(); surface.dispose() } }
}

const SHORE_SPAN = 1120
const SHORE_SIZE = 256

const SEA_VERTEX = `
varying float vFar;
void main() {
  vWorld = vec3(position.x, 0.0, position.z);
  float d = length(vWorld - cameraPosition);
  vFar = d;
  float swell = sin(position.x * 0.052 + position.z * 0.031 + uTime * 0.75) * 0.24 + sin(position.x * -0.027 + position.z * 0.071 + uTime * 0.58) * 0.20;
  vWorld.y += swell * (1.0 - smoothstep(300.0, 900.0, d));
  vNormalW = vec3(0.0, 1.0, 0.0);
  vWorld.y -= sink(vWorld);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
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
  vec3 a = texture2D(uNoise, q * 0.013 + w * uTime * 0.011).rgb;
  vec3 b = texture2D(uNoise, q * 0.0052 - w.yx * uTime * 0.0042).rgb;
  vec3 k = texture2D(uNoise, q * 0.083 + w * uTime * 0.05).rgb;
  float near = 1.0 - smoothstep(60.0, 420.0, vFar);
  float mid = 1.0 - smoothstep(500.0, 3200.0, vFar);
  vec2 slope = (a.rb - 0.5) * 0.34 * mid + (b.gb - 0.5) * 0.20 + (k.gb - 0.5) * 0.36 * near;
  vec3 n = normalize(vec3(slope.x, 1.0, slope.y));
  vec3 v = normalize(cameraPosition - vWorld);
  float facing = max(dot(n, v), 0.0);
  float f = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
  f = min(f, 0.62);
  vec3 r = reflect(-v, n); r.y = abs(r.y);
  vec3 sky = mix(uFogCol, vec3(0.22, 0.46, 0.84), smoothstep(0.03, 0.55, r.y));
  float sunny = mix(1.0, cloudShade(vWorld), 0.8);
  float ragged = off + (b.r - 0.5) * 34.0 + (a.r - 0.5) * 10.0;
  vec3 body = mix(vec3(0.030, 0.165, 0.330), vec3(0.036, 0.300, 0.440), exp(-max(ragged - 34.0, 0.0) * 0.022));
  body = mix(body, vec3(0.130, 0.520, 0.540), exp(-max(ragged, 0.0) * 0.050));
  body *= 0.70 + 0.42 * sunny;
  body *= 0.95 + 0.10 * b.r;
  float shadow = castShadow(vWorld, vec3(0.0, 1.0, 0.0));
  body *= 0.72 + 0.28 * shadow;
  vec3 c = mix(body, sky, f * 0.85);
  float spark = pow(max(dot(r, uSun), 0.0), 260.0) * near;
  float wide = pow(max(dot(r, uSun), 0.0), 18.0);
  c += uSunCol * (spark * 1.2 + wide * 0.05) * sunny * shadow;
  float beat = off * 0.085 + uTime * 0.16 + (b.r - 0.5) * 4.0;
  float crest = pow(0.5 + 0.5 * sin(beat * 6.28318), 9.0);
  float lace = smoothstep(0.40, 0.60, k.r * 0.5 + a.g * 0.5 + 0.06);
  float foam = crest * lace * exp(-off * 0.085) * 0.85;
  foam += smoothstep(4.6, 1.2, off + (a.r - 0.5) * 7.0) * (0.55 + 0.45 * lace);
  float caps = smoothstep(0.66, 0.74, a.r * 0.55 + k.g * 0.45) * smoothstep(0.55, 0.75, b.b) * near * 0.3;
  foam = clamp(foam + caps, 0.0, 1.0);
  c = mix(c, vec3(0.94, 0.97, 0.98) * (0.72 + 0.34 * sunny * shadow), foam);
  c = mix(c, vec3(0.42, 0.45, 0.48) * (0.8 + 0.2 * shadow), uClay);
  float haze = smoothstep(2200.0, 9000.0, vFar);
  c = mix(c, uFogCol, haze * 0.8);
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
