import type { GameDisplayState, Terrain } from '../game/types'
import { numeral } from '../painted/frame'
import island from '../painted/island.json'
import { landing, settle } from '../village/corners'
import { createLand, lanePoint, METRES, vertexPoint, type Land } from '../village/land'
import { NUMERALS, numberAt } from '../village/numerals'
import { plantOut, type Stock } from '../village/plant'
import { FOOTPRINT, type Home } from '../village/plots'
import { createFoliage, type Foliage } from './foliage'
import { chartOf, metresAt } from './chart'
import { fluesOf, raise } from './houses'
import { paintId, type PaintName } from './paints'
import { createSolid } from './solid'
import type { Actor } from './stir'
import { furnish } from './things'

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
  tops: Float32Array<ArrayBuffer>
  shift: Float32Array<ArrayBuffer>
  solids: Float32Array<ArrayBuffer>
  plain: number
  foliage: Foliage
  homes: Home[]
  actors: Actor[]
  lanes: Array<Array<[number, number]>>
  walls: Uint8Array<ArrayBuffer>
  landings: Record<string, Landing>
}

const PAINTED = island.fields as unknown as Record<string, { at: [number, number] }>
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

const paths = (land: Land, homes: Home[]) => homes.map((home): Array<[number, number]> => {
  const { x, z } = vertexPoint(land.board, home.vertexId)
  const out = FOOTPRINT[home.kind].width / 2 + 0.6
  const [lx, lz] = [home.kind === 'cottage' ? -2.08 : 0, out]
  const door: [number, number] = [home.x + lx * Math.cos(home.yaw) + lz * Math.sin(home.yaw), home.z - lx * Math.sin(home.yaw) + lz * Math.cos(home.yaw)]
  const step: [number, number] = [door[0] + Math.sin(home.yaw) * 2.4, door[1] + Math.cos(home.yaw) * 2.4]
  return [door, step, [x, z]]
})

const drawMap = (land: Land, game: Layout, homes: Home[]) => {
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
    const built = Boolean(game.roadOwners[edgeId])
    for (const [width, tone] of built ? [[8.4, 40], [7, 90], [5.8, 150], [4.4, 212], [2.8, 255]] : [[5, 40], [3.4, 90], [2.1, 140], [1.1, 170]]) trace(points, width, `rgb(${tone} 0 0)`)
  }
  for (const line of paths(land, homes)) for (const [width, tone] of [[4.4, 60], [3, 130], [1.9, 220]]) trace(line, width, `rgb(${tone} 0 0)`)
  for (const [vertexId, building] of Object.entries(game.buildings)) {
    const { x, z } = vertexPoint(land.board, vertexId)
    const reach = building.type === 'city' ? 5.4 : 4.2
    for (const [extra, tone] of [[1.6, 90], [0.8, 160], [0, 255]]) { pen.fillStyle = `rgb(${tone} 0 0)`; pen.beginPath(); pen.arc(x, z, reach + extra, 0, Math.PI * 2); pen.fill() }
  }
  for (const plot of land.plots) {
    if (!plot.tile.number) continue
    const { at: [, py] } = PAINTED[plot.tile.id]
    const spot = numberAt(plot, numeral(py) * metresAt(plot.x, 45, plot.z) * 1.45 * (plot.terrain === 'ore' ? 0.8 : 1))
    const glyph = NUMERALS[plot.tile.number]
    pen.save()
    pen.translate(spot.x, spot.z)
    pen.rotate(Math.atan2(spot.x, 820 - spot.z))
    pen.scale((spot.high * 0.62) / 1000, spot.high / 1000)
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

const fence = (homes: Home[], stock: Stock, lanes: Array<Array<[number, number]>>) => {
  const walls = new Uint8Array(WALLS * WALLS)
  const grain = WALLS / SPAN
  const mark = (x: number, z: number, reach: number, tone = 1) => {
    const [i, j, r] = [(x / SPAN + 0.5) * WALLS, (z / SPAN + 0.5) * WALLS, reach * grain]
    for (let v = Math.floor(j - r); v <= j + r; v += 1) for (let u = Math.floor(i - r); u <= i + r; u += 1) if ((u + 0.5 - i) ** 2 + (v + 0.5 - j) ** 2 <= r * r) walls[v * WALLS + u] = tone
  }
  for (const lane of lanes) lane.forEach(([x, z], i) => { const [px, pz] = lane[Math.max(0, i - 1)]; for (const u of [0, 0.25, 0.5, 0.75]) mark(x + (px - x) * u, z + (pz - z) * u, 1.9, 2) })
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
  for (const { x, z, yaw, kind } of homes) if (kind === 'cottage') for (const [lx, lz] of [[2.35, 3.95], [3.5, 2.4]]) mark(x + lx * Math.cos(yaw) + lz * Math.sin(yaw), z - lx * Math.sin(yaw) + lz * Math.cos(yaw), 0.85)
  for (const { x, z, size } of stock.shrubs) if (size > 0.5) mark(x, z, size * 0.85)
  for (const { x, z } of stock.trees) mark(x, z, 0.55)
  for (const { x, z } of stock.pines) mark(x, z, 0.5)
  return walls
}

const terrace = (heights: Float32Array, { x, y, z, yaw, kind }: Home) => {
  const { length, width } = FOOTPRINT[kind]
  const [u, v] = [x, z].map((at) => at / STEP + (CELLS - 1) / 2)
  for (let j = Math.floor(v) - 9; j <= v + 9; j += 1) for (let i = Math.floor(u) - 9; i <= u + 9; i += 1) {
    const [dx, dz] = [(i - u) * STEP, (j - v) * STEP]
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)]
    const far = Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - length / 2 - 1.6), Math.max(0, Math.abs(dx * s + dz * c) - width / 2 - 1.6))
    const ease = Math.max(0, 1 - far / 5)
    heights[j * CELLS + i] += (y - 0.06 - heights[j * CELLS + i]) * ease * ease * (3 - 2 * ease)
  }
}

