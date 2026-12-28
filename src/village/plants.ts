import * as THREE from 'three'
import type { GameDisplayState, PlayerColor } from '../game/types'
import type { HeightAt, Home } from './homes'
import { FOOTPRINT } from './homes'
import type { Ink } from './ink'
import { edgePoints, fbm2, lanePoint, noise2, seeded, type Land } from './land'
import { paint, type Air } from './light'

const buildLeaves = () => {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')!
  context.fillStyle = '#000'
  context.fillRect(0, 0, size, size)
  const half = size / 2
  const random = seeded('leaves')
  const leaf = (x: number, y: number, length: number, width: number, angle: number, shade: number, bloom = 0) => {
    context.save()
    context.translate(x, y)
    context.rotate(angle)
    context.fillStyle = `rgb(255, ${Math.round(shade * 255)}, ${Math.round(bloom * 255)})`
    context.beginPath()
    context.moveTo(0, 0)
    context.quadraticCurveTo(length * 0.5, -width, length, 0)
    context.quadraticCurveTo(length * 0.5, width, 0, 0)
    context.fill()
    context.restore()
  }
  const cell = (cx: number, cy: number, body: () => void) => {
    context.save()
    context.beginPath()
    context.rect(cx * half + 3, cy * half + 3, half - 6, half - 6)
    context.clip()
    context.translate(cx * half + half / 2, cy * half + half / 2)
    body()
    context.restore()
  }
  cell(0, 0, () => {
    for (let index = 0; index < 150; index += 1) {
      const angle = random() * Math.PI * 2
      const far = Math.sqrt(random()) * 98
      leaf(Math.cos(angle) * far, Math.sin(angle) * far * 0.92, 20 + random() * 18, 7 + random() * 5, angle + (random() - 0.5) * 2, 0.45 + index / 330 + random() * 0.16)
    }
  })
  cell(1, 0, () => {
    for (let branch = 0; branch < 9; branch += 1) {
      const y = -92 + branch * 21
      const reach = 42 + branch * 8
      for (let index = 0; index < 34; index += 1) {
        const side = index % 2 ? 1 : -1
        const t = random()
        leaf(side * t * reach, y + t * 26, 24, 2.7, Math.PI / 2 - side * (0.35 + random() * 0.65), 0.42 + (1 - t) * 0.2 + random() * 0.34)
      }
    }
  })
  cell(0, 1, () => {
    for (let index = 0; index < 120; index += 1) {
      const angle = random() * Math.PI * 2
      const far = Math.sqrt(random()) * 98
      leaf(Math.cos(angle) * far, Math.sin(angle) * far, 16 + random() * 12, 6 + random() * 4, angle + (random() - 0.5) * 2.4, 0.4 + index / 300 + random() * 0.14)
    }
    for (let bloom = 0; bloom < 34; bloom += 1) {
      const angle = random() * Math.PI * 2
      const far = Math.sqrt(random()) * 100
      const x = Math.cos(angle) * far
      const y = Math.sin(angle) * far
      const size2 = 9 + random() * 7
      for (let petal = 0; petal < 5; petal += 1) leaf(x, y, size2, size2 * 0.55, (petal / 5) * Math.PI * 2 + bloom, 0.75 + random() * 0.25, 1)
    }
  })
  cell(1, 1, () => {
    for (let index = 0; index < 26; index += 1) {
      const x = (random() - 0.5) * 130
      const lean = (random() - 0.5) * 0.5
      leaf(x, 122, 150 + random() * 80, 4.2, -Math.PI / 2 + lean, 0.45 + random() * 0.4)
    }
  })
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.NoColorSpace
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.anisotropy = 4
  return texture
}

type Soft = { positions: number[]; normals: number[]; uvs: number[]; info: number[]; indices: number[] }
const softShape = (): Soft => ({ positions: [], normals: [], uvs: [], info: [], indices: [] })

