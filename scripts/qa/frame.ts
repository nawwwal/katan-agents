import { mkdirSync, writeFileSync } from 'node:fs'
import * as THREE from 'three'
import { createBoard } from '../../src/game/board'
import { bedLayout } from '../../src/village/bed'
import { createLand, lanePoint, METRES } from '../../src/village/land'
import { createView } from '../../src/village/view'

const [seedText = '28', out = 'outputs/frame', size = '1536x1024', stand] = process.argv.slice(2)
const [width, height] = size.split('x').map(Number)
const board = createBoard(Number(seedText))
const land = createLand(board)
const ground = (x: number, z: number) => land.height(x, z)
const view = createView(stand ? () => Number(stand) : ground)
view.fit(width, height, bedLayout(width, height).high)
Object.assign(view.goal, { x: 0, z: 0, yaw: 0, look: 0, d: view.home() })
view.settle()

const { camera, target } = view
const round = (value: number) => Math.round(value * 100) / 100
const project = (x: number, y: number, z: number) => {
  const p = new THREE.Vector3(x, y, z).project(camera)
  return [(p.x * 0.5 + 0.5) * width, (0.5 - p.y * 0.5) * height, p.z] as const
}
const onScreen = (x: number, y: number, z: number) => project(x, y, z).slice(0, 2).map(round)

const corners = Object.values(board.vertices)
const level = corners.reduce((sum, corner) => sum + ground(corner.x * METRES, corner.z * METRES), 0) / corners.length
const spot = (x: number, z: number) => ({ world: [round(x), round(ground(x, z)), round(z)], flat: onScreen(x, level, z), ground: onScreen(x, ground(x, z), z) })

const hues = board.hexes.map((_, index) => {
  const c = new THREE.Color().setHSL((index * 0.381966) % 1, 0.85, [0.42, 0.58, 0.72][index % 3], THREE.SRGBColorSpace)
  return `#${c.getHexString(THREE.SRGBColorSpace)}`
})
const paint = (name: string, at: (x: number, z: number) => number) => {
  const pixels = Buffer.alloc(width * height * 3, 0)
  const near = new Float64Array(width * height).fill(Infinity)
  const put = (a: readonly number[], b: readonly number[], c: readonly number[], rgb: number[]) => {
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    if (Math.abs(area) < 1e-9) return
    for (let y = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]) - 0.5)); y + 0.5 <= Math.max(a[1], b[1], c[1]) && y < height; y += 1) for (let x = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]) - 0.5)); x + 0.5 <= Math.max(a[0], b[0], c[0]) && x < width; x += 1) {
      const u = ((b[0] - x - 0.5) * (c[1] - y - 0.5) - (b[1] - y - 0.5) * (c[0] - x - 0.5)) / area
      const v = ((c[0] - x - 0.5) * (a[1] - y - 0.5) - (c[1] - y - 0.5) * (a[0] - x - 0.5)) / area
      const w = 1 - u - v
      if (u < -1e-9 || v < -1e-9 || w < -1e-9) continue
      const depth = u * a[2] + v * b[2] + w * c[2]
      const index = y * width + x
      if (depth >= near[index]) continue
      near[index] = depth
      pixels.set(rgb, index * 3)
    }
  }
  const cuts = 24
  board.hexes.forEach((hex, index) => {
    const rgb = [1, 3, 5].map((from) => parseInt(hues[index].slice(from, from + 2), 16))
    const middle = { x: hex.x * METRES, z: hex.z * METRES }
    const ring = hex.vertices.map((id) => ({ x: board.vertices[id].x * METRES, z: board.vertices[id].z * METRES })).sort((p, q) => Math.atan2(p.z - middle.z, p.x - middle.x) - Math.atan2(q.z - middle.z, q.x - middle.x))
    ring.forEach((p, side) => {
      const q = ring[(side + 1) % 6]
      const point = (i: number, j: number) => { const x = middle.x + ((p.x - middle.x) * i + (q.x - middle.x) * j) / cuts; const z = middle.z + ((p.z - middle.z) * i + (q.z - middle.z) * j) / cuts; return project(x, at(x, z), z) }
      for (let i = 0; i < cuts; i += 1) for (let j = 0; j < cuts - i; j += 1) {
        put(point(i, j), point(i + 1, j), point(i, j + 1), rgb)
        if (j < cuts - i - 1) put(point(i + 1, j), point(i + 1, j + 1), point(i, j + 1), rgb)
      }
    })
  })
  writeFileSync(`${out}/${name}.ppm`, Buffer.concat([Buffer.from(`P6\n${width} ${height}\n255\n`), pixels]))
}

mkdirSync(out, { recursive: true })
paint('fields-flat', () => level)
paint('fields-ground', ground)
writeFileSync(`${out}/island.json`, JSON.stringify({
  frame: [width, height],
  seed: board.generation?.seed ?? Number(seedText),
  units: 'metres, y up, screen right is +x, away from the camera is -z; screen positions are pixels from the top left',
  camera: {
    position: camera.position.toArray().map(round), target: target.toArray().map(round), up: [0, 1, 0], fovVertical: camera.fov, aspect: camera.aspect, near: camera.near, far: camera.far,
    lensShift: { note: 'subtracted from projection element [2][1]; moves the picture up by this share of half the frame height', element9: camera.projectionMatrix.elements[9], pixelsUp: round(-camera.projectionMatrix.elements[9] * height / 2) },
    projectionMatrixColumnMajor: camera.projectionMatrix.elements, viewMatrixColumnMajor: camera.matrixWorldInverse.elements,
  },
  truckTop: height - bedLayout(width, height).high,
  flatLevel: round(level),
  fields: board.hexes.map((hex, index) => ({ id: hex.id, terrain: hex.terrain, number: hex.number ?? null, colour: hues[index], centre: spot(hex.x * METRES, hex.z * METRES), corners: hex.vertices })),
  corners: corners.map((corner) => ({ id: corner.id, ...spot(corner.x * METRES, corner.z * METRES) })),
  edges: Object.values(board.edges).map((edge) => {
    const [a, b] = edge.vertices.map((id) => board.vertices[id])
    return { id: edge.id, corners: edge.vertices, a: spot(a.x * METRES, a.z * METRES), b: spot(b.x * METRES, b.z * METRES), lane: [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1].map((t) => { const p = lanePoint(board, edge.id, t); return onScreen(p.x, ground(p.x, p.z), p.z) }) }
  }),
}, null, 1))
console.log(JSON.stringify({ position: camera.position.toArray().map(round), target: target.toArray().map(round), fov: camera.fov, shift: camera.projectionMatrix.elements[9], fields: board.hexes.length, corners: corners.length, edges: Object.keys(board.edges).length, level: round(level) }))
