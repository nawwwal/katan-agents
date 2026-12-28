import * as THREE from 'three'
import type { Land } from './land'
import { paint, type Air } from './light'

const SKY_FRAGMENT = `
varying vec3 vRay;
uniform sampler2D uClouds;
uniform float uCloudy;
void main() {
  vec3 rd = normalize(vRay);
  float h = rd.y + uDip;
  float turn = atan(rd.x, -rd.z);
  vec3 low = airGlow(rd);
  vec3 c = mix(vec3(0.400, 0.665, 0.960), vec3(0.120, 0.330, 0.780), smoothstep(0.04, 0.72, h));
  c = mix(low, c, smoothstep(-0.01, 0.17, h));
  float s = max(dot(rd, uSun), 0.0);
  c += vec3(0.22, 0.21, 0.18) * pow(s, 14.0) + vec3(0.34, 0.33, 0.29) * pow(s, 70.0) + vec3(0.75, 0.71, 0.62) * pow(s, 420.0) + vec3(2.4, 2.25, 1.95) * pow(s, 2600.0) + vec3(5.0, 4.7, 4.1) * smoothstep(0.99962, 0.99992, s);
  float up = asin(clamp(h, 0.0, 1.0));
  vec4 cloud = texture2D(uClouds, vec2(turn / 6.2831853 + 0.5 + uTime * 0.00022, sqrt(up / 1.5707963)));
  float thin = 1.0 - smoothstep(0.02, 0.16, h);
  c = mix(c, mix(cloud.rgb, low, thin * 0.62), cloud.a * uCloudy * smoothstep(0.004, 0.05, h));
  float reach = texture2D(uNoise, vec2(turn * 0.21, 0.13)).r;
  float ridge = (reach - 0.56) * 0.075 + (texture2D(uNoise, vec2(turn * 1.9, 0.57)).g - 0.5) * 0.006 * step(0.56, reach);
  float isle = smoothstep(0.0009, -0.0009, h - ridge) * step(-0.004, h);
  c = mix(c, mix(vec3(0.340, 0.500, 0.640), low, 0.42 + 0.3 * smoothstep(0.012, 0.0, h)), isle);
  float ridge2 = (texture2D(uNoise, vec2(turn * 0.34 + 0.4, 0.71)).r - 0.62) * 0.062 + (texture2D(uNoise, vec2(turn * 3.1, 0.27)).g - 0.5) * 0.004;
  c = mix(c, mix(vec3(0.200, 0.360, 0.400), low, 0.34 + 0.3 * smoothstep(0.009, 0.0, h)), smoothstep(0.0008, -0.0008, h - ridge2) * step(-0.004, h));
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
  float mid = 1.0 - smoothstep(300.0, 2200.0, vFar);
  vec3 wide2 = texture2D(uNoise, q * 0.00093 + w * uTime * 0.0011).rgb;
  vec2 slope = (a.rb - 0.5) * 0.30 * mid + (b.gb - 0.5) * 0.14 * mid + (wide2.gb - 0.5) * 0.10 + (k.gb - 0.5) * 0.36 * near;
  vec3 n = normalize(vec3(slope.x, 1.0, slope.y));
  vec3 v = normalize(cameraPosition - vWorld);
  float facing = max(dot(n, v), 0.0);
  float f = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
  f = min(f, 0.62);
  vec3 r = reflect(-v, n); r.y = abs(r.y);
  vec3 sky = mix(uFogCol, vec3(0.22, 0.46, 0.84), smoothstep(0.03, 0.55, r.y));
  float sunny = mix(1.0, cloudShade(vWorld), 0.8);
  float ragged = off + (b.r - 0.5) * 34.0 + (a.r - 0.5) * 10.0;
  vec3 body = mix(vec3(0.012, 0.115, 0.290), vec3(0.020, 0.250, 0.420), exp(-max(ragged - 34.0, 0.0) * 0.022));
  body = mix(body, vec3(0.085, 0.480, 0.520), exp(-max(ragged, 0.0) * 0.050));
  body *= 0.70 + 0.42 * sunny;
  body *= 0.90 + 0.12 * b.r + 0.10 * wide2.r;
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
  foam += smoothstep(7.5, 1.6, off + (a.r - 0.5) * 9.0) * (0.55 + 0.45 * lace);
  float caps = smoothstep(0.66, 0.74, a.r * 0.55 + k.g * 0.45) * smoothstep(0.55, 0.75, b.b) * near * 0.2;
  foam = clamp(foam + caps, 0.0, 1.0);
  c = mix(c, vec3(0.94, 0.97, 0.98) * (0.72 + 0.34 * sunny * shadow), foam);
  c = mix(c, vec3(0.42, 0.45, 0.48) * (0.8 + 0.2 * shadow), uClay);
  float haze = smoothstep(1500.0, 7000.0, vFar);
  c = mix(c, airGlow(-v), haze * 0.9);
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
