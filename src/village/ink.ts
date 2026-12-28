import * as THREE from 'three'
import type { GameDisplayState } from '../game/types'
import { LETTERS } from './letters'
import { NUMERALS } from './numerals'
import { lanePoint, seeded, vertexPoint, type Land } from './land'

export const INK_SPAN = 800

export const numeralSpot = (terrain: string) => terrain === 'ore'
  ? { u: 0, v: 0.20, height: 42 }
  : { u: 0, v: 0.03, height: 56 }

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

  const written = new Map(Object.entries(LETTERS).map(([letter, glyph]) => [letter, new Path2D(glyph.path)]))
  const cut = (outline: Path2D, wide: number, cx: number, cz: number, tall: number) => {
    const across = Math.min(tall * 0.94, 70 / wide) / 1000
    context.save()
    context.translate(cx, cz)
    context.scale(across, tall / 1000)
    for (const [width, tone] of [[90, '#002400'], [52, '#004c00'], [20, '#008000']] as Array<[number, string]>) {
      context.strokeStyle = tone
      context.lineWidth = width
      context.stroke(outline)
    }
    context.fillStyle = '#00ff00'
    context.fill(outline)
    context.restore()
  }
  const pips = (value: number, cx: number, cz: number) => {
    const count = 6 - Math.abs(7 - value)
    for (const [reach, tone] of [[3.0, '#002400'], [2.5, '#004c00'], [2.05, '#00ff00']] as Array<[number, string]>) {
      context.fillStyle = tone
      for (let index = 0; index < count; index += 1) {
        context.beginPath()
        context.arc(cx + (index - (count - 1) / 2) * 7.4, cz, reach, 0, Math.PI * 2)
        context.fill()
      }
    }
  }
  const outlines = new Map(Object.entries(NUMERALS).map(([value, glyph]) => [Number(value), new Path2D(glyph.path)]))
  const draw = (land: Land, game: Pick<GameDisplayState, 'board' | 'roadOwners' | 'buildings'>, word?: string) => {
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
      const points = Array.from({ length: 25 }, (_, index) => {
        const point = lanePoint(land.board, edgeId, index / 24)
        return [point.x, point.z] as [number, number]
      })
      if (built) {
        trace(points, 5.6, '#300000')
        trace(points, 4.3, '#580000')
        trace(points, 3.3, '#d40000')
        trace(points, 0.55, '#ff0000')
        continue
      }
      trace(points, 2.6, '#280000')
      trace(points, 1.5, '#6c0000')
    }
    for (const plot of land.plots) {
      if (plot.terrain !== 'wool' && plot.terrain !== 'ore' && plot.terrain !== 'desert') continue
      const random = seeded(`${land.seed}/path/${plot.tile.id}`)
      const from = random() * Math.PI * 2
      const to = from + Math.PI * (0.7 + random() * 0.5)
      const by = (random() < 0.5 ? -1 : 1) * (8 + random() * 16)
      const points = Array.from({ length: 25 }, (_, index) => {
        const t = index / 24
        const wide = Math.sin(t * Math.PI) * by + Math.sin(t * 11 + from) * 1.6
        const x = Math.cos(from) * 60 * (1 - t) + Math.cos(to) * 60 * t - Math.sin(from) * wide
        const z = Math.sin(from) * 60 * (1 - t) + Math.sin(to) * 60 * t + Math.cos(from) * wide
        return [plot.x + x, plot.z + z] as [number, number]
      })
      trace(points, 1.5, '#200000')
      trace(points, 0.7, '#3a0000')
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
    if (word) {
      const row = land.plots.filter((plot) => Math.abs(plot.z) < 1).sort((left, right) => left.x - right.x)
      row.forEach((plot, index) => { const letter = word[index]; if (LETTERS[letter]) cut(written.get(letter)!, LETTERS[letter].wide, plot.x, plot.z + 4, 66) })
    } else for (const plot of land.plots) {
      if (!plot.tile.number) continue
      const spot = numeralSpot(plot.terrain)
      cut(outlines.get(plot.tile.number)!, NUMERALS[plot.tile.number].wide, plot.x + spot.u * 72, plot.z + spot.v * 72, spot.height)
      pips(plot.tile.number, plot.x + spot.u * 72, plot.z + spot.v * 72 + spot.height / 2 + 7.6)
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

  return { texture, draw: (land: Land, game: Pick<GameDisplayState, 'board' | 'roadOwners' | 'buildings'>, word?: string) => { draw(land, game, word); settle() }, read, dispose: () => texture.dispose() }
}
