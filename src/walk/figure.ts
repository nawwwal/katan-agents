import { paintId, type PaintName } from './paints'
import { SOLID_STRIDE } from './solid'

type Sheet = { points: number; order: number; poses: number; span: number; paints: PaintName[] }
const STROKE_SIZE = 3.6

export const fetchFigure = async (path: string, name: string) => {
  const answer = await fetch(path)
  if (!answer.ok) throw new Error(path)
  const data = await answer.arrayBuffer()
  const head = new DataView(data).getUint32(0, true)
  const { points, order: corners, poses, span, paints } = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, head))) as Sheet
  const even = (size: number) => size + (-size & 3)
  let from = 4 + head
  const take = (size: number) => { const at = from; from += even(size); return at }
  const cloth = new Int16Array(data, take(points * 4), points * 2)
  const order = new Uint16Array(data, take(corners * 2), corners)
  const places = Array.from({ length: poses }, () => new Int16Array(data, take(points * 6), points * 3))
  const coats = new Uint8Array(data, from, corners / 3)
  const slopes = new Int8Array(data, from + corners / 3, poses * points * 3)
  return Object.fromEntries(places.map((place, pose) => {
    const solids = new Float32Array(corners * SOLID_STRIDE)
    order.forEach((point, corner) => {
      const at = corner * SOLID_STRIDE
      for (let axis = 0; axis < 3; axis += 1) {
        solids[at + axis] = (place[point * 3 + axis] / 32767) * span
        solids[at + 3 + axis] = slopes[(pose * points + point) * 3 + axis] / 127
      }
      solids[at + 6] = (cloth[point * 2] / 8000) * STROKE_SIZE
      solids[at + 7] = (cloth[point * 2 + 1] / 8000) * STROKE_SIZE
      solids[at + 8] = paintId[paints[coats[Math.floor(corner / 3)]]]
    })
    return [`${name}${pose}`, { solids, strokes: new Float32Array(0) }]
  }))
}
