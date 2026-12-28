import * as THREE from 'three'
import { EARTH } from './earth'
import { INK_SPAN } from './ink'
import { seeded } from './land'
import { paint, type Air } from './light'

const MEADOW_VERTEX = `
attribute vec4 aSeat;
attribute vec3 aBlade;
uniform sampler2D uField;
uniform sampler2D uInk;
uniform vec4 uPatch;
uniform vec3 uSpread;
varying vec3 vTone;
varying float vUp;
varying float vHead;
varying float vAway;
varying vec3 vPetal;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  float cell = uSpread.x;
  vec2 grid = aSeat.xy + floor(uPatch.xy / cell);
  float r0 = hash(grid);
  float r1 = hash(grid + 17.3);
  float r2 = hash(grid + 51.9);
  vec2 q = (grid + vec2(r0, r1)) * cell;
  vec4 field = texture2D(uField, (q + uPatch.w) / (uPatch.w * 2.0));
  vec3 ink = texture2D(uInk, q / ${INK_SPAN.toFixed(1)} + 0.5).rgb;
  vec3 far = texture2D(uNoise, q * 0.0041).rgb;
  vec3 mid = texture2D(uNoise, q * 0.027).rgb;
  float grain = step(0.5, field.g);
  float wood = step(0.5, field.b);
  float garden = step(0.10, ink.b) * grain;
  grain -= garden;
  float turf = max(min(field.a, 1.0), garden * 0.8);
  float heath = smoothstep(1.3, 1.7, field.a);
  float ling = heath * smoothstep(0.50, 0.60, mid.b * 0.5 + far.b * 0.5 + (r0 - 0.5) * 0.10);
  float ring = 1.0 - smoothstep(0.72, 1.0, length(q - uPatch.xy) / (uSpread.y * cell));
  float bare = max(smoothstep(0.12, 0.30, ink.r), smoothstep(0.10, 0.26, ink.g));
  float verge = smoothstep(0.02, 0.12, ink.r) * (1.0 - bare);
  float tall = mix(0.10 + 0.26 * r2 * smoothstep(0.3, 0.7, mid.g) + verge * 0.24, 0.82 + 0.22 * r2, grain);
  tall = mix(tall, 0.22 + 0.4 * r2, wood * step(0.55, mid.r));
  tall = mix(tall, 0.30 + 0.22 * r2, ling);
  tall *= uSpread.z;
  float keep = ring * (1.0 - bare) * step(9.0, field.r) * max(grain, max(turf, wood * 0.7));
  keep *= mix(1.0 - smoothstep(0.25, 0.5, ink.b) * 0.55, 1.0, grain);
  float grown = tall * keep;
  float turn = r0 * 6.2831853;
  float c = cos(turn), s = sin(turn);
  vec3 p = position;
  float up = p.y;
  float girth = mix(mix(1.0, 0.72, grain), 1.5, ling) * mix(1.0, uSpread.z * 1.6, step(1.1, uSpread.z) * smoothstep(8.0, 40.0, length(vec3(q.x, field.r, q.y) - cameraPosition)));
  float headed = aBlade.x;
  float flower = step(0.945 + 0.03 * heath, r1) * (1.0 - grain) * (1.0 - wood) * step(ling, 0.4);
  float away = smoothstep(14.0, 70.0, length(vec3(q.x, field.r, q.y) - cameraPosition));
  float scale = headed > 0.5 ? max(flower * mix(0.042 + 0.018 * r2, 0.062, away), grain * mix(0.021, 0.055, away)) : 1.0;
  if (flower > 0.5 && headed > 0.5) girth = mix(1.0, girth, away);
  vPetal = grain * headed > 0.5 ? vec3(p.y, p.x + p.z, -1.0) : vec3(p.xz, flower * headed);
  vec3 local;
  if (headed > 0.5) {
    local = vec3(aSeat.z * 0.12 + p.x * scale * girth, 0.0, p.z * scale * girth);
    local.y = grown * 1.02 + p.y * scale * (grain > 0.5 ? mix(5.6, 3.4, away) : 1.0);
    if (flower < 0.5 && grain < 0.5) local.y = -2.0;
    if (flower > 0.5) local.y = grown * 1.02 + p.y * scale * 0.2;
  } else {
    local = vec3(p.x * girth, up * grown, p.z * girth);
    local.xz += aBlade.yz * up * up * grown * 0.55;
  }
  local.xz = vec2(local.x * c + local.z * s, -local.x * s + local.z * c);
  if (flower * headed > 0.5) {
    vec2 toward = normalize(cameraPosition.xz - q);
    vec2 petal = vec2(p.x * c + p.z * s, -p.x * s + p.z * c) * scale * girth;
    local.y -= dot(petal, toward) * 0.95;
  }
  vec3 world = vec3(q.x, field.r - 0.03, q.y) + local;
  vec3 g = gust(vec3(q.x, 0.0, q.y));
  float bendy = clamp(local.y, 0.0, 1.6);
  world.xz += g.xz * bendy * bendy * 0.34;
  world.y -= dot(g.xz, g.xz) * bendy * 0.08;
  if (grown < 0.02) world.y -= 6.0;
  vWorld = world;
  vNormalW = normalize(vec3(texture2D(uField, (q + vec2(-2.6, 0.0) + uPatch.w) / (uPatch.w * 2.0)).r - texture2D(uField, (q + vec2(2.6, 0.0) + uPatch.w) / (uPatch.w * 2.0)).r, 5.2, texture2D(uField, (q + vec2(0.0, -2.6) + uPatch.w) / (uPatch.w * 2.0)).r - texture2D(uField, (q + vec2(0.0, 2.6) + uPatch.w) / (uPatch.w * 2.0)).r));
  float wave = texture2D(uNoise, q * 0.009 - uWind.xy * uTime * 0.07).r;
  vec3 tone = mix(turfColour(q, far), woodColour(far) * 1.25, wood);
  tone = mix(tone, heathColour(far, mid), heath);
  tone = mix(tone, mix(vec3(0.150, 0.165, 0.070), mix(vec3(0.300, 0.105, 0.270), vec3(0.440, 0.195, 0.410), r2), smoothstep(0.25, 0.75, headed > 0.5 ? 1.0 : up)), ling);
  tone = mix(tone, cornColour(q, wave), grain);
  float tip = headed > 0.5 ? 1.0 : up;
  tone *= mix(mix(0.66, 0.97, away), 1.0 + mix(0.34, 0.14, away) * r2, tip);
  if (grain > 0.5) tone *= mix(mix(vec3(0.40, 0.36, 0.34), vec3(0.84 + 0.20 * r1), smoothstep(0.0, 0.85, tip)), vec3(1.0), away);
  vAway = away;
  if (headed > 0.5 && grain > 0.5) tone *= mix(vec3(0.98, 0.84, 0.66), vec3(1.12, 1.06, 0.92), away);
  if (headed > 0.5 && flower > 0.5) tone = r2 < 0.62 ? vec3(0.86, 0.86, 0.80) : r2 < 0.86 ? vec3(0.86, 0.66, 0.06) : vec3(0.52, 0.30, 0.66);
  vTone = tone;
  vUp = tip;
  vHead = headed;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`

