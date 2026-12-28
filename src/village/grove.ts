import * as THREE from 'three'
import { paint, type Air } from './light'
import type { Plant } from './plants'
import { TREES, type Scans } from './scans'

const FIRS = [3, 5, 4, 5]
const BROAD = [0, 2, 1, 0]
const TALL: Record<number, number> = { 0: 8.6, 1: 7.4, 2: 10.4, 3: 14.6, 4: 12.4, 5: 9.4 }
const NEAR: Record<number, { file: string; slot: number; tall: number }> = {
  0: { file: 'near-island_tree_01', slot: 0, tall: 4.673 }, 1: { file: 'near-tree_small_02', slot: 1, tall: 4.47 }, 3: { file: 'near-fir_tree_01', slot: 2, tall: 18.892 },
}

const FAR_VERTEX = `
attribute vec4 aSpot;
attribute vec4 aLook;
uniform vec3 uSun;
varying vec2 vUvA;
varying vec2 vUvB;
varying vec3 vTree;
varying vec3 vSide;
varying vec3 vUp;
varying float vHigh;
flat varying int vRow;
void main() {
  vec3 to = cameraPosition - aSpot.xyz;
  float az = atan(to.x, to.z) - aSpot.w;
  float turn = fract(az / 6.28318531 + 1.0) * 8.0;
  float frame = floor(turn);
  vec3 dir = normalize(to);
  vec3 side = normalize(vec3(dir.z, 0.0, -dir.x));
  vec3 lift = normalize(mix(vec3(0.0, 1.0, 0.0), cross(dir, side), 0.62));
  vec2 cell = vec2(uv.x * 0.96 + 0.02, 1.0 - uv.y);
  vUvA = (vec2(mod(frame, 8.0), aLook.y) + cell) / 8.0;
  vUvB = (vec2(mod(frame + 1.0, 8.0), aLook.y) + cell) / 8.0;
  vTree = vec3(smoothstep(0.3, 0.7, turn - frame), aLook.z, aLook.w);
  vRow = int(aLook.y + 0.5);
  vec3 world = aSpot.xyz + side * position.x * aLook.x * 0.96 + lift * (position.y - 0.045) * aLook.x;
  vec3 g = gust(aSpot.xyz);
  world += g * position.y * position.y * aLook.x * 0.035;
  vWorld = world + uSun * aLook.x * 0.42;
  vHigh = position.y;
  vSide = side;
  vUp = lift;
  vNormalW = dir;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`

const FAR_CUT = `
uniform sampler2D uTrees;
varying vec2 vUvA;
varying vec2 vUvB;
varying vec3 vTree;
void cut() { if (mix(texture2D(uTrees, vUvA).a, texture2D(uTrees, vUvB).a, vTree.x) < 0.34) discard; }`

const FAR_FRAGMENT = `
uniform sampler2D uTrees;
uniform sampler2D uTreesN;
uniform vec3 uTreeMean[8];
varying vec2 vUvA;
varying vec2 vUvB;
varying vec3 vTree;
varying vec3 vSide;
varying vec3 vUp;
varying float vHigh;
flat varying int vRow;
void main() {
  vec4 t = mix(texture2D(uTrees, vUvA), texture2D(uTrees, vUvB), vTree.x);
  vec2 wide = fwidth(vUvA) * 3072.0;
  float lod = max(0.0, log2(max(wide.x, wide.y)));
  float a = t.a * (1.0 + lod * 0.30);
  float alpha = clamp((a - 0.42) / max(fwidth(a), 0.06) + 0.5, 0.0, 1.0);
  if (alpha < 0.06) discard;
  vec3 m = mix(texture2D(uTreesN, vUvA).rgb, texture2D(uTreesN, vUvB).rgb, vTree.x);
  vec2 xy = m.rg * 2.0 - 1.0;
  vec3 n = normalize(vSide * xy.x + vUp * xy.y + normalize(vNormalW) * sqrt(max(0.05, 1.0 - dot(xy, xy))) + vec3(0.0, 0.22, 0.0));
  bool fir = vRow > 2 && vRow < 6;
  float clump = texture2D(uNoise, vWorld.xz * 0.013).r;
  vec3 aim = fir ? mix(vec3(0.050, 0.108, 0.050), vec3(0.088, 0.160, 0.058), vTree.y) : mix(vec3(0.115, 0.205, 0.046), vec3(0.215, 0.310, 0.070), vTree.y);
  aim *= 0.80 + 0.44 * clump;
  vec3 ratio = clamp(t.rgb / uTreeMean[vRow], 0.0, 3.2);
  vec3 c = aim * mix(vec3(dot(ratio, vec3(0.3, 0.5, 0.2))), ratio, 0.8);
  float ao = m.b * mix(0.55, 1.0, smoothstep(0.0, 0.62, vHigh));
  vec3 lit = light(c, n, ao, 0.45, 0.8);
  gl_FragColor = vec4(develop(breathe(lit, vWorld)), alpha);
}`

