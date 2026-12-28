import { createKit, fetchArt } from '../dive/kit'
import { drive } from '../drive/store'
import type { Terrain } from '../game/types'
import { HIGH, WIDE, type Point } from '../painted/frame'
import { voyage } from '../painted/voyage'
import { BEAT, createFlock, type Hill } from './flock'
import { LAND_FRAGMENT, LAND_VERTEX } from './paint'
import { drawClouds, drawGulls } from './sky'
import { createGiant, drawBoats, drawDiggers } from './props'
import { createSprites } from './sprites'

const KINDS: Partial<Record<Terrain, number>> = { grain: 1, wool: 2, lumber: 3, ore: 4, brick: 5 }
const SLOTS = { land: 0, map: 1, fields: 2, grain: 3, art: 4 }
export type Country = { key: string; sheet: HTMLCanvasElement; terrains: Terrain[]; hills: Hill[] }

export const createLife = async (canvas: HTMLCanvasElement, groundAt: (at: Point) => number | undefined) => {
  const kit = createKit(canvas)
  if (!kit) return undefined
  const { gl } = kit
  const [map, fields, art] = await Promise.all(['life-map.webp', 'field-map.png', 'living.webp'].map((name) => fetchArt(`/paint/${name}`, name === 'living.webp')))
  const program = kit.built(LAND_VERTEX, LAND_FRAGMENT, SLOTS)
  const sprites = createSprites(kit, SLOTS)
  const page = kit.upload({ points: new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), order: new Uint32Array([0, 1, 2]) })
  const ids = kit.texture(fields, { smooth: false })
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  const held = [undefined, kit.texture(map, { smooth: false }), ids, kit.bristles(), kit.texture(art)] as (WebGLTexture | undefined)[]
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  const flock = createFlock(groundAt)
  let country: Country | undefined
  let kinds = new Float32Array(20)
  let view = [0, 0, 1]
  let full = { wide: 1, high: 1, view }
  let detail = 1
  let clock = 40
  const giant = createGiant()
  let blocked = -1
  let since = 0
  let owed = 0
  let last = 0
  let slow = 0
  let dirty = false
  let turn = 0

  const paint = () => {
    if (!country) return
    dirty = false
    held.forEach((texture, slot) => kit.bind(slot, texture))
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, kit.wide, kit.high)
    program.use()
    program.num('view', view[0], view[1], view[2], 0)
    program.num('span', kit.wide, kit.high)
    program.num('clock', clock)
    kinds.forEach((kind, index) => program.num(`kinds[${index}]`, kind))
    kit.draw(page)
    sprites.clear()
    drawBoats(sprites.put, clock)
    drawDiggers(sprites.put, country.terrains.flatMap((terrain, index) => terrain === 'brick' ? [index] : []), blocked, Math.floor(clock * 12))
    flock.draw(sprites.put)
    giant.draw(sprites.put, clock, since)
    since = 0
    drawClouds(sprites.put, country.hills.filter((hill) => country!.terrains[hill.index] === 'ore'), clock)
    drawGulls(sprites.put, clock)
    sprites.draw(view)
  }
  const fitted = () => {
    view = full.view.map((value) => value * detail)
    kit.size(Math.round(full.wide * detail), Math.round(full.high * detail))
    paint()
  }
  const run = (now: number) => {
    turn = requestAnimationFrame(run)
    const gap = (now - last) / 1000
    if (gap < 0.0135) return
    last = now
    if (drive.present || voyage.phase !== 'home' || calm.matches) { if (dirty) paint(); return }
    const step = Math.min(gap, 0.1)
    clock += step
    since = step
    owed += step
    while (owed >= BEAT) { owed -= BEAT; flock.beat() }
    slow = gap > 0.024 && gap < 0.2 ? slow + 1 : Math.max(0, slow - 0.25)
    if (slow > 30 && detail > 0.5) { slow = 0; detail -= 0.25; fitted() } else paint()
  }
  turn = requestAnimationFrame(run)

  return {
    dress: (next: Country) => {
      if (next.key !== country?.key) flock.settle(next.hills.filter((hill) => next.terrains[hill.index] === 'wool'))
      country = next
      kinds = new Float32Array([0, ...next.terrains.map((terrain) => KINDS[terrain] ?? 0)])
      if (held[0]) gl.deleteTexture(held[0])
      held[0] = kit.texture(next.sheet, { smooth: false })
      dirty = true
    },
    size: (wide: number, high: number, left: number, top: number, scale: number) => { full = { wide, high, view: [left, top, scale] }; fitted() },
    look: flock.look,
    haunt: (hill: Hill | undefined) => { blocked = hill?.index ?? -1; giant.haunt(hill && { x: hill.at[0], y: hill.at[1] }); dirty = true },
    portrait: (on: CanvasRenderingContext2D, wide: number) => {
      const scale = wide / WIDE
      view = [0, 0, scale]
      kit.size(wide, Math.round(HIGH * scale))
      paint()
      on.drawImage(canvas, 0, 0, WIDE, HIGH)
      fitted()
    },
    dispose: () => { cancelAnimationFrame(turn); kit.dispose() },
  }
}
export type Life = NonNullable<Awaited<ReturnType<typeof createLife>>>