const card = (shape: Soft, at: THREE.Vector3, out: THREE.Vector3, size: number, roll: number, tile: [number, number], shade: number, sway: number, bend = 0, upright = false) => {
  const right = new THREE.Vector3()
  const up = new THREE.Vector3()
  const face = out.clone().normalize()
  if (upright) face.y *= 0.25
  face.normalize()
  right.crossVectors(Math.abs(face.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), face).normalize()
  up.crossVectors(face, right).normalize()
  const c = Math.cos(roll)
  const s = Math.sin(roll)
  const axisX = right.clone().multiplyScalar(c).addScaledVector(up, s)
  const axisY = up.clone().multiplyScalar(c).addScaledVector(right, -s)
  const start = shape.positions.length / 3
  for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const p = at.clone().addScaledVector(axisX, (u * size) / 2).addScaledVector(axisY, (v * size) / 2).addScaledVector(face, -bend * Math.abs(u) * size * 0.2)
    shape.positions.push(p.x, p.y, p.z)
    const n = out.clone().normalize().multiplyScalar(0.82).addScaledVector(axisX, u * 0.26).addScaledVector(axisY, v * 0.26).normalize()
    shape.normals.push(n.x, n.y, n.z)
    shape.uvs.push((tile[0] + 0.02 + (u * 0.5 + 0.5) * 0.96) / 2, 1 - (tile[1] + 0.02 + (0.5 - v * 0.5) * 0.96) / 2)
    shape.info.push(1, shade, sway)
  }
  shape.indices.push(start, start + 1, start + 2, start, start + 2, start + 3)
}

const trunk = (shape: Soft, height: number, base: number, tip: number, lean = 0) => {
  const start = shape.positions.length / 3
  const sides = 7
  const rows = [0, 0.06, 0.4, 1]
  for (const row of rows) for (let side = 0; side <= sides; side += 1) {
    const angle = (side / sides) * Math.PI * 2
    const flare = row === 0 ? 1.7 : row === 0.06 ? 1.15 : 1
    const r = (base + (tip - base) * row) * flare
    shape.positions.push(Math.cos(angle) * r + lean * row * row, row === 0 ? -0.8 : row * height, Math.sin(angle) * r)
    shape.normals.push(Math.cos(angle), 0.1, Math.sin(angle))
    shape.uvs.push(side / sides, row)
    shape.info.push(0, 0.6, row * 0.3)
  }
  for (let row = 0; row < rows.length - 1; row += 1) for (let side = 0; side < sides; side += 1) {
    const a = start + row * (sides + 1) + side
    shape.indices.push(a, a + sides + 1, a + 1, a + 1, a + sides + 1, a + sides + 2)
  }
}

const core = (shape: Soft, at: THREE.Vector3, rx: number, ry: number, rz: number, shade: number, sway: number) => {
  const ball = new THREE.IcosahedronGeometry(1, 1)
  const position = ball.getAttribute('position')
  const start = shape.positions.length / 3
  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index)
    const y = position.getY(index)
    const z = position.getZ(index)
    shape.positions.push(at.x + x * rx, at.y + y * ry, at.z + z * rz)
    shape.normals.push(x, y, z)
    shape.uvs.push(0, 0)
    shape.info.push(2, shade, sway)
    shape.indices.push(start + index)
  }
  ball.dispose()
}

const skirt = (shape: Soft, y: number, reach: number, tall: number, shade: number, sway: number) => {
  const sides = 10
  const start = shape.positions.length / 3
  for (let side = 0; side <= sides; side += 1) {
    const angle = (side / sides) * Math.PI * 2
    const r = reach * (side % 2 ? 0.88 : 1.04)
    for (const top of [0, 1]) {
      shape.positions.push(Math.cos(angle) * r * (1 - top * 0.97), y + top * tall, Math.sin(angle) * r * (1 - top * 0.97))
      shape.normals.push(Math.cos(angle) * 0.85, 0.52, Math.sin(angle) * 0.85)
      shape.uvs.push(0, 0)
      shape.info.push(2, shade * (0.55 + top * 0.45), sway)
    }
  }
  for (let side = 0; side < sides; side += 1) {
    const a = start + side * 2
    shape.indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3)
  }
}

