import type { GameDisplayState, Terrain } from '../game/types'
import { landing, settle } from '../village/corners'
import { createLand, lanePoint, METRES, vertexPoint, type Land } from '../village/land'
import { NUMERALS, numberAt } from '../village/numerals'
import { plantOut, type Stock } from '../village/plant'
import { FOOTPRINT, type Home } from '../village/plots'
import { createFoliage, type Foliage } from './foliage'
import { chimneyOf, raise } from './houses'
import { paintId, type PaintName } from './paints'
import { createSolid } from './solid'
import type { Actor } from './stir'
import { furnish, van } from './things'

export const SPAN = 800
export const STEP = 2
export const CELLS = SPAN / STEP + 1
export const SHEET = 2048
export const FIELDS = 512
export const WALLS = 1600

export type Layout = Pick<GameDisplayState, 'board' | 'players' | 'roadOwners' | 'buildings'>
export type Landing = { x: number; z: number; yaw: number }
export type Country = {
  heights: Float32Array<ArrayBuffer>
  fields: Uint8Array<ArrayBuffer>
  map: ImageBitmap
  solids: Float32Array<ArrayBuffer>
  foliage: Foliage
  homes: Home[]
  actors: Actor[]
  lanes: Array<Array<[number, number]>>
  walls: Uint8Array<ArrayBuffer>
  landings: Record<string, Landing>
}

const TURF: Record<Terrain, PaintName> = { wool: 'pasture', grain: 'wheat', lumber: 'floor', brick: 'clay', ore: 'ore', desert: 'heath' }

export const readHeight = (heights: Float32Array, x: number, z: number) => {
  const [u, v] = [Math.min(CELLS - 1.001, Math.max(0, x / STEP + (CELLS - 1) / 2)), Math.min(CELLS - 1.001, Math.max(0, z / STEP + (CELLS - 1) / 2))]
  const [i, j] = [Math.floor(u), Math.floor(v)]
  const [p, q] = [u - i, v - j]
  const at = j * CELLS + i
  return (heights[at] * (1 - p) + heights[at + 1] * p) * (1 - q) + (heights[at + CELLS] * (1 - p) + heights[at + CELLS + 1] * p) * q
}

const GRADE = 0.42
const laneOf = (board: Layout['board'], id: string, parts: number) => Array.from({ length: parts + 1 }, (_, i) => { const { x, z } = lanePoint(board, id, i / parts); return [x, z] as [number, number] })

const embank = (heights: Float32Array, board: Layout['board']) => {
  const sum = new Float32Array(heights.length)
  const share = new Float32Array(heights.length)
  const near = new Float32Array(heights.length).fill(99)
  for (const id of Object.keys(board.edges)) {
    const path = laneOf(board, id, 48)
    const base = path.map(([x, z]) => readHeight(heights, x, z))
    const level = [...base]
    const pace = path.map(([x, z], i) => (i ? Math.hypot(x - path[i - 1][0], z - path[i - 1][1]) * GRADE : 0))
    for (let i = 1; i < level.length; i += 1) level[i] = Math.max(level[i], level[i - 1] - pace[i])
    for (let i = level.length - 2; i >= 0; i -= 1) level[i] = Math.max(level[i], level[i + 1] - pace[i + 1])
    if (level.every((y, i) => y - base[i] < 0.4)) continue
    path.forEach(([x, z], k) => {
      const [u, v] = [x / STEP + (CELLS - 1) / 2, z / STEP + (CELLS - 1) / 2]
      for (let j = Math.ceil(v) - 6; j <= v + 6; j += 1) for (let i = Math.ceil(u) - 6; i <= u + 6; i += 1) {
        const far = Math.hypot(i - u, j - v) * STEP
        const at = j * CELLS + i
        const w = Math.exp(-far * far * 0.3)
        sum[at] += w * level[k]
        share[at] += w
        near[at] = Math.min(near[at], far + 60 / (0.5 + Math.min(k, 48 - k)) ** 3)
      }
    })
  }
  for (let at = 0; at < heights.length; at += 1) {
    if (near[at] > 11 || !share[at]) continue
    const far = Math.max(0, (near[at] - 3.6) / 7.4)
    heights[at] += (sum[at] / share[at] - heights[at]) * (1 - far * far * (3 - 2 * far))
  }
}

