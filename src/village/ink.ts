import * as THREE from 'three'
import type { GameDisplayState } from '../game/types'
import { LETTERS } from './letters'
import { NUMERALS } from './numerals'
import { lanePoint, seeded, vertexPoint, type Land, type Plot } from './land'

export const INK_SPAN = 800

type Built = Record<string, { type: string }>

export const numberAt = (land: Land, buildings: Built, plot: Plot) => {
  const high = 41 - plot.z * 0.034 - (plot.terrain === 'ore' ? 4 : 0)
  const wide = NUMERALS[plot.tile.number!].wide * Math.min(high * 0.90, 76 / NUMERALS[plot.tile.number!].wide)
  const home = plot.terrain === 'ore' ? 16 : plot.terrain === 'brick' ? -12 : 3
  const near = Object.entries(buildings).map(([id, built]) => ({ ...vertexPoint(land.board, id), reach: built.type === 'city' ? 45 : 33 })).filter((spot) => Math.hypot(spot.x - plot.x, spot.z - plot.z) < 90)
  const below = near.some((spot) => spot.z > plot.z + 40 && Math.abs(spot.x - plot.x) < 15)
  for (const other of land.plots) if (other.terrain === 'ore' && other.z - plot.z > 60 && other.z - plot.z < 130 && Math.abs(other.x - plot.x) < 80) near.push({ x: other.x, z: other.z - 34, reach: 46 })
  const swing = below ? 0 : 27
  let best = { x: plot.x, z: plot.z + home, wide, high }
  let least = Infinity
  for (let dx = -swing; dx <= swing; dx += 3) for (let dz = plot.terrain === 'ore' ? 0 : -24; dz <= 24; dz += 3) {
    const x = plot.x + dx
    const z = plot.z + dz
    const inset = Math.min(...[-1, 1].flatMap((side) => [-1, 1].map((end) => land.inside(plot, x + (side * wide) / 2, z + (end * high) / 2))))
    let cost = (dx * dx * 0.8 + (dz - home) ** 2) * 0.3 + Math.max(0, 9 - inset) ** 2 * 5
    if (plot.terrain === 'ore') cost += Math.max(0, ...[-1, 0, 1].map((side) => land.height(x + (side * wide) / 2, z - high / 2) - land.height(x, z + high / 2) - 14)) ** 2 * 6
    for (const spot of near) {
      const south = spot.z - z
      const gap = Math.hypot(Math.max(0, Math.abs(spot.x - x) - wide / 2), Math.max(0, south > 0 ? south - high / 2 - 18 : -south - high / 2))
      cost += Math.max(0, spot.reach - gap) ** 2
    }
    if (cost < least) { least = cost; best = { x, z, wide, high } }
  }
  return best
}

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
  const cut = (outline: Path2D, wide: number, cx: number, cz: number, tall: number, turn = 0) => {
    const across = Math.min(tall * 0.90, 76 / wide) / 1000
    context.save()
    context.translate(cx, cz)
    context.rotate(turn)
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
        trace(points, 7, '#300000')
        trace(points, 5.8, '#580000')
        trace(points, 3.3, '#d40000')
        trace(points, 0.8, '#ff0000')
        continue
      }
      trace(points, 7, '#260000')
      trace(points, 5.4, '#580000')
      trace(points, 2.7, '#d40000')
      trace(points, 0.65, '#ff0000')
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
      const points = Array.from({ length: 20 }, (_, index) => {
        const along = (index / 19) * 15
        const side = Math.sin((index / 19) * Math.PI * 1.5) * 5
        return [cove.x + cove.ox * along - cove.oz * side, cove.z + cove.oz * along + cove.ox * side] as [number, number]
      })
      trace(points, 3.2, '#260000')
      trace(points, 1.9, '#700000')
    }
    if (word) {
      const row = land.plots.filter((plot) => Math.abs(plot.z) < 1).sort((left, right) => left.x - right.x)
      row.forEach((plot, index) => { const letter = word[index]; if (LETTERS[letter]) cut(written.get(letter)!, LETTERS[letter].wide, plot.x, plot.z + 11, 56) })
    } else for (const plot of land.plots) {
      if (!plot.tile.number) continue
      const spot = numberAt(land, game.buildings, plot)
      cut(outlines.get(plot.tile.number)!, NUMERALS[plot.tile.number].wide, spot.x, spot.z, spot.high, Math.atan2(spot.x, 820 - spot.z))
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
