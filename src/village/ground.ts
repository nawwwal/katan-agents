import * as THREE from 'three'
import { INK_SPAN } from './ink'
import { fbm2, smooth, type Land } from './land'
import { paint, type Air } from './light'

export const createGiant = () => ({
  uGiant: { value: new THREE.Vector4(0, 0, 0, 0) },
  uGiantJoint: { value: Array.from({ length: 12 }, () => new THREE.Vector2()) },
})

export type Giant = ReturnType<typeof createGiant>

const GROUND_VERTEX = `
attribute vec4 aKind;
attribute vec3 aMore;
varying vec4 vKind;
varying vec3 vMore;
void main() {
  vKind = aKind;
  vMore = aMore;
  vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
  vNormalW = normal;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`

const GROUND_FRAGMENT = `
uniform sampler2D uInk;
uniform vec4 uGiant;
uniform vec2 uGiantJoint[12];
varying vec4 vKind;
varying vec3 vMore;

float bone(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / max(dot(ba, ba), 1e-3), 0.0, 1.0));
}

float giantLine(vec2 world) {
  if (uGiant.w <= 0.001) return 0.0;
  vec2 p = (world - uGiant.xy) / uGiant.z;
  if (dot(p, p) > 0.72) return 0.0;
  float d = abs(length(p - uGiantJoint[0]) - 0.052);
  float body = min(bone(p, uGiantJoint[1], uGiantJoint[2]) - 0.05, 1.0);
  float limbs = min(min(bone(p, uGiantJoint[1], uGiantJoint[3]), bone(p, uGiantJoint[3], uGiantJoint[4])), min(bone(p, uGiantJoint[1], uGiantJoint[5]), bone(p, uGiantJoint[5], uGiantJoint[6])));
  float legs = min(min(bone(p, uGiantJoint[2], uGiantJoint[7]), bone(p, uGiantJoint[7], uGiantJoint[8])), min(bone(p, uGiantJoint[2], uGiantJoint[9]), bone(p, uGiantJoint[9], uGiantJoint[10])));
  float solid = min(body, min(limbs - 0.021, legs - 0.026));
  d = min(d, abs(solid));
  float staves = min(bone(p, uGiantJoint[4] + vec2(-0.015, -0.42), uGiantJoint[4] + vec2(0.01, 0.40)), bone(p, uGiantJoint[6] + vec2(0.015, -0.42), uGiantJoint[6] + vec2(-0.01, 0.40)));
  d = min(d, staves);
  float w = 1.0 / uGiant.z;
  return (1.0 - smoothstep(1.0 * w, 1.75 * w, d)) * uGiant.w;
}

void main() {
  vec2 q = vWorld.xz;
  vec3 far = texture2D(uNoise, q * 0.0041).rgb;
  vec3 mid = texture2D(uNoise, q * 0.027).rgb;
  float dist = length(cameraPosition - vWorld);
  float close = 1.0 - smoothstep(18.0, 90.0, dist);
  vec3 fine = close > 0.0 ? texture2D(uNoise, q * 0.31).rgb : vec3(0.5);
  vec3 grit = close > 0.0 ? texture2D(uNoise, q * 1.7).rgb : vec3(0.5);
  vec3 ink = texture2D(uInk, q / ${INK_SPAN.toFixed(1)} + 0.5).rgb;

  float grain = vKind.x, wood = vKind.y, clay = vKind.z, rock = vKind.w;
  float bare = vMore.x;
  float edge = (mid.g - 0.5) * 0.28;
  grain = smoothstep(0.42, 0.58, grain + edge * 0.35);
  wood = smoothstep(0.32, 0.68, wood + edge * 0.6);
  clay = smoothstep(0.34, 0.66, clay + edge * 0.6);
  rock = smoothstep(0.30, 0.70, rock + edge * 0.6);
  bare = smoothstep(0.30, 0.70, bare + edge * 0.6);

  vec3 n = normalize(vNormalW);
  float steep = 1.0 - n.y;

  vec3 turf = mix(vec3(0.130, 0.250, 0.044), vec3(0.205, 0.315, 0.056), smoothstep(0.25, 0.75, far.r));
  turf = mix(turf, vec3(0.265, 0.335, 0.085), smoothstep(0.5, 0.9, far.b) * 0.5);
  turf *= mix(1.0, 0.86 + 0.28 * fine.g, close * 0.8);

  float rows = (q.x * 0.94 + q.y * 0.34);
  float drill = sin(rows * 1.65);
  float tram = smoothstep(0.955, 0.99, sin(rows * 0.275));
  float wave = texture2D(uNoise, q * 0.009 - uWind.xy * uTime * 0.07).r;
  vec3 corn = mix(vec3(0.680, 0.440, 0.100), vec3(0.790, 0.560, 0.150), smoothstep(0.30, 0.74, wave));
  corn *= 1.0 + drill * 0.045 * (1.0 - smoothstep(120.0, 700.0, dist));
  corn = mix(corn, vec3(0.560, 0.370, 0.100), tram * 0.45);
  corn = mix(corn, corn * (0.82 + 0.36 * fine.g), close * 0.6);

  vec3 floorWood = mix(vec3(0.070, 0.150, 0.035), vec3(0.105, 0.195, 0.045), smoothstep(0.4, 0.7, far.r));
  floorWood *= mix(1.0, 0.8 + 0.4 * fine.g, close);

  vec3 pit = mix(vec3(0.440, 0.120, 0.070), vec3(0.540, 0.175, 0.100), smoothstep(0.3, 0.75, far.r));
  pit = mix(pit, vec3(0.300, 0.068, 0.042), smoothstep(0.10, 0.45, steep) * 0.7);
  pit *= mix(1.0, 0.88 + 0.24 * fine.g, close);

  float beds = texture2D(uNoise, vec2(vWorld.y * 0.03, (q.x + q.y) * 0.004)).r;
  vec3 crag = mix(vec3(0.235, 0.235, 0.250), vec3(0.370, 0.360, 0.355), smoothstep(0.28, 0.72, beds));
  crag = mix(crag, turf * 0.92, smoothstep(0.80, 0.92, n.y + (mid.r - 0.5) * 0.08) * smoothstep(74.0, 44.0, vWorld.y) * 0.9);
  
  vec3 shingle = mix(vec3(0.330, 0.330, 0.130), vec3(0.430, 0.395, 0.190), smoothstep(0.3, 0.7, far.r));
  shingle = mix(shingle, vec3(0.330, 0.170, 0.330), smoothstep(0.54, 0.68, mid.b * 0.5 + far.b * 0.5) * 0.6);

  vec3 c = mix(turf, floorWood, wood);
  c = mix(c, pit, clay);
  c = mix(c, crag, rock);
  c = mix(c, shingle, bare);
  c = mix(c, corn, grain);

  float headland = smoothstep(0.0, 1.0, vMore.y);
  c = mix(c, turf * 1.05, headland * (1.0 - rock) * (1.0 - wood * 0.4));

  vec3 chalk = vec3(0.800, 0.795, 0.775);
  float cliff = vMore.z * smoothstep(0.20, 0.36, steep);
  float fold = texture2D(uNoise, vec2((q.x - q.y) * 0.016, vWorld.y * 0.004)).r;
  vec3 face = chalk * (0.88 + 0.16 * fold);
  face = mix(face, vec3(0.56, 0.62, 0.52), smoothstep(3.6, 0.4, vWorld.y) * 0.5);
  c = mix(c, face, cliff);
  float strand = vMore.z * smoothstep(4.6, 2.2, vWorld.y + (mid.r - 0.5) * 2.0) * (1.0 - cliff);
  c = mix(c, mix(vec3(0.80, 0.74, 0.61), vec3(0.52, 0.49, 0.41), smoothstep(1.3, 0.1, vWorld.y)), strand);

  float roughCut = (mid.g - 0.5) * 0.05 + (fine.g - 0.5) * 0.08 * close;
  float track = smoothstep(0.44, 0.56, ink.r + roughCut);
  float worn = smoothstep(0.10, 0.36, ink.r + roughCut);
  c = mix(c, mix(turf, vec3(0.56, 0.52, 0.38), 0.5), worn * 0.8 * (1.0 - cliff));
  float crown = smoothstep(0.86, 0.96, ink.r + (fine.g - 0.5) * 0.10) * close;
  vec3 way = mix(vec3(0.720, 0.695, 0.630), vec3(0.650, 0.620, 0.545), smoothstep(0.35, 0.7, far.r));
  way *= mix(1.0, 0.92 + 0.16 * fine.g, close);
  way = mix(way, turf, crown * 0.75);
  c = mix(c, way, track);
  c = mix(c, turf * 1.12, smoothstep(0.12, 0.34, ink.b) * 0.8 * (1.0 - track));

  float cut = smoothstep(0.42, 0.54, ink.g + roughCut * 0.5);
  float lip = smoothstep(0.10, 0.42, ink.g) * (1.0 - cut);
  c = mix(c, c * 0.72, lip * 0.8);
  c = mix(c, vec3(0.90, 0.90, 0.885), cut);

  float old = giantLine(q + (mid.rg - 0.5) * 0.5);
  c = mix(c, chalk * 1.02, old);

  float ao = 1.0 - 0.34 * wood - 0.20 * clay * smoothstep(0.0, 0.4, steep);
  ao *= 1.0 - smoothstep(0.08, 0.5, ink.b) * 0.12;
  vec3 bump = vec3((mid.r - 0.5) * 0.05 + (fine.r - 0.5) * 0.3 * close, 0.0, (mid.b - 0.5) * 0.05 + (fine.b - 0.5) * 0.3 * close);
  bump += vec3(far.r - 0.5, 0.0, far.b - 0.5) * 0.7 * max(rock * 0.9, cliff);
  n = normalize(n + bump);
  gl_FragColor = finish(light(c, n, ao, 0.18, 0.0));
}`