const drawMap = (land: Land, game: Layout) => {
  const canvas = new OffscreenCanvas(SHEET, SHEET)
  const pen = canvas.getContext('2d', { alpha: false, willReadFrequently: true })!
  const scale = SHEET / SPAN
  pen.fillStyle = '#000'
  pen.fillRect(0, 0, SHEET, SHEET)
  pen.setTransform(scale, 0, 0, scale, SHEET / 2, SHEET / 2)
  pen.globalCompositeOperation = 'lighten'
  pen.lineCap = pen.lineJoin = 'round'
  const trace = (points: Array<[number, number]>, width: number, color: string) => {
    pen.strokeStyle = color
    pen.lineWidth = width
    pen.beginPath()
    points.forEach(([x, z], index) => (index ? pen.lineTo(x, z) : pen.moveTo(x, z)))
    pen.stroke()
  }
  for (const edgeId of Object.keys(land.board.edges)) {
    const points = laneOf(land.board, edgeId, 24)
    for (const [width, tone] of [[8.4, 40], [7, 90], [5.8, 150], [4.4, 212], [2.8, 255]]) trace(points, width, `rgb(${tone} 0 0)`)
  }
  for (const [vertexId, building] of Object.entries(game.buildings)) {
    const { x, z } = vertexPoint(land.board, vertexId)
    const reach = building.type === 'city' ? 8 : 4.6
    for (const [extra, tone] of [[1.6, 90], [0.8, 160], [0, 255]]) { pen.fillStyle = `rgb(${tone} 0 0)`; pen.beginPath(); pen.arc(x, z, reach + extra, 0, Math.PI * 2); pen.fill() }
  }
  for (const plot of land.plots) {
    if (!plot.tile.number) continue
    const spot = numberAt(land, game.buildings, plot)
    const glyph = NUMERALS[plot.tile.number]
    pen.save()
    pen.translate(spot.x, spot.z)
    pen.rotate(Math.atan2(spot.x, 820 - spot.z))
    pen.scale(Math.min(spot.high * 0.9, 76 / glyph.wide) / 1000, spot.high / 1000)
    const outline = new Path2D(glyph.path)
    pen.lineWidth = 34
    pen.strokeStyle = 'rgb(0 110 0)'
    pen.stroke(outline)
    pen.fillStyle = 'rgb(0 255 0)'
    pen.fill(outline)
    pen.restore()
  }
  const { data } = pen.getImageData(0, 0, SHEET, SHEET)
  const read = (x: number, z: number) => {
    const [u, v] = [x, z].map((at) => Math.min(SHEET - 1, Math.max(0, Math.floor((at / SPAN + 0.5) * SHEET))))
    const at = (v * SHEET + u) * 4
    return { track: data[at] / 255, numeral: data[at + 1] / 255, yard: 0 }
  }
  return { canvas, read }
}

const fence = (homes: Home[], stock: Stock) => {
  const walls = new Uint8Array(WALLS * WALLS)
  const grain = WALLS / SPAN
  const mark = (x: number, z: number, reach: number) => {
    const [i, j, r] = [(x / SPAN + 0.5) * WALLS, (z / SPAN + 0.5) * WALLS, reach * grain]
    for (let v = Math.floor(j - r); v <= j + r; v += 1) for (let u = Math.floor(i - r); u <= i + r; u += 1) if ((u + 0.5 - i) ** 2 + (v + 0.5 - j) ** 2 <= r * r) walls[v * WALLS + u] = 1
  }
  for (const { x, z, yaw, scale, kind } of homes) {
    const { length, width } = FOOTPRINT[kind]
    for (let lx = -length / 2; lx <= length / 2; lx += 0.45) for (let lz = -width / 2; lz <= width / 2; lz += 0.45) mark(x + (lx * Math.cos(yaw) + lz * Math.sin(yaw)) * scale, z + (lz * Math.cos(yaw) - lx * Math.sin(yaw)) * scale, 0.75)
  }
  for (const { x, z, yaw, hedge } of stock.hedges) {
    const out = hedge > 20 ? 1 : -1
    for (const along of [-0.6, 0, 0.6]) mark(x + Math.sin(yaw) * along - Math.cos(yaw) * 0.4 * out, z + Math.cos(yaw) * along + Math.sin(yaw) * 0.4 * out, 0.8)
  }
  for (const kind of ['walling', 'rail'] as const) for (const { x, z, yaw } of stock.props.get(kind) ?? []) for (const along of [-0.9, -0.3, 0.3, 0.9]) mark(x + Math.sin(yaw) * along, z + Math.cos(yaw) * along, 0.55)
  for (const kind of ['digger', 'dumper', 'logs', 'cabin', 'bus', 'terrace', 'turbine', 'stack', 'trough'] as const) for (const { x, z } of stock.props.get(kind) ?? []) mark(x, z, kind === 'cabin' ? 2.8 : 1.7)
  for (const { x, z } of stock.trees) mark(x, z, 0.55)
  for (const { x, z } of stock.pines) mark(x, z, 0.5)
  return walls
}

