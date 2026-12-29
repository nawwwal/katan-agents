import type { Board } from '../game/types'
import { nearness } from '../painted/frame'
import island from '../painted/island.json'
import type { Sheet } from '../village/corners'
import { lanePoint, METRES, vertexPoint } from '../village/land'
import type { HeightAt, Root } from '../village/plots'
import { BOARD, frameOf } from './view'

export const REACH = 800
export const KNOTS = 81
const CELL = REACH / (KNOTS - 1)
const CORNERS = island.corners as unknown as Record<string, [number, number]>
const BORDERS = island.borders as unknown as Record<string, Array<[number, number]>>
const FIELDS = island.fields as unknown as Record<string, { at: [number, number] }>
const LENS = frameOf(BOARD, 1.5)

export const metresAt = (x: number, y: number, z: number) => ((x - BOARD.x) * LENS.ahead[0] + (y - BOARD.y) * LENS.ahead[1] + (z - BOARD.z) * LENS.ahead[2]) * LENS.tan / 512

export const unproject = (px: number, py: number, y: number) => {
  const [u, v] = [((px / 1536) * 2 - 1) * LENS.tan * 1.5, (1 - py / 512) * LENS.tan]
  const ray = [0, 1, 2].map((i) => LENS.ahead[i] + LENS.right[i] * u + LENS.up[i] * v)
  const far = (y - BOARD.y) / ray[1]
  return { x: BOARD.x + ray[0] * far, z: BOARD.z + ray[2] * far }
}

export const readShift = (shift: Float32Array, x: number, z: number): [number, number] => {
  const [u, v] = [x, z].map((at) => Math.min(KNOTS - 1.001, Math.max(0, at / CELL + (KNOTS - 1) / 2)))
  const [i, j] = [Math.floor(u), Math.floor(v)]
  const [p, q] = [u - i, v - j]
  const read = (c: number) => {
    const at = (j * KNOTS + i) * 2 + c
    return (shift[at] * (1 - p) + shift[at + 2] * p) * (1 - q) + (shift[at + KNOTS * 2] * (1 - p) + shift[at + KNOTS * 2 + 2] * p) * q
  }
  return [read(0), read(1)]
}

export const chartOf = (board: Board, heightAt: HeightAt) => {
  const pins: Array<[number, number, number, number]> = []
  const pin = (x: number, z: number, [px, py]: [number, number]) => {
    const to = unproject(px, py, heightAt(x, z))
    pins.push([x, z, to.x - x, to.z - z])
  }
  for (const id of Object.keys(board.vertices)) { const { x, z } = vertexPoint(board, id); pin(x, z, CORNERS[id]) }
  for (const hex of board.hexes) pin(hex.x * METRES, hex.z * METRES, FIELDS[hex.id].at)
  for (const [id, line] of Object.entries(BORDERS)) {
    const [a] = board.edges[id].vertices
    const same = Math.hypot(line[0][0] - CORNERS[a][0], line[0][1] - CORNERS[a][1]) < Math.hypot(line.at(-1)![0] - CORNERS[a][0], line.at(-1)![1] - CORNERS[a][1])
    line.forEach((spot, i) => { const t = i / (line.length - 1); const { x, z } = lanePoint(board, id, same ? t : 1 - t); pin(x, z, spot) })
  }
  const shift = new Float32Array(KNOTS * KNOTS * 2)
  for (let j = 0; j < KNOTS; j += 1) for (let i = 0; i < KNOTS; i += 1) {
    const [x, z] = [(i - (KNOTS - 1) / 2) * CELL, (j - (KNOTS - 1) / 2) * CELL]
    let [sum, sx, sz] = [1e-9, 0, 0]
    for (const [px, pz, dx, dz] of pins) {
      const far = (px - x) ** 2 + (pz - z) ** 2
      const w = Math.exp(-far / 160) + 1e-3 / (1 + far / 400) ** 2
      sum += w
      sx += dx * w
      sz += dz * w
    }
    const calm = Math.min(1, Math.max(0, (Math.hypot(x, z) - 330) / 70))
    shift[(j * KNOTS + i) * 2] = (sx / sum) * (1 - calm)
    shift[(j * KNOTS + i) * 2 + 1] = (sz / sum) * (1 - calm)
  }
  const stand = (vertexId: string, sheet: Sheet, art: [number, number], home: { x: number; y: number; z: number }): Root => {
    const [cx, cy] = CORNERS[vertexId]
    const near = nearness(cy)
    const scale = (sheet.high * near) / sheet.tall
    const pivot = vertexPoint(board, vertexId)
    const y = heightAt(pivot.x, pivot.z)
    const to = unproject(cx + (art[0] - sheet.foot[0]) * scale, cy + 20 * near + (art[1] - sheet.foot[1]) * scale, y)
    const grown = (scale * metresAt(to.x, y, to.z)) / sheet.metre
    const root = { x: home.x, y: home.y, z: home.z }
    for (let i = 0; i < 12; i += 1) {
      const [sx, sz] = readShift(shift, root.x, root.z)
      root.x = (home.x * grown + sx - to.x) / (grown - 1)
      root.z = (home.z * grown + sz - to.z) / (grown - 1)
      root.y = (home.y * grown - y) / (grown - 1)
    }
    return [root.x, root.y, root.z, grown - 1]
  }
  return { shift, stand }
}
