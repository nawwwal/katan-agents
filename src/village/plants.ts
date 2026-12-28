import * as THREE from 'three'
import type { PlayerColor } from '../game/types'
import { seeded } from './noise'
import { paint, type Air } from './light'
import { createGrove } from './grove'
import type { Scans } from './scans'
import { RUBBLE, stoneScan } from './homes'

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
    for (let index = 0; index < 120; index += 1) {
      const angle = random() * Math.PI * 2
      const far = Math.pow(random(), 0.62) * 96
      leaf(Math.cos(angle) * far, Math.sin(angle) * far, 24 + random() * 14, 10 + random() * 6, angle + (random() - 0.5) * 2.6, 0.30 + index / 210 + random() * 0.14)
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
      const far = Math.sqrt((bloom + 0.4) / 9) * 82
      const x = Math.cos(angle) * far
      const y = Math.sin(angle) * far
      const size2 = 15 + random() * 9
      for (let petal = 0; petal < 5; petal += 1) {
        const turn = (petal / 5) * Math.PI * 2 + bloom
        const pale = 0.70 + random() * 0.30
        const throat = context.createRadialGradient(x, y, size2 * 0.2, x, y, size2 * 1.15)
        throat.addColorStop(0, 'rgb(255, 40, 255)')
        throat.addColorStop(0.55, `rgb(255, ${Math.round(pale * 200)}, 255)`)
        throat.addColorStop(1, `rgb(255, ${Math.round(pale * 255)}, 255)`)
        context.fillStyle = throat
        context.strokeStyle = 'rgb(255, 84, 255)'
        context.lineWidth = 0.9
        context.beginPath()
        context.ellipse(x + Math.cos(turn) * size2 * 0.55, y + Math.sin(turn) * size2 * 0.55, size2 * 0.62, size2 * 0.48, turn, 0, Math.PI * 2)
        context.fill()
        context.stroke()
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
  texture.anisotropy = 16
  return texture
}

type Soft = { positions: number[]; normals: number[]; uvs: number[]; info: number[]; indices: number[] }
const softShape = (): Soft => ({ positions: [], normals: [], uvs: [], info: [], indices: [] })

const card = (shape: Soft, at: THREE.Vector3, out: THREE.Vector3, size: number, roll: number, tile: [number, number], shade: number, sway: number, bend = 0, upright = false, glow?: THREE.Vector3) => {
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
    const n = (glow ?? out).clone().normalize().multiplyScalar(0.86).addScaledVector(axisX, u * 0.22).addScaledVector(axisY, v * 0.22).normalize()
    shape.normals.push(n.x, n.y, n.z)
    shape.uvs.push((tile[0] + 0.02 + (u * 0.5 + 0.5) * 0.96) / 2, 1 - (tile[1] + 0.02 + (0.5 - v * 0.5) * 0.96) / 2)
    shape.info.push(1, shade, sway)
  }
  shape.indices.push(start, start + 1, start + 2, start, start + 2, start + 3)
}