const finishSoft = (shape: Soft) => {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(shape.positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(shape.normals, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(shape.uvs, 2))
  geometry.setAttribute('aInfo', new THREE.Float32BufferAttribute(shape.info, 3))
  geometry.setIndex(shape.indices)
  return geometry
}

const pine = (name: string, height: number, spread: number) => {
  const random = seeded(name)
  const shape = softShape()
  trunk(shape, height * 0.96, 0.34, 0.05)
  const tiers = 9
  for (let tier = 0; tier < tiers; tier += 1) {
    const t = tier / (tiers - 1)
    const y = height * (0.17 + t * 0.78)
    const reach = spread * Math.pow(1 - t, 0.82) * (0.86 + random() * 0.28) + 0.35
    skirt(shape, y - reach * 0.12, reach * 0.80, height * 0.15, 0.3 + t * 0.5, t)
    const count = Math.max(4, Math.round(8 - t * 4))
    for (let index = 0; index < count; index += 1) {
      const angle = ((index + random() * 0.6 + tier * 0.37) / count) * Math.PI * 2
      const out = new THREE.Vector3(Math.cos(angle), 0.62, Math.sin(angle))
      const at = new THREE.Vector3(Math.cos(angle) * reach * 0.58, y - reach * 0.10, Math.sin(angle) * reach * 0.58)
      card(shape, at, out, reach * 1.14 + 0.7, (random() - 0.5) * 0.3, [1, 0], 0.55 + t * 0.4, 0.3 + t * 0.7, 0.8)
    }
  }
  return finishSoft(shape)
}

const broad = (name: string, height: number, spread: number) => {
  const random = seeded(name)
  const shape = softShape()
  trunk(shape, height * 0.6, 0.42, 0.18, 0.4)
  const lobes = Array.from({ length: 7 }, (_, index) => {
    const angle = (index / 6) * Math.PI * 2 + random()
    const middle = index === 6
    return {
      at: new THREE.Vector3(middle ? 0.3 : Math.cos(angle) * spread * 0.5, height * (middle ? 0.8 : 0.52 + random() * 0.16), middle ? 0 : Math.sin(angle) * spread * 0.5),
      r: spread * (middle ? 0.56 : 0.44 + random() * 0.12),
    }
  })
  for (const lobe of lobes) {
    core(shape, lobe.at, lobe.r * 0.90, lobe.r * 0.80, lobe.r * 0.90, 0.6, 0.5)
    for (let index = 0; index < 13; index += 1) {
      const y = 1 - (index / 12) * 1.55
      const ring = Math.sqrt(Math.max(0, 1 - y * y))
      const angle = index * 2.39996 + random()
      const out = new THREE.Vector3(Math.cos(angle) * ring, y, Math.sin(angle) * ring)
      const at = lobe.at.clone().addScaledVector(out, lobe.r * 0.8)
      card(shape, at, out.clone().multiplyScalar(0.7).add(at.clone().setY(at.y - height * 0.55).normalize().multiplyScalar(0.5)), lobe.r * 1.12, random() * 6.28, [0, 0], 0.4 + 0.6 * Math.max(0, (at.y - height * 0.35) / (height * 0.7)), 0.8, 0.6)
    }
  }
  return finishSoft(shape)
}

const bush = (name: string) => {
  const random = seeded(name)
  const shape = softShape()
  core(shape, new THREE.Vector3(0, 0.62, 0), 0.84, 0.74, 1.15, 0.5, 0.2)
  for (let index = 0; index < 13; index += 1) {
    const y = 0.98 - (index / 12) * 1.15
    const ring = Math.sqrt(Math.max(0, 1 - y * y))
    const angle = index * 2.39996 + random() * 0.6
    const out = new THREE.Vector3(Math.cos(angle) * ring, y, Math.sin(angle) * ring)
    card(shape, new THREE.Vector3(out.x * 0.74, 0.70 + out.y * 0.62, out.z * 1.02), out, 1.05, random() * 6.28, [0, 1], 0.4 + 0.6 * (y * 0.5 + 0.5), 0.5, 0.6)
  }
  return finishSoft(shape)
}

const PLANT_VERTEX = `
attribute vec3 aInfo;
attribute vec4 aSpot;
attribute vec4 aLook;
attribute vec3 aBloom;
varying vec2 vUv;
varying vec3 vInfo;
varying vec4 vLook;
varying vec3 vBloom;
varying float vTall;
void main() {
  vUv = uv;
  vInfo = aInfo;
  vLook = aLook;
  vBloom = aBloom;
  float c = cos(aSpot.w), s = sin(aSpot.w);
  float size = aLook.x;
  float rise = aLook.w > 0.5 ? 1.0 + uRise * 1.1 : 1.0;
  vec3 local = position * size * vec3(rise, mix(1.0, rise, 0.6), rise);
  vec3 world = vec3(aSpot.x + local.x * c + local.z * s, aSpot.y + local.y, aSpot.z - local.x * s + local.z * c);
  vec3 g = gust(aSpot.xyz);
  float h = max(local.y, 0.0);
  world += g * h * h * 0.0032 * aInfo.z * (aLook.w > 0.5 ? 6.0 : 1.0);
  world.xz += vec2(sin(uTime * 1.7 + world.x * 1.3 + world.y), cos(uTime * 1.4 + world.z * 1.3)) * 0.035 * step(0.5, aInfo.x) * uWind.z;
  vWorld = world;
  vTall = clamp(position.y / 12.0, 0.0, 1.0);
  vNormalW = vec3(normal.x * c + normal.z * s, normal.y, -normal.x * s + normal.z * c);
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`

const CUT = `
uniform sampler2D uLeaf;
varying vec2 vUv;
varying vec3 vInfo;
void cut() {
  if (vInfo.x > 0.5 && vInfo.x < 1.5 && texture2D(uLeaf, vUv).r < 0.45) discard;
}`

const PLANT_FRAGMENT = `
uniform sampler2D uLeaf;
varying vec2 vUv;
varying vec3 vInfo;
varying vec4 vLook;
varying vec3 vBloom;
varying float vTall;
void main() {
  vec3 n = normalize(vNormalW);
  float alpha = 1.0;
  vec3 c;
  float ao = 1.0;
  float through = 0.0;
  if (vInfo.x < 0.5) {
    float bark = texture2D(uNoise, vec2(vUv.x * 1.4, vWorld.y * 0.11)).g;
    c = mix(vec3(0.105, 0.075, 0.052), vec3(0.285, 0.195, 0.130), bark);
    ao = 0.55;
  } else {
    float tint = vLook.y;
    vec3 deep = vLook.z < 0.5 ? vec3(0.034, 0.075, 0.034) : vec3(0.062, 0.128, 0.026);
    vec3 crisp = vLook.z < 0.5 ? vec3(0.090, 0.165, 0.052) : vec3(0.175, 0.265, 0.050);
    bool blooming = dot(vBloom, vec3(1.0)) > 0.02;
    float clump = texture2D(uNoise, vWorld.xz * 0.11 + vWorld.y * 0.07).r;
    if (vInfo.x > 1.5) {
      float h = clamp(n.y * 0.5 + 0.5, 0.0, 1.0);
      c = mix(deep, crisp, clamp(vInfo.y * 0.35 + h * 0.45 + (tint - 0.5) * 0.5 + (clump - 0.5) * 0.5, 0.0, 1.0));
      if (blooming) c = mix(c, vBloom * 0.9, smoothstep(0.46, 0.54, texture2D(uNoise, vWorld.xz * 0.9 + vWorld.y * 0.7).g) * 0.9);
      ao = 0.45 + 0.5 * h;
      through = 0.4;
    } else {
      vec4 leaf = texture2D(uLeaf, vUv);
      float width = max(fwidth(leaf.r), 0.0001);
      alpha = clamp((leaf.r - 0.42) / width + 0.5, 0.0, 1.0);
      if (alpha < 0.08) discard;
      c = mix(deep, crisp, clamp((leaf.g - 0.5) * 0.45 + vInfo.y * 0.75 + (tint - 0.5) * 0.5 + (clump - 0.5) * 0.3, 0.0, 1.0));
      if (blooming) c = mix(c, vBloom * (0.75 + 0.35 * leaf.g), smoothstep(0.35, 0.65, leaf.b));
      ao = mix(0.55, 1.0, vInfo.y);
      through = 0.7;
    }
    if (blooming) c = mix(c, vBloom, (0.18 + 0.66 * uRise) * step(0.5, vLook.w));
  }
  vec3 lit = light(c, n, ao, 0.42, through);
  gl_FragColor = vec4(develop(breathe(lit, vWorld)), alpha);
}`

export const BLOSSOM: Record<PlayerColor, [number, number, number]> = {
  coral: [0.92, 0.10, 0.055],
  blue: [0.085, 0.24, 0.86],
  amber: [0.98, 0.56, 0.03],
  ivory: [0.96, 0.94, 0.88],
}

type Plant = { x: number; y: number; z: number; yaw: number; size: number; tint: number; leaf: number; hedge: number; bloom: [number, number, number] }

const NONE: [number, number, number] = [0, 0, 0]

export type Plants = ReturnType<typeof createPlants>

export const createPlants = (air: Air) => {
  const group = new THREE.Group()
  const leaf = buildLeaves()
  const { surface, depth } = paint({ air, vertex: PLANT_VERTEX, fragment: PLANT_FRAGMENT, uniforms: { uLeaf: { value: leaf } }, cutout: CUT, side: THREE.DoubleSide, coverage: true })
  const make = (source: THREE.BufferGeometry, capacity: number) => {
    const geometry = new THREE.InstancedBufferGeometry()
    for (const name of Object.keys(source.attributes)) geometry.setAttribute(name, source.attributes[name])
    geometry.setIndex(source.index)
    const spot = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
    const look = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
    const bloom = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3)
    geometry.setAttribute('aSpot', spot)
    geometry.setAttribute('aLook', look)
    geometry.setAttribute('aBloom', bloom)
    geometry.instanceCount = 0
    const mesh = new THREE.Mesh(geometry, surface)
    mesh.customDepthMaterial = depth
    mesh.castShadow = true
    mesh.frustumCulled = false
    group.add(mesh)
    const fill = (plants: Plant[]) => {
      const count = Math.min(capacity, plants.length)
      for (let index = 0; index < count; index += 1) {
        const plant = plants[index]
        spot.setXYZW(index, plant.x, plant.y, plant.z, plant.yaw)
        look.setXYZW(index, plant.size, plant.tint, plant.leaf, plant.hedge)
        bloom.setXYZ(index, ...plant.bloom)
      }
      geometry.instanceCount = count
      mesh.visible = count > 0
      spot.needsUpdate = look.needsUpdate = bloom.needsUpdate = true
    }
    return { fill, geometry, source }
  }
  const pines = [make(pine('pine-a', 17, 4.4), 420), make(pine('pine-b', 13.5, 3.8), 420)]
  const oaks = [make(broad('oak-a', 12.5, 5.6), 260), make(broad('oak-b', 9.5, 4.6), 260)]
  const bushes = [make(bush('bush-a'), 5200)]

  const sync = (land: Land, heightAt: HeightAt, ink: Ink, game: Pick<GameDisplayState, 'roadOwners' | 'players' | 'buildings'>, homes: Home[]) => {
    const near = (x: number, z: number, pad: number) => homes.some((home) => Math.hypot(home.x - x, home.z - z) < FOOTPRINT[home.kind].length * 0.5 + pad)
    const clear = (x: number, z: number, reach: number) => {
      for (let step = -1; step <= 2; step += 1) for (const side of [-1, 0, 1]) {
        const here = ink.read(x + side * reach * 0.7, z - step * reach)
        if (here.numeral > 0.08 || (step < 1 && here.track > 0.4)) return false
      }
      return true
    }
    const conifers: Plant[] = []
    const leafy: Plant[] = []
    const shrubs: Plant[] = []
    for (const plot of land.plots) {
      const random = seeded(`wood-${plot.tile.id}`)
      if (plot.terrain === 'lumber') {
        const spacing = 6.3
        for (let row = -10; row <= 10; row += 1) for (let column = -10; column <= 10; column += 1) {
          const x = plot.x + (column + (row % 2) * 0.5) * spacing + (random() - 0.5) * 4.2
          const z = plot.z + row * spacing * 0.87 + (random() - 0.5) * 4.2
          const depth = land.inside(plot, x, z)
          if (depth < 6 + noise2(x * 0.08, z * 0.08) * 7 || near(x, z, 3.5) || !clear(x, z, 3.6)) continue
          const leafEdge = depth < 17 && random() < 0.5
          const plant = { x, y: heightAt(x, z), z, yaw: random() * 6.28, size: 0.78 + random() * 0.5, tint: random(), leaf: leafEdge ? 1 : 0, hedge: 0, bloom: NONE }
          if (leafEdge) leafy.push({ ...plant, size: plant.size * 0.9 })
          else conifers.push(plant)
        }
        continue
      }
      const wanted = plot.terrain === 'wool' ? 13 : plot.terrain === 'grain' ? 7 : plot.terrain === 'ore' ? 9 : plot.terrain === 'brick' ? 8 : 3
      for (let tries = 0, placed = 0; tries < 90 && placed < wanted; tries += 1) {
        const angle = random() * Math.PI * 2
        const far = 34 + random() * 26
        const x = plot.x + Math.cos(angle) * far
        const z = plot.z + Math.sin(angle) * far
        const depth = land.inside(plot, x, z)
        if (depth < 5.5 || depth > 26 || near(x, z, 5) || !clear(x, z, 5.5) || heightAt(x, z) > 46) continue
        placed += 1
        const tree = { x, y: heightAt(x, z), z, yaw: random() * 6.28, size: 0.55 + random() * 0.6, tint: random(), leaf: 1, hedge: 0, bloom: NONE }
        if (plot.terrain === 'ore') conifers.push({ ...tree, leaf: 0 })
        else leafy.push(tree)
      }
      for (let tries = 0; tries < 46; tries += 1) {
        const x = plot.x + (random() - 0.5) * 128
        const z = plot.z + (random() - 0.5) * 128
        const depth = land.inside(plot, x, z)
        if (depth < 4.5 || (plot.terrain === 'grain' && depth > 9) || near(x, z, 3) || !clear(x, z, 3)) continue
        if (fbm2(x * 0.05, z * 0.05, 2) < 0.46) continue
        shrubs.push({ x, y: heightAt(x, z) - 0.15, z, yaw: random() * 6.28, size: 0.8 + random() * 0.9, tint: random(), leaf: 1, hedge: 0, bloom: plot.terrain === 'desert' || random() < 0.3 ? [0.95, 0.62, 0.05] : NONE })
      }
    }
    for (const [edgeId, playerId] of Object.entries(game.roadOwners)) {
      const color = game.players.find((player) => player.id === playerId)?.color ?? 'ivory'
      const random = seeded(`hedge-${edgeId}`)
      const { angle, length } = edgePoints(land.board, edgeId)
      const [from, to] = land.board.edges[edgeId].vertices.map((id) => (game.buildings[id] ? (game.buildings[id].type === 'city' ? 24 : 21) : 5))
      for (const side of [-1, 1]) for (let along = from; along < length - to; along += 1.45) {
        const point = lanePoint(land.board, edgeId, along / length)
        const off = (3.25 + (random() - 0.5) * 0.45) * side
        const x = point.x - Math.sin(angle) * off
        const z = point.z + Math.cos(angle) * off
        const y = heightAt(x, z)
        if (y < 8 || near(x, z, 0.8)) continue
        shrubs.push({ x, y: y - 0.12, z, yaw: Math.PI / 2 - angle + (random() - 0.5) * 0.5, size: 0.95 + random() * 0.25, tint: 0.35 + random() * 0.3, leaf: 1, hedge: 1, bloom: BLOSSOM[color] })
      }
    }
    pines.forEach((set, index) => set.fill(conifers.filter((_, slot) => slot % 2 === index)))
    oaks.forEach((set, index) => set.fill(leafy.filter((_, slot) => slot % 2 === index)))
    bushes[0].fill(shrubs)
  }

  return {
    group,
    leaf,
    sync,
    dispose: () => {
      for (const set of [...pines, ...oaks, ...bushes]) { set.geometry.dispose(); set.source.dispose() }
      leaf.dispose()
      surface.dispose()
      depth.dispose()
    },
  }
}