const MEADOW_FRAGMENT = `
varying vec3 vTone;
varying float vUp;
varying float vHead;
varying float vAway;
varying vec3 vPetal;
void main() {
  vec3 tone = vTone;
  if (vPetal.z > 0.5) {
    float out1 = length(vPetal.xy);
    float round1 = abs(cos(atan(vPetal.y, vPetal.x) * 2.5));
    if (out1 > mix(0.36 + 0.34 * sqrt(round1), 0.70, vAway)) discard;
    float eye = smoothstep(0.20, 0.15, out1);
    tone = mix(tone * (0.74 + 0.36 * smoothstep(0.12, 0.6, out1)), tone.b > 0.5 ? vec3(0.86, 0.58, 0.05) : vec3(0.42, 0.22, 0.04), eye * (1.0 - vAway));
  }
  if (vPetal.z < -0.5) tone *= mix(0.62 + 0.62 * abs(sin(vPetal.x * 15.0 + abs(vPetal.y) * 2.4)), 1.0, vAway);
  vec3 lit = light(tone, normalize(vNormalW), mix(mix(0.62, 0.98, vAway), 1.0, vUp), 0.3, 0.55 * vUp);
  gl_FragColor = finish(lit);
}`

const clump = (blades: number, name: string) => {
  const random = seeded(name)
  const positions: number[] = []
  const info: number[] = []
  const indices: number[] = []
  for (let blade = 0; blade < blades; blade += 1) {
    const angle = (blade / blades) * Math.PI * 2 + random()
    const x = Math.cos(angle) * (0.05 + random() * 0.14)
    const z = Math.sin(angle) * (0.05 + random() * 0.14)
    const side = angle + Math.PI / 2 + (random() - 0.5)
    const lean = [Math.cos(angle) * (0.4 + random() * 0.7), Math.sin(angle) * (0.4 + random() * 0.7)]
    const tall = 0.7 + random() * 0.3
    const start = positions.length / 3
    for (const [y, w] of [[0, 0.026], [0.55, 0.021]]) for (const edge of [-1, 1]) {
      positions.push(x + Math.cos(side) * w * edge, y * tall, z + Math.sin(side) * w * edge)
      info.push(0, lean[0], lean[1])
    }
    positions.push(x, tall, z)
    info.push(0, lean[0], lean[1])
    indices.push(start, start + 1, start + 2, start + 1, start + 3, start + 2, start + 2, start + 3, start + 4)
  }
  const start = positions.length / 3
  for (const [x, y, z] of [[0, 1, 0], [0, -1, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1]]) { positions.push(x, y * 0.6, z); info.push(1, 0, 0) }
  for (let index = 0; index < 4; index += 1) {
    const a = start + 2 + index
    const b = start + 2 + ((index + 1) % 4)
    indices.push(start, b, a, start + 1, a, b)
  }
  return { positions, info, indices }
}

