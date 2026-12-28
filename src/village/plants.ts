import * as THREE from 'three'
import type { PlayerColor } from '../game/types'
import { seeded } from './noise'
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
    for (let bloom = 0; bloom < 9; bloom += 1) {
      const angle = bloom * 2.39996
      const far = Math.sqrt((bloom + 0.4) / 9) * 84
      const x = Math.cos(angle) * far
      const y = Math.sin(angle) * far
      const size2 = 15 + random() * 8
      for (let petal = 0; petal < 5; petal += 1) {
        const turn = (petal / 5) * Math.PI * 2 + bloom
        context.fillStyle = `rgb(255, ${Math.round((0.62 + random() * 0.38) * 255)}, 255)`
        context.beginPath()
        context.ellipse(x + Math.cos(turn) * size2 * 0.55, y + Math.sin(turn) * size2 * 0.55, size2 * 0.62, size2 * 0.54, turn, 0, Math.PI * 2)
        context.fill()
      }
      context.fillStyle = 'rgb(255, 30, 60)'
      context.beginPath()
      context.arc(x, y, size2 * 0.27, 0, Math.PI * 2)
      context.fill()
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

const core = (shape: Soft, at: THREE.Vector3, rx: number, ry: number, rz: number, shade: number, sway: number, detail = 1) => {
  const ball = new THREE.IcosahedronGeometry(1, detail)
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

const skirt = (shape: Soft, y: number, reach: number, tall: number, shade: number, sway: number, sides = 9) => {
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

const pine = (name: string, height: number, spread: number, lean: boolean) => {
  const random = seeded(name)
  const shape = softShape()
  if (!lean) trunk(shape, height * 0.96, 0.24, 0.04)
  const tiers = lean ? 5 : 10
  for (let tier = 0; tier < tiers; tier += 1) {
    const t = tier / (tiers - 1)
    const y = height * (0.12 + t * 0.80)
    const reach = spread * Math.pow(1 - t, 0.86) * (0.84 + random() * 0.32) + 0.22
    skirt(shape, y - reach * 0.14, reach * (lean ? 1.05 : 0.74), height * (lean ? 0.27 : 0.14), 0.3 + t * 0.55, t, lean ? 6 : 9)
    if (lean) continue
    const count = Math.max(4, Math.round(9 - t * 5))
    for (let index = 0; index < count; index += 1) {
      const angle = ((index + random() * 0.6 + tier * 0.37) / count) * Math.PI * 2
      const out = new THREE.Vector3(Math.cos(angle), 0.62, Math.sin(angle))
      const at = new THREE.Vector3(Math.cos(angle) * reach * 0.60, y - reach * (0.06 + random() * 0.1), Math.sin(angle) * reach * 0.60)
      card(shape, at, out, reach * 1.2 + 0.5, (random() - 0.5) * 0.4, [1, 0], 0.5 + t * 0.4, 0.3 + t * 0.7, 0.8)
    }
  }
  return finishSoft(shape)
}

const broad = (name: string, height: number, spread: number, lean: boolean) => {
  const random = seeded(name)
  const shape = softShape()
  trunk(shape, height * 0.6, 0.30, 0.13, 0.3)
  const count = lean ? 5 : 9
  const lobes = Array.from({ length: count }, (_, index) => {
    const angle = (index / (count - 1)) * Math.PI * 2 + random()
    const middle = index === count - 1
    const high = index % 2
    return {
      at: new THREE.Vector3(middle ? 0.2 : Math.cos(angle) * spread * (high ? 0.36 : 0.56), height * (middle ? 0.82 : 0.44 + high * 0.2 + random() * 0.1), middle ? 0 : Math.sin(angle) * spread * (high ? 0.36 : 0.56)),
      r: spread * (middle ? 0.46 : 0.36 + random() * 0.14) * (lean ? 1.22 : 1),
    }
  })
  for (const lobe of lobes) {
    core(shape, lobe.at, lobe.r * (lean ? 1 : 0.80), lobe.r * (lean ? 0.88 : 0.70), lobe.r * (lean ? 1 : 0.80), 0.45, 0.5)
    if (lean) continue
    for (let index = 0; index < 20; index += 1) {
      const y = 1 - (index / 19) * 1.7
      const ring = Math.sqrt(Math.max(0, 1 - y * y))
      const angle = index * 2.39996 + random()
      const out = new THREE.Vector3(Math.cos(angle) * ring, y, Math.sin(angle) * ring)
      const at = lobe.at.clone().addScaledVector(out, lobe.r * (0.78 + random() * 0.16))
      card(shape, at, out.clone().multiplyScalar(0.7).add(at.clone().setY(at.y - height * 0.5).normalize().multiplyScalar(0.5)), lobe.r * (0.95 + random() * 0.3), random() * 6.28, [0, 0], 0.35 + 0.65 * Math.max(0, (at.y - height * 0.3) / (height * 0.7)), 0.8, 0.5)
    }
  }
  return finishSoft(shape)
}

const bush = (name: string, lean: boolean) => {
  const random = seeded(name)
  const shape = softShape()
  core(shape, new THREE.Vector3(0, 0.5, 0), lean ? 0.98 : 0.78, lean ? 0.86 : 0.70, lean ? 1.0 : 0.80, 0.45, 0.2, lean ? 0 : 1)
  if (lean) return finishSoft(shape)
  for (let index = 0; index < 22; index += 1) {
    const y = 1 - (index / 21) * 1.3
    const ring = Math.sqrt(Math.max(0, 1 - y * y))
    const angle = index * 2.39996 + random() * 0.6
    const out = new THREE.Vector3(Math.cos(angle) * ring, y, Math.sin(angle) * ring)
    card(shape, new THREE.Vector3(out.x * 0.78, 0.52 + out.y * 0.62, out.z * 0.80), out, 0.72 + random() * 0.26, random() * 6.28, [0, 1], 0.4 + 0.6 * (y * 0.5 + 0.5), 0.5, 0.5)
  }
  return finishSoft(shape)
}

const hedgerow = (name: string, lean: boolean) => {
  const random = seeded(name)
  const shape = softShape()
  const from = shape.positions.length / 3
  const half = 1.12
  for (const side of [-1, 1]) for (const [x, y] of [[-half, -0.7], [half, -0.7], [half, 0.52], [-half, 0.52]]) {
    shape.positions.push(side * (y > 0 ? 0.33 : 0.42), y, x)
    shape.normals.push(side, 0.12, 0)
    shape.uvs.push(x, y)
    shape.info.push(3, y > 0 ? 1 : 0.45, 0)
  }
  shape.indices.push(from, from + 1, from + 2, from, from + 2, from + 3, from + 4, from + 5, from + 6, from + 4, from + 6, from + 7)
  for (const z of lean ? [0] : [-0.62, 0, 0.62]) core(shape, new THREE.Vector3(0, 0.86, z), lean ? 0.56 : 0.42, 0.52, lean ? 1.3 : 0.52, 0.5, 0.2, 1)
  if (lean) return finishSoft(shape)
  for (let index = 0; index < 34; index += 1) {
    const across = -1.25 + random() * 2.5
    const angle = (index / 34) * Math.PI * 1.36 - Math.PI * 0.18
    const out = new THREE.Vector3(Math.cos(angle), Math.sin(angle), (random() - 0.5) * 0.7).normalize()
    card(shape, new THREE.Vector3(Math.cos(angle) * 0.50, 0.80 + Math.sin(angle) * 0.50 + random() * 0.08, across), out, 0.62 + random() * 0.24, random() * 6.28, [0, 1], 0.42 + 0.58 * Math.max(0, out.y * 0.5 + 0.5), 0.4, 0.5)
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
  float hedge = step(0.5, aLook.w);
  float rise = 1.0 + uRise * hedge * 0.95;
  vec3 local = position * size * vec3(rise, rise, 1.0);
  vec3 world = vec3(aSpot.x + local.x * c + local.z * s, aSpot.y + local.y, aSpot.z - local.x * s + local.z * c);
  vec3 g = gust(aSpot.xyz);
  float h = max(local.y, 0.0);
  world += g * h * h * 0.0046 * aInfo.z * mix(1.0, 7.0, hedge);
  world.xz += vec2(sin(uTime * 1.7 + world.x * 1.3 + world.y), cos(uTime * 1.4 + world.z * 1.3)) * 0.035 * step(0.5, aInfo.x) * uWind.z;
  vWorld = world;
  vTall = clamp(position.y / 10.0, 0.0, 1.0);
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
  } else if (vInfo.x > 2.5) {
    vec2 st = vec2(vWorld.x * 0.7 + vWorld.z * 0.7, vWorld.y) * 2.3;
    st.x += floor(st.y * 1.35) * 0.47;
    vec2 cell = fract(vec2(st.x, st.y * 1.35)) - 0.5;
    float id = fract(sin(dot(floor(vec2(st.x, st.y * 1.35)), vec2(12.99, 78.23))) * 43758.5);
    float gap = smoothstep(0.50, 0.34, max(abs(cell.x) * 0.98, abs(cell.y)));
    c = mix(vec3(0.25, 0.24, 0.21), mix(vec3(0.56, 0.55, 0.51), vec3(0.74, 0.73, 0.69), id), gap);
    n = normalize(n + vec3(cell.x, cell.y, cell.x) * 0.55 * (1.0 - uRise));
    ao = vInfo.y;
    if (dot(vBloom, vec3(1.0)) > 0.02) c = mix(c, vBloom, uRise * 0.5);
  } else {
    float tint = vLook.y;
    vec3 deep = vLook.z < 0.5 ? vec3(0.026, 0.062, 0.030) : vec3(0.050, 0.108, 0.026);
    vec3 crisp = vLook.z < 0.5 ? vec3(0.088, 0.165, 0.058) : vec3(0.195, 0.290, 0.062);
    bool blooming = dot(vBloom, vec3(1.0)) > 0.02;
    float clump = texture2D(uNoise, vWorld.xz * 0.11 + vWorld.y * 0.07).r;
    if (vInfo.x > 1.5) {
      float h = clamp(n.y * 0.5 + 0.5, 0.0, 1.0);
      float dapple = texture2D(uNoise, vWorld.xz * 0.34 + vWorld.y * 0.29).g;
      c = mix(deep, crisp, clamp(vInfo.y * 0.25 + h * 0.42 + (tint - 0.5) * 0.45 + (clump - 0.5) * 0.4 + (dapple - 0.5) * 0.9, 0.0, 1.0));
      if (blooming) c = mix(c, vBloom * 0.95, smoothstep(0.50, 0.58, texture2D(uNoise, vWorld.xz * 0.9 + vWorld.y * 0.7).g) * 0.9);
      ao = (0.42 + 0.52 * h) * (0.78 + 0.44 * dapple);
      n = normalize(n + vec3(dapple - 0.5, 0.0, clump - 0.5) * 0.9);
      through = 0.4;
    } else {
      vec4 leaf = texture2D(uLeaf, vUv);
      float width = max(fwidth(leaf.r), 0.0001);
      alpha = clamp((leaf.r - 0.42) / width + 0.5, 0.0, 1.0);
      if (alpha < 0.08) discard;
      c = mix(deep, crisp, clamp((leaf.g - 0.5) * 0.7 + vInfo.y * 0.72 + (tint - 0.5) * 0.45 + (clump - 0.5) * 0.3, 0.0, 1.0));
      if (blooming) c = mix(c, vBloom * (0.62 + 0.48 * leaf.g), smoothstep(0.35, 0.65, leaf.b));
      else c = mix(c, crisp * 0.9, smoothstep(0.35, 0.65, leaf.b));
      ao = mix(0.50, 1.0, vInfo.y);
      through = 0.75;
    }
    if (blooming) c = mix(c, vBloom, (0.04 + 0.74 * uRise) * step(0.5, vLook.w));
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

export type Plant = { x: number; y: number; z: number; yaw: number; size: number; tint: number; leaf: number; hedge: number; bloom: [number, number, number] }


export type Plants = ReturnType<typeof createPlants>

export const createPlants = (air: Air) => {
  const group = new THREE.Group()
  const leaf = buildLeaves()
  const { surface, depth } = paint({ air, vertex: PLANT_VERTEX, fragment: PLANT_FRAGMENT, uniforms: { uLeaf: { value: leaf } }, cutout: CUT, side: THREE.DoubleSide, coverage: true })
  const make = (near: THREE.BufferGeometry, far: THREE.BufferGeometry, capacity: number, close: number) => {
    const layer = (source: THREE.BufferGeometry, size: number) => {
      const geometry = new THREE.InstancedBufferGeometry()
      for (const name of Object.keys(source.attributes)) geometry.setAttribute(name, source.attributes[name])
      geometry.setIndex(source.index)
      const attribute = (width: number) => new THREE.InstancedBufferAttribute(new Float32Array(size * width), width).setUsage(THREE.DynamicDrawUsage)
      const spot = attribute(4)
      const look = attribute(4)
      const bloom = attribute(3)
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
        const count = Math.min(size, plants.length)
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
    const fine = layer(near, close)
    const light = layer(far, capacity)
    let all: Plant[] = []
    return {
      layers: [fine, light],
      stock: (plants: Plant[]) => { all = plants },
      split: (x: number, z: number, reach: number) => {
        const beside: Plant[] = []
        const beyond: Plant[] = []
        for (const plant of all) {
          const away = (plant.x - x) ** 2 + (plant.z - z) ** 2
          if (away < reach * reach && beside.length < close) beside.push(plant)
          else beyond.push(plant)
        }
        fine.fill(beside)
        light.fill(beyond)
      },
    }
  }
  const pines = [make(pine('pine-a', 12.5, 3.1, false), pine('pine-a', 12.5, 3.1, true), 2400, 260), make(pine('pine-b', 9.6, 2.7, false), pine('pine-b', 9.6, 2.7, true), 2400, 260)]
  const oaks = [make(broad('oak-a', 9.4, 4.2, false), broad('oak-a', 9.4, 4.2, true), 900, 70), make(broad('oak-b', 7.2, 3.5, false), broad('oak-b', 7.2, 3.5, true), 900, 70)]
  const bushes = [make(bush('bush-a', false), bush('bush-a', true), 4200, 700)]
  const hedges = [make(hedgerow('hedge-a', false), hedgerow('hedge-a', true), 3600, 500)]
  const stands = [...pines, ...oaks, ...bushes, ...hedges]
  const seen = { x: 1e9, z: 0, reach: -1 }
  const focus = (eye: THREE.Vector3, d: number) => {
    const reach = d > 260 ? 0 : 115
    if (reach === seen.reach && (reach === 0 || Math.hypot(eye.x - seen.x, eye.z - seen.z) < 14)) return
    Object.assign(seen, { x: eye.x, z: eye.z, reach })
    pines.forEach((set) => set.split(eye.x, eye.z, reach))
    oaks.forEach((set) => set.split(eye.x, eye.z, reach))
    bushes[0].split(eye.x, eye.z, reach * 0.8)
    hedges[0].split(eye.x, eye.z, reach * 0.9)
  }

  const sync = (stock: { pines: Plant[]; trees: Plant[]; shrubs: Plant[]; hedges: Plant[] }) => {
    pines.forEach((set, index) => set.stock(stock.pines.filter((_, slot) => slot % 2 === index)))
    oaks.forEach((set, index) => set.stock(stock.trees.filter((_, slot) => slot % 2 === index)))
    bushes[0].stock(stock.shrubs)
    hedges[0].stock(stock.hedges)
    seen.reach = -1
  }

  return {
    group,
    leaf,
    sync,
    focus,
    dispose: () => {
      for (const stand of stands) for (const layer of stand.layers) { layer.geometry.dispose(); layer.source.dispose() }
      leaf.dispose()
      surface.dispose()
      depth.dispose()
    },
  }
}
