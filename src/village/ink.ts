import * as THREE from 'three'
import type { GameDisplayState } from '../game/types'
import { pipsFor } from '../game/board'
import { lanePoint, seeded, vertexPoint, type Land } from './land'

export const INK_SPAN = 800

type Stroke = Array<[number, number]>

const arc = (cx: number, cy: number, rx: number, ry: number, from: number, to: number, steps = 18): Stroke =>
  Array.from({ length: steps + 1 }, (_, index) => {
    const angle = ((from + ((to - from) * index) / steps) * Math.PI) / 180
    return [cx + Math.cos(angle) * rx, cy + Math.sin(angle) * ry]
  })

const DIGITS: Record<string, { width: number; strokes: Stroke[] }> = {
  0: { width: 0.62, strokes: [arc(0, 0, 0.27, 0.46, -90, 270, 30)] },
  1: { width: 0.34, strokes: [[[-0.14, -0.3], [0.03, -0.46], [0.03, 0.46]]] },
  2: { width: 0.6, strokes: [[...arc(0, -0.2, 0.26, 0.26, -170, 30, 14), [-0.27, 0.45], [0.29, 0.45]]] },
  3: { width: 0.58, strokes: [arc(-0.02, -0.225, 0.24, 0.235, -150, 90, 14), arc(-0.02, 0.215, 0.28, 0.245, -90, 150, 16)] },
  4: { width: 0.64, strokes: [[[0.1, 0.47], [0.1, -0.46], [-0.31, 0.2], [0.31, 0.2]]] },
  5: { width: 0.6, strokes: [[[0.24, -0.45], [-0.19, -0.45], [-0.23, -0.05], ...arc(-0.01, 0.17, 0.28, 0.285, -120, 145, 18)]] },
  6: { width: 0.6, strokes: [[[0.17, -0.47], [-0.1, -0.2], ...arc(0, 0.18, 0.27, 0.275, -165, 195, 26)]] },
  8: { width: 0.62, strokes: [arc(0, -0.235, 0.215, 0.22, -90, 270, 22), arc(0, 0.215, 0.275, 0.245, -90, 270, 24)] },
  9: { width: 0.6, strokes: [[[-0.17, 0.47], [0.1, 0.2], ...arc(0, -0.18, 0.27, 0.275, 15, 375, 26)]] },
}

export const numeralSpot = (terrain: string) => terrain === 'ore'
  ? { u: 0, v: 0.25, height: 42 }
  : { u: 0, v: 0.06, height: 58 }

export const numeralWeight = (value: number) => 6.4 + pipsFor(value) * 0.62

export type Ink = ReturnType<typeof createInk>

export const createInk = (size: number) => {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d', { alpha: false, willReadFrequently: true })!
  const texture = new THREE.CanvasTexture(canvas)
  texture.flipY = false
  texture.colorSpace = THREE.NoColorSpace
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.anisotropy = 8
  const scale = size / INK_SPAN

  const trace = (points: Array<[number, number]>, width: number, color: string) => {
    context.strokeStyle = color
    context.lineWidth = width
    context.beginPath()
    points.forEach(([x, z], index) => (index ? context.lineTo(x, z) : context.moveTo(x, z)))
    context.stroke()
  }

  const numeral = (value: number, cx: number, cz: number, tall: number) => {
    const text = String(value)
    const glyphs = [...text].map((digit) => DIGITS[digit])
    const gap = 0.14
    const total = glyphs.reduce((sum, glyph) => sum + glyph.width, 0) + gap * (glyphs.length - 1)
    const fit = Math.min(1, 1.12 / total)
    const heavy = numeralWeight(value)
    let cursor = -total / 2
    for (const glyph of glyphs) {
      const middle = cursor + glyph.width / 2
      for (const [extra, tone] of [[4, '#003000'], [2, '#006000'], [0, '#00ff00']] as Array<[number, string]>) for (const stroke of glyph.strokes) trace(stroke.map(([x, y]) => [cx + (middle + x) * tall * fit, cz + y * tall * (0.5 + fit * 0.5)]), heavy + extra, tone)
      cursor += glyph.width + gap
    }
  }

  const draw = (land: Land, game: Pick<GameDisplayState, 'board' | 'roadOwners' | 'buildings'>) => {
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.globalCompositeOperation = 'source-over'
    context.fillStyle = '#000'
    context.fillRect(0, 0, size, size)
    context.setTransform(scale, 0, 0, scale, size / 2, size / 2)
    context.globalCompositeOperation = 'lighten'
    context.lineCap = 'round'
    context.lineJoin = 'round'

    for (const edgeId of Object.keys(land.board.edges)) {
      const built = Boolean(game.roadOwners[edgeId])
      const points = Array.from({ length: 13 }, (_, index) => {
        const point = lanePoint(land.board, edgeId, index / 12)
        return [point.x, point.z] as [number, number]
      })
      if (built) {
        trace(points, 7.4, '#300000')
        trace(points, 5.6, '#580000')
        trace(points, 4.4, '#d40000')
        trace(points, 0.7, '#ff0000')
        continue
      }
      trace(points, 2.6, '#280000')
      trace(points, 1.5, '#6c0000')
    }
    for (const vertexId of Object.keys(land.board.vertices)) {
      const building = game.buildings[vertexId]
      const { x, z } = vertexPoint(land.board, vertexId)
      if (!building) {
        context.fillStyle = '#460000'
        context.beginPath()
        context.arc(x, z, 1.6, 0, Math.PI * 2)
        context.fill()
        continue
      }
      const random = seeded(`yard-${vertexId}`)
      const reach = building.type === 'city' ? 26 : 16
      context.fillStyle = '#3c0040'
      for (let blob = 0; blob < 14; blob += 1) {
        const angle = random() * Math.PI * 2
        const far = random() * reach * 0.62
        context.beginPath()
        context.arc(x + Math.cos(angle) * far, z + Math.sin(angle) * far, reach * (0.2 + random() * 0.24), 0, Math.PI * 2)
        context.fill()
      }
      context.fillStyle = '#c80000'
      context.beginPath()
      context.arc(x, z, building.type === 'city' ? 7 : 3.4, 0, Math.PI * 2)
      context.fill()
    }
    for (const cove of land.coves) {
      trace([[cove.x, cove.z], [cove.x + cove.ox * 34, cove.z + cove.oz * 34]], 3, '#b00000')
    }
    for (const plot of land.plots) {
      if (!plot.tile.number) continue
      const spot = numeralSpot(plot.terrain)
      numeral(plot.tile.number, plot.x + spot.u * 72, plot.z + spot.v * 72, spot.height)
    }
    texture.needsUpdate = true
  }

  const image = { data: new Uint8ClampedArray(0) }
  const settle = () => { image.data = context.getImageData(0, 0, size, size).data }
  const read = (x: number, z: number) => {
    const px = Math.min(size - 1, Math.max(0, Math.floor((x / INK_SPAN + 0.5) * size)))
    const pz = Math.min(size - 1, Math.max(0, Math.floor((z / INK_SPAN + 0.5) * size)))
    const at = (pz * size + px) * 4
    return { track: image.data[at] / 255, numeral: image.data[at + 1] / 255, yard: image.data[at + 2] / 255 }
  }

  return { texture, draw: (land: Land, game: Pick<GameDisplayState, 'board' | 'roadOwners' | 'buildings'>) => { draw(land, game); settle() }, read, dispose: () => texture.dispose() }
}