export type Meadow = ReturnType<typeof createMeadow>

export const createMeadow = (air: Air, ink: THREE.Texture, density: number) => {
  const group = new THREE.Group()
  const field = { value: null as THREE.Texture | null }
  const layers = [
    { cell: 0.34, count: Math.round(176 * density), scale: 1, until: 58, blades: 6 },
    { cell: 1.05, count: Math.round(200 * density), scale: 1.25, until: 170, blades: 6 },
  ].map((spec, slot) => {
    const { positions, info, indices } = clump(spec.blades, `clump-${slot}`)
    const geometry = new THREE.InstancedBufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(positions.map((_, index) => (index % 3 === 1 ? 1 : 0)), 3))
    geometry.setAttribute('aBlade', new THREE.Float32BufferAttribute(info, 3))
    geometry.setIndex(indices)
    const seats: number[] = []
    const half = spec.count / 2
    const random = seeded(`seat-${slot}`)
    for (let j = 0; j < spec.count; j += 1) for (let i = 0; i < spec.count; i += 1) {
      const x = i - half
      const z = j - half
      if (Math.hypot(x, z) > half) continue
      seats.push(x, z, random() - 0.5, random())
    }
    geometry.setAttribute('aSeat', new THREE.InstancedBufferAttribute(new Float32Array(seats), 4))
    geometry.instanceCount = seats.length / 4
    const patch = { value: new THREE.Vector4(0, 0, 0, 1) }
    const { surface, depth } = paint({ air, vertex: `${EARTH}\n${MEADOW_VERTEX}`, fragment: MEADOW_FRAGMENT, side: THREE.DoubleSide, uniforms: { uField: field, uInk: { value: ink }, uPatch: patch, uSpread: { value: new THREE.Vector3(spec.cell, half, spec.scale) } } })
    depth.dispose()
    const mesh = new THREE.Mesh(geometry, surface)
    mesh.frustumCulled = false
    mesh.visible = false
    group.add(mesh)
    return { spec, mesh, patch, half: half * spec.cell }
  })
  return {
    group,
    lay: (texture: THREE.Texture, half: number) => { field.value = texture; for (const layer of layers) layer.patch.value.w = half },
    follow: (eye: THREE.Vector3, yaw: number, d: number) => {
      for (const layer of layers) {
        layer.mesh.visible = d < layer.spec.until && field.value !== null
        if (!layer.mesh.visible) continue
        const ahead = layer.half * 0.62
        layer.patch.value.x = eye.x - Math.sin(yaw) * ahead
        layer.patch.value.y = eye.z - Math.cos(yaw) * ahead
      }
    },
    dispose: () => { for (const layer of layers) { layer.mesh.geometry.dispose(); (layer.mesh.material as THREE.Material).dispose() } },
  }
}