const blossom = (shape: Soft, at: THREE.Vector3, out: THREE.Vector3, size: number, roll: number, shade: number) => {
  const right = new THREE.Vector3().crossVectors(Math.abs(out.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), out).normalize()
  const up = new THREE.Vector3().crossVectors(out, right)
  const point = (angle: number, reach: number, lift: number, tone: number) => {
    const p = at.clone().addScaledVector(right, Math.cos(angle) * reach * size).addScaledVector(up, Math.sin(angle) * reach * size).addScaledVector(out, lift * size)
    const n = out.clone().addScaledVector(right, -Math.cos(angle) * 0.4 * reach).addScaledVector(up, -Math.sin(angle) * 0.4 * reach).normalize()
    shape.positions.push(p.x, p.y, p.z)
    shape.normals.push(n.x, n.y, n.z)
    shape.uvs.push(tone, 0)
    shape.info.push(4, shade, 0.4)
    return shape.positions.length / 3 - 1
  }
  for (let petal = 0; petal < 5; petal += 1) {
    const angle = roll + (petal / 5) * Math.PI * 2
    const lift = petal % 2 ? 0.10 : 0
    const a = point(angle, 0.10, 0, 0.10)
    const b = point(angle - 0.60, 0.62, 0.26 + lift, 0.58)
    const c = point(angle - 0.40, 0.98, 0.34 + lift, 0.88)
    const d = point(angle + 0.34, 1.02, 0.30 + lift, 1)
    const e = point(angle + 0.60, 0.62, 0.20 + lift, 0.66)
    shape.indices.push(a, b, c, a, c, d, a, d, e)
  }
  const eye = [0, 1, 2, 3].map((corner) => point(roll + corner * Math.PI / 2, 0.17, 0.16, 2))
  shape.indices.push(eye[0], eye[1], eye[2], eye[0], eye[2], eye[3])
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

const jitter = (out: THREE.Vector3, random: () => number, amount: number) => new THREE.Vector3(out.x + (random() - 0.5) * amount, out.y + (random() - 0.5) * amount, out.z + (random() - 0.5) * amount)

const broad = (name: string, height: number, spread: number, lean: boolean) => {
  const random = seeded(name)
  const shape = softShape()
  trunk(shape, height * 0.62, 0.30, 0.12, 0.3)
  const count = 10
  const heart = new THREE.Vector3(0.1, height * 0.58, 0)
  const lobes = Array.from({ length: count }, (_, index) => {
    const angle = index * 2.39996 + random() * 0.7
    const up = index / (count - 1)
    const ring = Math.sqrt(Math.max(0.03, 1 - Math.pow(up * 1.55 - 0.62, 2)))
    return {
      at: new THREE.Vector3(Math.cos(angle) * spread * 0.58 * ring + 0.1, height * (0.40 + up * 0.44 + (random() - 0.5) * 0.06), Math.sin(angle) * spread * 0.58 * ring),
      r: spread * (0.32 + random() * 0.16),
    }
  })
  for (const lobe of lobes) {
    core(shape, lobe.at, lobe.r * (lean ? 0.86 : 0.70), lobe.r * (lean ? 0.78 : 0.60), lobe.r * (lean ? 0.86 : 0.70), 0.18, 0.5, lean ? 0 : 1)
    const cards = lean ? 7 : 34
    for (let index = 0; index < cards; index += 1) {
      const y = 1 - (index / (cards - 1)) * 1.75
      const ring = Math.sqrt(Math.max(0, 1 - y * y))
      const angle = index * 2.39996 + random()
      const out = new THREE.Vector3(Math.cos(angle) * ring, y, Math.sin(angle) * ring)
      const at = lobe.at.clone().addScaledVector(out, lobe.r * (0.70 + random() * 0.30))
      const crown = at.clone().sub(heart).multiply(new THREE.Vector3(1, 1.3, 1)).normalize()
      const glow = out.clone().multiplyScalar(0.62).add(crown.clone().multiplyScalar(0.62))
      const lifted = Math.max(0, Math.min(1, (at.y - height * 0.3) / (height * 0.66)))
      card(shape, at, jitter(out, random, lean ? 0.3 : 1.1), lobe.r * (lean ? 1.55 : 0.82 + random() * 0.34), random() * 6.28, [0, 0], 0.16 + 0.62 * lifted + 0.22 * Math.max(0, out.y), 0.8, 0.5, false, glow)
    }
  }
  return finishSoft(shape)
}

const bush = (name: string, lean: boolean) => {
  const random = seeded(name)
  const shape = softShape()
  const mounds = [[0, 0.52, 0, 0.72], [0.52, 0.36, 0.22, 0.50], [-0.46, 0.40, -0.26, 0.54], [-0.12, 0.34, 0.54, 0.46]]
  for (const [mx, my, mz, r] of mounds) {
    const at = new THREE.Vector3(mx, my, mz)
    core(shape, at, r * (lean ? 0.82 : 0.74), r * (lean ? 0.80 : 0.72), r * (lean ? 0.82 : 0.74), 0.2, 0.2, lean ? 0 : 1)
    const cards = lean ? 3 : 15
    for (let index = 0; index < cards; index += 1) {
      const y = 1 - (index / (cards - 1)) * 1.3
      const ring = Math.sqrt(Math.max(0, 1 - y * y))
      const angle = index * 2.39996 + random() * 0.9
      const out = new THREE.Vector3(Math.cos(angle) * ring, y, Math.sin(angle) * ring)
      const spot = at.clone().addScaledVector(out, r * (0.72 + random() * 0.32))
      const glow = out.clone().multiplyScalar(0.6).add(spot.clone().setY(spot.y - 0.2).normalize().multiplyScalar(0.6))
      card(shape, spot, jitter(out, random, lean ? 0.3 : 0.9), r * (lean ? 1.7 : 0.92 + random() * 0.4), random() * 6.28, [0, lean || index % 3 === 0 ? 1 : 0], 0.24 + 0.62 * Math.max(0, y * 0.6 + 0.4) * Math.min(1, spot.y + 0.3), 0.5, 0.5, false, glow)
    }
  }
  return finishSoft(shape)
}

const cobble = (shape: Soft, side: number, along: number, high: number, wide: number, tall: number, proud: number, tone: number, turn: number) => {
  const start = shape.positions.length / 3
  const rings = [[1, 0], [0.80, 0.70], [0, 1]]
  const sides = 7
  for (const [reach, out] of rings) for (let step = 0; step < (reach ? sides : 1); step += 1) {
    const angle = (step / sides) * Math.PI * 2 + 0.2
    const rough = 1 + 0.10 * Math.sin(angle * 3 + turn) + 0.06 * Math.sin(angle * 5 + turn * 2.3)
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    const square = Math.pow(Math.abs(c) ** 3 + Math.abs(s) ** 3, -1 / 3) * reach * rough
    const y = high + s * square * tall
    const x = 0.40 + (0.62 - y) * 0.076
    shape.positions.push(side * (x - 0.035 + out * proud), y, along + c * square * wide)
    const lift = Math.max(0.12, out)
    const n = new THREE.Vector3(side * lift, s * reach * 0.95, c * reach * 0.95).normalize()
    shape.normals.push(n.x, n.y, n.z)
    shape.uvs.push(tone, out)
    shape.info.push(5, Math.min(1, 0.72 + high * 0.5), 0)
  }
  for (let ring = 0; ring < rings.length - 1; ring += 1) for (let step = 0; step < sides; step += 1) {
    const a = start + ring * sides + step
    const b = start + ring * sides + (step + 1) % sides
    const last = ring === rings.length - 2
    const c = last ? start + rings.length * sides - sides : a + sides
    const d = b + sides
    const faces = last ? [a, b, c] : [a, b, d, a, d, c]
    if (side > 0) faces.reverse()
    shape.indices.push(...faces)
  }
}

const hedgerow = (name: string, lean: boolean) => {
  const random = seeded(name)
  const shape = softShape()
  const from = shape.positions.length / 3
  const half = 1.12
  for (const side of [-1, 1]) for (const [x, y] of [[-half, -0.7], [half, -0.7], [half, 0.62], [-half, 0.62]]) {
    shape.positions.push(side * (y > 0 ? 0.40 : 0.50), y, x)
    shape.normals.push(side, 0.10, 0)
    shape.uvs.push(x, y)
    shape.info.push(3, y > 0 ? 1 : 0.55, 0)
  }
  shape.indices.push(from, from + 1, from + 2, from, from + 2, from + 3, from + 4, from + 5, from + 6, from + 4, from + 6, from + 7)
  const lid = shape.positions.length / 3
  for (const [x, z] of [[-0.41, -half], [0.41, -half], [0.41, half], [-0.41, half]]) {
    shape.positions.push(x, 0.60, z)
    shape.normals.push(0, 1, 0)
    shape.uvs.push(x, z)
    shape.info.push(3, 1, 0)
  }
  shape.indices.push(lid, lid + 2, lid + 1, lid, lid + 3, lid + 2)
  for (const end of [-1, 1]) {
    const first = shape.positions.length / 3
    for (const [x, y] of [[-0.50, -0.70], [0.50, -0.70], [0.40, 0.61], [-0.40, 0.61]]) {
      shape.positions.push(x, y, end * half)
      shape.normals.push(0, 0.05, end)
      shape.uvs.push(x, y)
      shape.info.push(3, y > 0 ? 1 : 0.55, 0)
    }
    shape.indices.push(...(end > 0 ? [first, first + 1, first + 2, first, first + 2, first + 3] : [first, first + 2, first + 1, first, first + 3, first + 2]))
  }
  if (!lean) for (const side of [-1, 1]) {
    let floor = -0.16
    for (let row = 0; row < 5; row += 1) {
      const tall = [0.205, 0.185, 0.170, 0.155, 0.140][row] * (0.92 + random() * 0.16)
      for (let along = -half - random() * 0.12; along < half;) {
        const wide = tall * (0.9 + random() * 1.35)
        cobble(shape, side, along + wide / 2, floor + tall / 2 + (random() - 0.5) * 0.045, wide * 0.56, tall * (0.50 + random() * 0.14), 0.055 + random() * 0.055, random(), random() * 6)
        along += wide
      }
      floor += tall * 0.965
    }
  }
  const mounds = lean ? [[0, 0.86, 0, 0.56]] : [[-0.03, 0.80, -0.72, 0.42], [0.05, 0.88, 0.02, 0.46], [-0.02, 0.79, 0.74, 0.42]]
  for (const [mx, my, mz, r] of mounds) core(shape, new THREE.Vector3(mx, my, mz), r * (lean ? 0.94 : 0.72), r * (lean ? 0.92 : 0.70), lean ? 1.3 : r * 1.2, lean ? 0.30 : 0.10, 0.2, 1)
  const cards = lean ? 8 : 250
  for (let index = 0; index < cards; index += 1) {
    const across = lean ? -1 + (index / (cards - 1)) * 2 : -1.22 + random() * 2.44
    const angle = ((index * 0.618) % 1) * Math.PI * 1.22 - Math.PI * 0.11
    const wave = Math.sin(across * 2.9 + 0.6) * 0.09 + (random() - 0.4) * 0.16
    const out = new THREE.Vector3(Math.cos(angle), Math.sin(angle), (random() - 0.5) * 0.6).normalize()
    const at = new THREE.Vector3(Math.cos(angle) * (0.38 + 0.12 * Math.max(0, Math.sin(angle)) + wave * 0.8), 0.76 + Math.sin(angle) * (0.52 + wave), across)
    const flower = lean || index % 9 < 2
    const start = shape.positions.length
    card(shape, at, jitter(out, random, lean ? 0.2 : 0.9), lean ? 0.95 : (flower ? 0.28 : 0.27) + random() * 0.17, random() * 6.28, [0, flower ? 1 : 0], 0.20 + 0.72 * Math.max(0, out.y * 0.55 + 0.45), 0.4, 0.5, false, out)
    for (let slot = start; slot < shape.positions.length; slot += 3) {
      const y = shape.positions[slot + 1]
      if (y < 0.66) shape.positions[slot] = Math.sign(at.x) * Math.max(Math.sign(at.x) * shape.positions[slot], 0.47 + (0.62 - y) * 0.08 + (slot % 5) * 0.011)
    }
  }
  if (!lean) for (let bunch = 0; bunch < 22; bunch += 1) {
    const angle = Math.PI * (-0.08 + 1.16 * ((bunch * 0.618 + 0.13) % 1))
    const across = -1.10 + ((bunch * 0.7549 + 0.4) % 1) * 2.20
    const many = 3 + Math.floor(random() * 4)
    for (let index = 0; index < many; index += 1) {
      const turn = angle + (random() - 0.5) * 0.42
      const out = jitter(new THREE.Vector3(Math.cos(turn), Math.sin(turn) + 0.18, 0), random, 0.7).normalize()
      const swell = 0.10 + random() * 0.09
      const at = new THREE.Vector3(Math.cos(turn) * (0.50 + swell + 0.10 * Math.max(0, Math.sin(turn))), 0.78 + Math.sin(turn) * (0.56 + swell), across + (random() - 0.5) * 0.26)
      blossom(shape, at, out, 0.024 + random() * 0.014, random() * 6.28, 0.62 + 0.38 * Math.max(0, out.y))
    }
  }
  if (!lean) for (const end of [-1, 1]) for (let index = 0; index < 24; index += 1) {
    const angle = index * 2.39996
    const ring = Math.sqrt((index + 0.5) / 24)
    const out = new THREE.Vector3(Math.cos(angle) * ring * 0.8, Math.sin(angle) * ring * 0.8, end).normalize()
    const at = new THREE.Vector3(Math.cos(angle) * ring * 0.42, 0.82 + Math.sin(angle) * ring * 0.44, end * (1.20 - ring * 0.12))
    card(shape, at, jitter(out, random, 0.8), 0.30 + random() * 0.16, random() * 6.28, [0, index % 9 < 3 ? 1 : 0], 0.24 + 0.5 * Math.max(0, out.y * 0.55 + 0.45), 0.4, 0.5, false, out)
  }
  return finishSoft(shape)
}

const climber = (name: string) => {
  const random = seeded(name)
  const shape = softShape()
  const up = new THREE.Vector3(0, 0.25, 1)
  for (let index = 0; index < 64; index += 1) {
    const t = random()
    const side = random() < 0.62 ? -1 : 1
    const along = t < 0.62 ? side * (0.86 + (random() - 0.5) * 0.46) : side * (1 - (t - 0.62) / 0.38) * 0.9
    const high = t < 0.62 ? 0.1 + (t / 0.62) * 2.35 : 2.4 + (random() - 0.5) * 0.46 + (t - 0.62) * 0.3
    card(shape, new THREE.Vector3(along, high, 0.10 + random() * 0.14), jitter(up, random, 1.0), 0.40 + random() * 0.28, random() * 6.28, [0, index % 5 < 2 ? 1 : 0], 0.36 + 0.5 * random(), 0.3, 0.4, false, up)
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
varying vec4 vSpray;
varying vec2 vStone;
uniform vec4 uLay;
uniform float uLaid;
void main() {
  vUv = uv;
  vec2 inner = fract(uv * 2.0);
  float pick = fract(aSpot.w * 3.7 + aInfo.y * 23.0);
  float kind = aLook.w > 0.5 ? (pick < 0.5 ? 1.0 : 3.0) : floor(pick * 3.99);
  vSpray = vec4((kind + inner.x) / 4.0, (1.0 - inner.y) / 4.0, kind, 0.0);
  vInfo = aInfo;
  vLook = aLook;
  vStone = vec2((abs(normal.z) > 0.9 ? position.x + 0.31 : position.z) * aLook.x + aLook.z, (normal.y > 0.9 ? 0.30 + position.x * 0.9 : position.y) * aLook.x);
  vBloom = aBloom;
  float c = cos(aSpot.w), s = sin(aSpot.w);
  float size = aLook.x;
  float hedge = step(0.5, aLook.w);
  float flank = aLook.w > 20.0 ? 1.0 : -1.0;
  float slant = aLook.w - (aLook.w > 20.0 ? 30.0 : 10.0);
  float rise = 1.0 + uRise * hedge * (aLook.z > 1.5 ? 2.3 : 0.6);
  if (hedge > 0.5 && uLaid < 1.0) {
    vec2 lay = uLay.zw - uLay.xy;
    float t = dot(aSpot.xz - uLay.xy, lay) / dot(lay, lay);
    if (length(aSpot.xz - uLay.xy - lay * clamp(t, 0.0, 1.0)) < 11.0) size *= smoothstep(t + 0.02, t + 0.16, uLaid * 1.16);
  }
  vec3 local = position * size * vec3(rise, rise, 1.0);
  vec3 world = vec3(aSpot.x + local.x * c + local.z * s, aSpot.y + local.y + local.z * hedge * slant, aSpot.z - local.x * s + local.z * c);
  world.xz -= vec2(c, -s) * flank * 1.7 * uRise * hedge * step(1.5, aLook.z);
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
uniform sampler2D uSprays;
uniform float uSprayed;
varying vec2 vUv;
varying vec3 vInfo;
varying vec4 vSpray;
void cut() {
  if (vInfo.x > 0.5 && vInfo.x < 1.5 && (uSprayed > 0.5 ? texture2D(uSprays, vSpray.xy).a : texture2D(uLeaf, vUv).r) < 0.45) discard;
}`

const PLANT_FRAGMENT = `
varying vec2 vStone;
${RUBBLE}
uniform sampler2D uLeaf;
uniform sampler2D uSprays;
uniform float uSprayed;
uniform vec3 uSprayMean[16];
varying vec4 vSpray;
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
  } else if (vInfo.x > 4.5) {
    float grit = texture2D(uNoise, vStone * 1.9 + vUv.x * 7.0).g;
    float mottle = texture2D(uNoise, vStone * 0.55 + vUv.x * 3.0).b;
    c = mix(vec3(0.440, 0.400, 0.325), vec3(0.760, 0.725, 0.640), vUv.x * 0.6 + mottle * 0.4) * (0.74 + 0.52 * grit);
    c = mix(c, c * vec3(0.72, 0.80, 0.50), smoothstep(0.55, 0.72, mottle) * 0.34);
    n = normalize(n + (vec3(grit, mottle, texture2D(uNoise, vStone * 2.7).r) - 0.5) * 0.34);
    ao = mix(0.34, 1.0, smoothstep(0.0, 0.62, vUv.y)) * vInfo.y;
    if (dot(vBloom, vec3(1.0)) > 0.02) c = mix(c, vBloom, uRise * 0.25);
  } else if (vInfo.x > 3.5) {
    c = vUv.x > 1.5 ? vec3(0.70, 0.46, 0.07) : vBloom * mix(0.30, 1.08, vUv.x) * (0.80 + 0.40 * texture2D(uNoise, vWorld.xz * 2.3 + vWorld.y).g) + 0.02 * vUv.x;
    ao = mix(0.55, 1.0, min(vUv.x, 1.0)) * vInfo.y;
    through = 0.18;
  } else if (vInfo.x > 2.5) {
    c = rubble(vStone, n) * vec3(1.42, 1.42, 1.40);
    if (n.y > 0.9) c *= vec3(0.52, 0.58, 0.44);
    float lichen = texture2D(uNoise, vStone * 0.31 + 0.4).b;
    c = mix(c, c * vec3(0.74, 0.86, 0.48), smoothstep(0.54, 0.70, lichen) * 0.42);
    c *= mix(vec3(0.66, 0.74, 0.56), vec3(1.0), smoothstep(0.0, 0.26, vStone.y + (lichen - 0.5) * 0.3));
    ao = mix(0.62, 1.0, smoothstep(-0.1, 0.35, vStone.y)) * mix(1.0, 0.72, smoothstep(0.40, 0.62, vStone.y));
    if (dot(vBloom, vec3(1.0)) > 0.02) c = mix(c, vBloom, uRise * 0.25);
  } else {
    float tint = vLook.y;
    vec3 deep = vLook.z < 0.5 ? vec3(0.040, 0.088, 0.034) : vec3(0.050, 0.108, 0.026);
    vec3 crisp = vLook.z < 0.5 ? vec3(0.128, 0.225, 0.066) * (1.0 + 0.55 * uRise * vTall) : mix(vec3(0.205, 0.345, 0.080), vec3(0.115, 0.265, 0.050), step(0.5, vLook.w));
    bool blooming = dot(vBloom, vec3(1.0)) > 0.02;
    float clump = texture2D(uNoise, vWorld.xz * 0.11 + vWorld.y * 0.07).r;
    if (vInfo.x > 1.5) {
      float h = clamp(n.y * 0.5 + 0.5, 0.0, 1.0);
      float dapple = texture2D(uNoise, vWorld.xz * 0.34 + vWorld.y * 0.29).g;
      c = mix(deep, crisp, clamp(vInfo.y * 0.25 + h * 0.42 + (tint - 0.5) * 0.45 + (clump - 0.5) * 0.4 + (dapple - 0.5) * 0.9, 0.0, 1.0));
      if (blooming) c = mix(c, vBloom * 0.95, smoothstep(0.50 - 0.12 * step(0.5, vLook.w) * step(vLook.z, 1.5), 0.58 - 0.10 * step(0.5, vLook.w) * step(vLook.z, 1.5), texture2D(uNoise, vWorld.xz * 0.9 + vWorld.y * 0.7).g) * 0.9 * smoothstep(0.24, 0.29, vInfo.y));
      vec2 face = abs(n.y) > 0.62 ? vWorld.xz : abs(n.x) > abs(n.z) ? vWorld.zy : vWorld.xy;
      vec2 wrap = face * 1.9;
      wrap *= 2.6;
      vec4 twig = textureGrad(uLeaf, vec2(0.02, 0.52) + fract(wrap) * 0.46, dFdx(wrap) * 0.46, dFdy(wrap) * 0.46);
      vec3 view = cameraPosition - vWorld;
      float beside = 1.0 - smoothstep(16.0, 34.0, length(view));
      float rim = 1.0 - smoothstep(0.30, 0.62, abs(dot(normalize(n), normalize(view))));
      if (beside * rim > 0.02 && twig.r < beside * rim * 0.9) discard;
      c = mix(mix(deep * 0.45, mix(deep, crisp, 0.34), beside), mix(c, crisp, beside * 0.30) * (0.62 + 0.62 * twig.g), smoothstep(0.3, 0.6, twig.r));
      ao = (0.42 + 0.52 * h) * (0.78 + 0.44 * dapple);
      c *= 1.0 - 0.5 * step(0.5, vLook.w) * (1.0 - smoothstep(20.0, 60.0, length(cameraPosition - vWorld)));
      n = normalize(n + vec3(dapple - 0.5, 0.0, clump - 0.5) * 0.9);
      through = 0.4;
    } else {
      vec4 leaf = texture2D(uLeaf, vUv);
      vec3 grown = vec3(1.0);
      vec3 toward = cameraPosition - vWorld;
      float edgeways = abs(dot(normalize(cross(dFdx(vWorld), dFdy(vWorld))), normalize(toward)));
      float close = step(0.5, vLook.w) * (1.0 - smoothstep(14.0, 30.0, length(toward)));
      if (edgeways < 0.24 * max(close, 1.0 - smoothstep(16.0, 34.0, length(toward)))) discard;
      if (uSprayed > 0.5) {
        vec4 spray = texture2D(uSprays, vSpray.xy);
        grown = clamp(spray.rgb / uSprayMean[int(vSpray.z + 0.5)], 0.0, 2.6);
        grown = mix(grown, pow(grown, vec3(1.75)), close);
        float drift = texture2D(uNoise, vWorld.xz * 0.055 + 0.3).g * 0.62 + texture2D(uNoise, vWorld.xz * 0.21 + vWorld.y * 0.13).r * 0.38;
        float petals = blooming ? smoothstep(0.35, 0.65, leaf.b) * leaf.r * max(max(smoothstep(0.34, 0.46, drift), uRise), step(0.5, vLook.w) * step(vLook.z, 1.5)) * mix(1.0, smoothstep(0.26, 0.48, edgeways), close) : 0.0;
        leaf = vec4(max(spray.a, petals), mix(0.5, leaf.g, petals), petals, 1.0);
        grown = mix(mix(vec3(dot(grown, vec3(0.3, 0.5, 0.2))), grown, 0.45), vec3(1.0), petals);
      }
      float width = max(fwidth(leaf.r), 0.0001);
      alpha = clamp((leaf.r - 0.42) / width + 0.5, 0.0, 1.0);
      if (alpha < 0.08) discard;
      c = mix(deep, crisp, clamp((leaf.g - 0.5) * 0.7 + vInfo.y * 0.72 + (tint - 0.5) * 0.45 + (clump - 0.5) * 0.3, 0.0, 1.0)) * grown;
      if (blooming) c = mix(c, vBloom * mix(0.30, 1.15, leaf.g * vInfo.y + 0.25 * leaf.g) * mix(0.70, 1.22, texture2D(uNoise, vWorld.xz * 1.3 + vWorld.y).g) + 0.03, smoothstep(0.35, 0.65, leaf.b) * (uSprayed > 0.5 ? step(0.5, leaf.r) : 1.0));
      else c = mix(c, crisp * 0.9, smoothstep(0.35, 0.65, leaf.b));
      ao = mix(0.46, 1.0, vInfo.y);
      through = 0.75;
    }
    if (blooming) {
      float shrub = step(vLook.z, 1.5);
      float afar = smoothstep(mix(13.0, 8.0, shrub), mix(27.0, 22.0, shrub), length(cameraPosition - vWorld));
      float drifts = smoothstep(0.36, 0.52, texture2D(uNoise, vWorld.xz * mix(0.23, 1.05, shrub) + vWorld.y * mix(0.2, 0.8, shrub)).g);
      vec3 grid = vWorld / 0.20 + vec3(0.0, 0.31, 0.0);
      vec3 cell = floor(grid);
      vec3 jog = fract(sin(vec3(dot(cell, vec3(12.9, 78.2, 37.7)), dot(cell, vec3(39.3, 11.1, 83.2)), dot(cell, vec3(73.2, 52.2, 9.2)))) * 43758.5);
      float blur = length(cameraPosition - vWorld) * 0.0034;
      float bud = 1.0 - smoothstep(0.42 - blur * 0.5, 0.46 + blur, length(fract(grid) - 0.5 - (jog - 0.5) * 0.34));
      float red = step(vBloom.g, 0.2) * step(0.5, vBloom.r);
      vec3 flower = mix(vBloom, vec3(0.700, 0.008, 0.026), red * (1.0 - uRise)) * (0.62 + 0.62 * jog.x);
      vec3 leafy = mix(deep, crisp, 0.18 + 0.42 * clump + 0.2 * clamp(n.y, 0.0, 1.0)) * 0.62;
      c = mix(c, mix(leafy, flower, bud * (0.80 + 0.20 * drifts)), afar * step(0.5, vLook.w));
      c = mix(c, mix(vBloom, vBloom * vBloom * 1.15, 0.22 * uRise), uRise * (0.74 + 0.22 * drifts) * step(0.5, vLook.w));
      through *= 1.0 - 0.85 * smoothstep(0.06, 0.30, max(c.r, c.b) - c.g);
    }
  }
  vec3 lit = light(c, n, ao, 0.42, through);
  gl_FragColor = vec4(lit, alpha);
}`

export const BLOSSOM: Record<PlayerColor, [number, number, number]> = {
  coral: [0.88, 0.085, 0.050],
  blue: [0.130, 0.250, 0.800],
  amber: [0.98, 0.56, 0.03],
  ivory: [0.96, 0.94, 0.88],
}

export type Plant = { x: number; y: number; z: number; yaw: number; size: number; tint: number; leaf: number; hedge: number; bloom: [number, number, number] }


export type Plants = ReturnType<typeof createPlants>

export const createPlants = (air: Air, scans: Scans, phone: boolean) => {
  const group = new THREE.Group()
  const grove = createGrove(air, scans, phone)
  group.add(grove.group)
  const leaf = buildLeaves()
  const { surface, depth } = paint({ air, vertex: PLANT_VERTEX, fragment: PLANT_FRAGMENT, uniforms: { uLeaf: { value: leaf }, ...scans.sprays, ...stoneScan() }, cutout: CUT, side: THREE.DoubleSide, coverage: true })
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
  const oaks = [make(broad('oak-a', 9.4, 4.2, false), broad('oak-a', 9.4, 4.2, true), 900, 60), make(broad('oak-b', 7.2, 3.5, false), broad('oak-b', 7.2, 3.5, true), 900, 60)]
  const bushes = [make(bush('bush-a', false), bush('bush-a', true), 9000, 700)]
  const hedges = [make(hedgerow('hedge-a', false), hedgerow('hedge-a', true), 6400, 260)]
  const climbers = [make(climber('climb-a'), climber('climb-a'), 160, 160)]
  const stands = [...pines, ...oaks, ...bushes, ...hedges, ...climbers]
  const seen = { x: 1e9, z: 0, reach: -1 }
  let swapped = false
  const focus = (eye: THREE.Vector3, d: number) => {
    grove.focus(eye, d)
    if (grove.ready && !swapped) { swapped = true; for (const set of [...pines, ...oaks]) set.stock([]); seen.reach = -1 }
    const reach = d > 260 ? 0 : 115
    if (reach === seen.reach && (reach === 0 || Math.hypot(eye.x - seen.x, eye.z - seen.z) < 14)) return
    Object.assign(seen, { x: eye.x, z: eye.z, reach })
    pines.forEach((set) => set.split(eye.x, eye.z, reach))
    oaks.forEach((set) => set.split(eye.x, eye.z, reach))
    bushes[0].split(eye.x, eye.z, reach * 0.42)
    hedges[0].split(eye.x, eye.z, reach * 0.36)
    climbers[0].split(eye.x, eye.z, reach)
  }

  const sync = (stock: { pines: Plant[]; trees: Plant[]; shrubs: Plant[]; hedges: Plant[]; climbers: Plant[] }) => {
    grove.sync(stock)
    if (!swapped) {
      pines.forEach((set, index) => set.stock(stock.pines.filter((_, slot) => slot % 2 === index)))
      oaks.forEach((set, index) => set.stock(stock.trees.filter((_, slot) => slot % 2 === index)))
    }
    bushes[0].stock(stock.shrubs)
    hedges[0].stock(stock.hedges)
    climbers[0].stock(stock.climbers)
    seen.reach = -1
  }

  return {
    group,
    leaf,
    sync,
    focus,
    dispose: () => {
      grove.dispose()
      for (const stand of stands) for (const layer of stand.layers) { layer.geometry.dispose(); layer.source.dispose() }
      leaf.dispose()
      surface.dispose()
      depth.dispose()
    },
  }
}