export const createGround = (land: Land, air: Air, ink: THREE.Texture, giant: Giant, step: number) => {
  const half = 376
  const count = Math.round((half * 2) / step) + 1
  const positions: number[] = []
  const normals: number[] = []
  const kinds: number[] = []
  const more: number[] = []
  const indices: number[] = []
  const slots = new Int32Array(count * count).fill(-1)
  const heights = new Float32Array(count * count)
  const at = (i: number) => -half + i * step
  for (let j = 0; j < count; j += 1) for (let i = 0; i < count; i += 1) heights[j * count + i] = land.height(at(i), at(j))

  for (let j = 0; j < count; j += 1) for (let i = 0; i < count; i += 1) {
    const x = at(i)
    const z = at(j)
    const { plot, depth } = land.nearest(x, z)
    if (depth < -78) continue
    const h = heights[j * count + i]
    const left = heights[j * count + Math.max(0, i - 1)]
    const right = heights[j * count + Math.min(count - 1, i + 1)]
    const up = heights[Math.max(0, j - 1) * count + i]
    const down = heights[Math.min(count - 1, j + 1) * count + i]
    const nx = left - right
    const nz = up - down
    const ny = 2 * step
    const length = Math.hypot(nx, ny, nz)
    slots[j * count + i] = positions.length / 3
    positions.push(x, h, z)
    normals.push(nx / length, ny / length, nz / length)
    const wobble = (fbm2(x * 0.05 + 11, z * 0.05 + 5, 3) - 0.5) * 9
    const settledGround = smooth(4.5, 9.5, depth + wobble * (plot.terrain === 'grain' ? 0.18 : 0.8))
    const k = settledGround
    const terrain = plot.terrain
    kinds.push(terrain === 'grain' ? k : 0, terrain === 'lumber' ? k : 0, terrain === 'brick' ? k : 0, terrain === 'ore' ? k : 0)
    more.push(terrain === 'desert' ? k : 0, 1 - smooth(5, 12, depth + wobble * 0.4), smooth(-4, -9, depth))
  }
  for (let j = 0; j < count - 1; j += 1) for (let i = 0; i < count - 1; i += 1) {
    const a = slots[j * count + i]
    const b = slots[j * count + i + 1]
    const c = slots[(j + 1) * count + i]
    const d = slots[(j + 1) * count + i + 1]
    if (a < 0 || b < 0 || c < 0 || d < 0) continue
    if ((i + j) % 2) indices.push(a, c, b, b, c, d)
    else indices.push(a, c, d, a, d, b)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('aKind', new THREE.Float32BufferAttribute(kinds, 4))
  geometry.setAttribute('aMore', new THREE.Float32BufferAttribute(more, 3))
  geometry.setIndex(indices)
  const { surface, depth } = paint({ air, vertex: GROUND_VERTEX, fragment: GROUND_FRAGMENT, uniforms: { uInk: { value: ink }, ...giant } })
  const mesh = new THREE.Mesh(geometry, surface)
  mesh.customDepthMaterial = depth
  mesh.castShadow = true
  mesh.matrixAutoUpdate = false
  mesh.userData.heightAt = (x: number, z: number) => {
    const fx = Math.min(count - 1.001, Math.max(0, (x + half) / step))
    const fz = Math.min(count - 1.001, Math.max(0, (z + half) / step))
    const i = Math.floor(fx)
    const j = Math.floor(fz)
    const u = fx - i
    const v = fz - j
    const at0 = j * count + i
    return (heights[at0] * (1 - u) + heights[at0 + 1] * u) * (1 - v) + (heights[at0 + count] * (1 - u) + heights[at0 + count + 1] * u) * v
  }
  return mesh
}