const crowns = (heights: Float32Array, stock: Stock, homes: Home[]) => {
  const tops = Float32Array.from(heights)
  const raiseTo = (x: number, z: number, reach: number, high: number) => {
    const [u, v, r] = [x / STEP + (CELLS - 1) / 2, z / STEP + (CELLS - 1) / 2, Math.max(1, reach / STEP)]
    for (let j = Math.ceil(v - r); j <= v + r; j += 1) for (let i = Math.ceil(u - r); i <= u + r; i += 1) if (i >= 0 && j >= 0 && i < CELLS && j < CELLS) tops[j * CELLS + i] = Math.max(tops[j * CELLS + i], high)
  }
  for (const { x, y, z, size } of stock.trees) raiseTo(x, z, 3 * size + 1, y + 9 * size)
  for (const { x, y, z, size } of stock.pines) raiseTo(x, z, 2.4 * size + 1, y + 14 * size)
  for (const { x, y, z, kind } of homes) raiseTo(x, z, FOOTPRINT[kind].length / 2 + 1, y + (kind === 'church' ? 23 : 11))
  return tops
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
  const { shift, stand } = chartOf(game.board, heightAt)
  const homes = settle(land, heightAt, game, stand)
  homes.forEach((home) => terrace(heights, home))
  const { canvas, read } = drawMap(land, game, homes)
  const stock = plantOut(land, heightAt, { read }, game, homes)
  const solid = createSolid()
  furnish(solid, stock.props)
  const foliage = createFoliage()
  foliage.grow(solid, stock, homes)
  const lanes = Object.keys(game.board.edges).map((id) => laneOf(game.board, id, 24))
  const walls = fence(homes, stock, lanes)
  const shut = (x: number, z: number) => (walls[Math.floor((z / SPAN + 0.5) * WALLS) * WALLS + Math.floor((x / SPAN + 0.5) * WALLS)] & 1) > 0
  const landings = Object.fromEntries(Object.keys(game.board.vertices).map((id) => {
    const { x, z, yaw } = landing(land, heightAt, game, homes, shut, id)
    return [id, { x, z, yaw }]
  }))
  const plain = solid.count
  raise(solid, homes)
  const actors: Actor[] = (['sheep', 'digger', 'tractor', 'turbine', 'washing', 'stack'] as const).flatMap((kind) => (stock.props.get(kind) ?? []).map(({ x, y, z, yaw, size = 1, seed }) => ({ kind, x, y: kind === 'stack' ? y + 12.2 * size : y, z, yaw, size: kind === 'stack' ? 2.2 * size : size, seed: seed ?? Math.abs(Math.sin(x * 12.9 + z * 78.2)) })))
  for (const home of homes) for (const [lx, ly, lz] of fluesOf(home)) {
    actors.push({ kind: 'chimney', x: home.x + lx * Math.cos(home.yaw) + lz * Math.sin(home.yaw), y: home.y + ly, z: home.z - lx * Math.sin(home.yaw) + lz * Math.cos(home.yaw), yaw: 0, size: 0.8, seed: Math.abs(Math.sin(home.x + home.z)), root: home.root })
  }
  return { actors, heights, fields, shift, plain, tops: crowns(heights, stock, homes), map: canvas.transferToImageBitmap(), solids: solid.finish(), foliage: foliage.finish(), homes, landings, walls, lanes }
}

export { METRES }