const NEAR_VERTEX = `
attribute vec4 aSpot;
attribute vec4 aLook;
attribute vec4 aSkin;
attribute float aShade;
attribute float aPart;
varying vec2 vLeaf;
varying vec4 vSkin;
varying vec3 vTree;
varying float vPart;
void main() {
  float c = cos(aSpot.w), s = sin(aSpot.w);
  vec3 p = position * aLook.x;
  vec3 world = vec3(aSpot.x + p.x * c + p.z * s, aSpot.y + p.y, aSpot.z - p.x * s + p.z * c);
  vec3 g = gust(aSpot.xyz);
  float h = max(p.y, 0.0);
  world += g * h * h * 0.0030;
  world += vec3(sin(uTime * 1.9 + world.x * 1.7 + world.y), cos(uTime * 1.5 + world.z * 1.9), cos(uTime * 1.7 + world.y * 1.3)) * 0.030 * aPart * uWind.z;
  vLeaf = uv;
  vSkin = aSkin;
  vPart = aPart;
  vTree = vec3(aShade, aLook.z, aLook.y);
  vWorld = world;
  vNormalW = vec3(normal.x * c + normal.z * s, normal.y, -normal.x * s + normal.z * c);
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`

const NEAR_CUT = `
uniform sampler2D uLeaves;
varying vec2 vLeaf;
varying float vPart;
void cut() { if (vPart > 0.5 && texture2D(uLeaves, vLeaf).a < 0.4) discard; }`

const NEAR_FRAGMENT = `
uniform sampler2D uLeaves;
varying vec2 vLeaf;
varying vec4 vSkin;
varying vec3 vTree;
varying float vPart;
void main() {
  vec3 n = normalize(vNormalW);
  float alpha = 1.0;
  vec3 c;
  float through = 0.0;
  if (vPart > 0.5) {
    vec4 t = texture2D(uLeaves, vLeaf);
    float a = t.a;
    alpha = clamp((a - 0.42) / max(fwidth(a), 0.05) + 0.5, 0.0, 1.0);
    if (alpha < 0.06) discard;
    bool fir = vTree.z > 2.5;
    vec3 aim = fir ? mix(vec3(0.050, 0.108, 0.050), vec3(0.088, 0.160, 0.058), vTree.y) : mix(vec3(0.115, 0.205, 0.046), vec3(0.215, 0.310, 0.070), vTree.y);
    float l = dot(t.rgb, vec3(0.3, 0.5, 0.2)) / 0.13;
    c = aim * (0.45 + 0.62 * clamp(l, 0.0, 2.4)) * mix(vec3(1.0), t.rgb / max(dot(t.rgb, vec3(0.3, 0.5, 0.2)), 0.02), 0.25);
    through = 0.9;
  } else {
    float furrow = texture2D(uNoise, vec2(atan(n.x, n.z) * 0.9 + vWorld.x * 0.4, vWorld.y * 0.22)).g;
    float lichen = texture2D(uNoise, vWorld.xy * 0.5 + vWorld.zy * 0.4).r;
    c = vSkin.rgb * vSkin.rgb * mix(0.55, 1.5, smoothstep(0.3, 0.7, furrow));
    c = mix(c, vec3(0.30, 0.31, 0.24), smoothstep(0.60, 0.72, lichen) * 0.5);
    n = normalize(n + vec3(furrow - 0.5, 0.0, lichen - 0.5) * 0.8);
  }
  vec3 lit = light(c, n, mix(0.35, 1.0, vTree.x), 0.42, through);
  gl_FragColor = vec4(develop(breathe(lit, vWorld)), alpha);
}`