export const survey = (game: Layout): Country => {
  const land = createLand(game.board)
  const heights = new Float32Array(CELLS * CELLS)
  for (let j = 0; j < CELLS; j += 1) for (let i = 0; i < CELLS; i += 1) {
    const [x, z] = [(i - (CELLS - 1) / 2) * STEP, (j - (CELLS - 1) / 2) * STEP]
    heights[j * CELLS + i] = Math.hypot(x, z) > 412 ? -24 : land.height(x, z)
  }
  embank(heights, game.board)
  const heightAt = (x: number, z: number) => readHeight(heights, x, z)
  const fields = new Uint8Array(FIELDS * FIELDS)
  for (let j = 0; j < FIELDS; j += 1) for (let i = 0; i < FIELDS; i += 1) {
    const { plot, depth } = land.nearest(((i + 0.5) / FIELDS - 0.5) * SPAN, ((j + 0.5) / FIELDS - 0.5) * SPAN)
    fields[j * FIELDS + i] = paintId[depth < -3 ? 'pasture' : TURF[plot.terrain]]
  }
  const homes = settle(land, heightAt, game)
  const { canvas, read } = drawMap(land, game)
  const stock = plantOut(land, heightAt, { read }, game, homes)
  const solid = createSolid()
  raise(solid, homes)
  furnish(solid, stock.props)
  const foliage = createFoliage()
  foliage.grow(solid, stock, homes)
  const landings = Object.fromEntries(Object.keys(game.board.vertices).map((id) => {
    const { eye, yaw } = landing(land, heightAt, game, id)
    return [id, { x: eye.x, z: eye.z, yaw }]
  }))
  for (const [index, vertexId] of Object.keys(game.buildings).entries()) {
    const edge = game.board.vertices[vertexId].edges[index % game.board.vertices[vertexId].edges.length]
    const forward = game.board.edges[edge].vertices[0] === vertexId
    const [a, b] = [0.42, 0.46].map((t) => lanePoint(game.board, edge, forward ? t : 1 - t))
    const [dx, dz] = [b.x - a.x, b.z - a.z]
    const long = Math.hypot(dx, dz)
    const [px, pz] = [a.x - (dz / long) * 1.55, a.z + (dx / long) * 1.55]
    solid.at(px, heightAt(px, pz), pz, Math.atan2(-dz, dx))
    van(solid)
  }
  const actors: Actor[] = (['sheep', 'digger', 'tractor', 'turbine', 'washing', 'stack'] as const).flatMap((kind) => (stock.props.get(kind) ?? []).map(({ x, y, z, yaw, size = 1, seed }) => ({ kind, x, y: kind === 'stack' ? y + 12.2 * size : y, z, yaw, size: kind === 'stack' ? 2.2 * size : size, seed: seed ?? Math.abs(Math.sin(x * 12.9 + z * 78.2)) })))
  for (const home of homes) {
    if (home.kind === 'barn' || home.kind === 'church' || home.kind === 'hall') continue
    const { x, y } = chimneyOf(home)
    actors.push({ kind: 'chimney', x: home.x + x * Math.cos(home.yaw) * home.scale, y: home.y + y * home.scale, z: home.z - x * Math.sin(home.yaw) * home.scale, yaw: 0, size: 0.8, seed: Math.abs(Math.sin(home.x + home.z)) })
  }
  return { actors, heights, fields, map: canvas.transferToImageBitmap(), solids: solid.finish(), foliage: foliage.finish(), homes, landings, walls: fence(homes, stock), lanes: Object.keys(game.board.edges).map((id) => laneOf(game.board, id, 24)) }
}

export { METRES }