const crowd = (source: THREE.BufferGeometry, size: number) => {
  const geometry = new THREE.InstancedBufferGeometry()
  for (const name of Object.keys(source.attributes)) geometry.setAttribute(name, source.attributes[name])
  geometry.setIndex(source.index)
  const spot = new THREE.InstancedBufferAttribute(new Float32Array(size * 4), 4).setUsage(THREE.DynamicDrawUsage)
  const look = new THREE.InstancedBufferAttribute(new Float32Array(size * 4), 4).setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('aSpot', spot)
  geometry.setAttribute('aLook', look)
  geometry.instanceCount = 0
  return { geometry, spot, look, size }
}

type Tree = { x: number; y: number; z: number; yaw: number; tall: number; row: number; tint: number }

export const createGrove = (air: Air, scans: Scans, phone: boolean) => {
  const group = new THREE.Group()
  const leaves = { value: null as THREE.Texture | null }
  const quad = new THREE.PlaneGeometry(1, 1)
  quad.translate(0, 0.5, 0)
  const far = crowd(quad, 5200)
  const flat = paint({ air, vertex: FAR_VERTEX, fragment: FAR_FRAGMENT, cutout: FAR_CUT, uniforms: scans.trees, side: THREE.DoubleSide, coverage: true })
  const cards = new THREE.Mesh(far.geometry, flat.surface)
  cards.customDepthMaterial = flat.depth
  cards.castShadow = true
  cards.frustumCulled = false
  cards.visible = false
  group.add(cards)
  const solid = paint({ air, vertex: NEAR_VERTEX, fragment: NEAR_FRAGMENT, cutout: NEAR_CUT, uniforms: { uLeaves: leaves }, side: THREE.DoubleSide, coverage: true })
  const close = new Map<number, ReturnType<typeof crowd>>()
  let trees: Tree[] = []
  let alive = true
  let asked = false
  const seen = { x: 1e9, z: 0, reach: -1, near: 0 }

  const fetchNear = async () => {
    asked = true
    const blob = await (await fetch('/village/near.webp')).blob()
    const texture = new THREE.Texture(await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))
    texture.flipY = false
    texture.colorSpace = THREE.SRGBColorSpace
    texture.minFilter = THREE.LinearMipmapLinearFilter
    texture.anisotropy = 4
    texture.needsUpdate = true
    leaves.value = texture
    for (const [row, { file }] of Object.entries(NEAR)) {
      const raw = await (await fetch(`/village/${file}.bin`)).arrayBuffer()
      if (!alive) return
      const head = new DataView(raw)
      const vertices = head.getUint32(4, true)
      const count = head.getUint32(8, true)
      const scale = head.getFloat32(16, true)
      const from = 20
      const words = new Int16Array(raw.slice(from, from + vertices * 20))
      const bytes = new Int8Array(words.buffer)
      const plain = new Uint8Array(words.buffer)
      const position = new Float32Array(vertices * 3)
      const normal = new Float32Array(vertices * 3)
      const uv = new Float32Array(vertices * 2)
      const skin = new Float32Array(vertices * 4)
      const shade = new Float32Array(vertices)
      const part = new Float32Array(vertices)
      const seams = new Uint16Array(words.buffer)
      for (let index = 0; index < vertices; index += 1) {
        for (let axis = 0; axis < 3; axis += 1) {
          position[index * 3 + axis] = (words[index * 10 + axis] / 32767) * scale
          normal[index * 3 + axis] = bytes[index * 20 + 8 + axis] / 127
        }
        part[index] = words[index * 10 + 3]
        shade[index] = plain[index * 20 + 11] / 255
        uv[index * 2] = seams[index * 10 + 6] / 65535
        uv[index * 2 + 1] = seams[index * 10 + 7] / 65535
        for (let channel = 0; channel < 4; channel += 1) skin[index * 4 + channel] = plain[index * 20 + 16 + channel] / 255
      }
      const source = new THREE.BufferGeometry()
      source.setAttribute('position', new THREE.BufferAttribute(position, 3))
      source.setAttribute('normal', new THREE.BufferAttribute(normal, 3))
      source.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
      source.setAttribute('aSkin', new THREE.BufferAttribute(skin, 4))
      source.setAttribute('aShade', new THREE.BufferAttribute(shade, 1))
      source.setAttribute('aPart', new THREE.BufferAttribute(part, 1))
      source.setIndex(new THREE.BufferAttribute(new Uint32Array(raw.slice(from + vertices * 20, from + vertices * 20 + count * 4)), 1))
      const set = crowd(source, 24)
      const mesh = new THREE.Mesh(set.geometry, solid.surface)
      mesh.customDepthMaterial = solid.depth
      mesh.castShadow = true
      mesh.frustumCulled = false
      group.add(mesh)
      close.set(Number(row), set)
      seen.reach = -1
      await new Promise((resolve) => requestAnimationFrame(resolve))
    }
  }

  const put = (set: ReturnType<typeof crowd>, slot: number, tree: Tree, size: number) => {
    set.spot.setXYZW(slot, tree.x, tree.y, tree.z, tree.yaw)
    set.look.setXYZW(slot, size, tree.row, tree.tint, 0)
  }
  const seal = (set: ReturnType<typeof crowd>, count: number) => {
    set.geometry.instanceCount = count
    set.spot.needsUpdate = set.look.needsUpdate = true
  }

  return {
    group,
    get ready() { return scans.ready.trees },
    sync: (stock: { pines: Plant[]; trees: Plant[] }) => {
      const grow = (plants: Plant[], rows: number[], base: number) => plants.map((plant): Tree => {
        const row = plant.size < 0.55 ? (rows === FIRS ? 5 : 1) : rows[Math.min(rows.length - 1, Math.floor(((plant.tint * 13.7) % 1) * rows.length))]
        return { x: plant.x, y: plant.y, z: plant.z, yaw: plant.yaw, tall: TALL[row] * Math.max(0.34, plant.size * base) * (0.86 + ((plant.tint * 7.31) % 1) * 0.28), row, tint: plant.tint }
      })
      trees = [...grow(stock.pines, FIRS, 1.06), ...grow(stock.trees, BROAD, 1.12)]
      seen.reach = -1
    },
    focus: (eye: THREE.Vector3, d: number) => {
      if (!scans.ready.trees) return
      cards.visible = true
      if (!phone && d < 200 && !asked) void fetchNear().catch(() => undefined)
      const reach = d > 130 || !close.size ? 0 : 46
      if (seen.reach === reach && (reach === 0 || Math.hypot(eye.x - seen.x, eye.z - seen.z) < 6)) return
      Object.assign(seen, { x: eye.x, z: eye.z, reach })
      const near = new Map([...close.keys()].map((row) => [row, 0]))
      const ranked = reach ? trees.map((tree) => ({ tree, away: (tree.x - eye.x) ** 2 + (tree.z - eye.z) ** 2 })).filter(({ away }) => away < reach * reach).sort((left, right) => left.away - right.away).slice(0, 34) : []
      const taken = new Set<Tree>()
      for (const { tree } of ranked) {
        const row = close.has(tree.row) ? tree.row : tree.row === 2 ? 0 : tree.row === 4 ? 3 : -1
        const set = close.get(row)
        const slot = near.get(row) ?? 0
        if (!set || slot >= set.size) continue
        put(set, slot, { ...tree, row }, tree.tall / NEAR[row].tall)
        near.set(row, slot + 1)
        taken.add(tree)
      }
      for (const [row, set] of close) seal(set, near.get(row) ?? 0)
      let slot = 0
      for (const tree of trees) {
        if (taken.has(tree) || slot >= far.size) continue
        put(far, slot, tree, (tree.tall * TREES[tree.row].cellHeight) / TREES[tree.row].plantHeight)
        slot += 1
      }
      seal(far, slot)
    },
    dispose: () => {
      alive = false
      quad.dispose()
      far.geometry.dispose()
      for (const set of close.values()) set.geometry.dispose()
      leaves.value?.dispose()
      for (const material of [flat.surface, flat.depth, solid.surface, solid.depth]) material.dispose()
    },
  }
}
