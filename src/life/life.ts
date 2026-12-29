import { createKit, fetchArt } from '../gl/kit'
import { drive } from '../drive/store'
import type { Terrain } from '../game/types'
import { HIGH, WIDE, WING, type Point } from '../painted/frame'
import { voyage } from '../painted/voyage'
import { BEAT, createFlock, type Hill } from './flock'
import { LAND_FRAGMENT, LAND_VERTEX } from './paint'
import { createMarks, type Mark } from './marks'
import { drawClouds, drawGulls, drawMotes, drawSmoke, type Home } from './sky'
import type { Mooring } from '../painted/quay'
import { createRobber, drawBoats, drawDiggers, drawQuay } from './props'
import { createSprites } from './sprites'

const KINDS: Partial<Record<Terrain, number>> = { grain: 1, wool: 2, lumber: 3, ore: 4, brick: 5 }
const SLOTS = { land: 0, map: 1, fields: 2, grain: 3, art: 4, marks: 5 }
export type Country = { key: string; sheet: HTMLCanvasElement; terrains: Terrain[]; hills: Hill[] }

export const createLife = async (canvas: HTMLCanvasElement, groundAt: (at: Point) => number | undefined, stirred: () => void) => {
  const kit = createKit(canvas)
  if (!kit) return undefined
  const { gl } = kit
  const [marks, ...pages] = await Promise.all([createMarks(kit), ...['life-map.webp', 'field-map.png', 'living.webp'].map((name) => fetchArt(`/paint/${name}`, name === 'living.webp'))])
  const [map, fields, art] = pages
  const program = kit.built(LAND_VERTEX, LAND_FRAGMENT, SLOTS)
  const sprites = createSprites(kit, SLOTS)
  const page = kit.upload({ points: new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), order: new Uint32Array([0, 1, 2]) })
  const ids = kit.texture(fields, { smooth: false })
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  const held = [undefined, kit.texture(map, { smooth: false }), ids, kit.bristles(), kit.texture(art), marks.page] as (WebGLTexture | undefined)[]
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  const flock = createFlock(groundAt)
  let country: Country | undefined
  let kinds = new Float32Array(20)
  let view = [0, 0, 1]
  let full = { wide: 1, high: 1, view }
  let detail = 1
  let clock = 40
  const robber = createRobber()
  let homes: Home[] = []
  let moorings: Mooring[] = []
  let glows = new Float32Array(20)
  let [mood, wanted] = [0, 0]
  let blocked = -1
  let since = 0
  let owed = 0
  let last = 0
  let slow = 0
  let dirty = false
  let turn = 0

  const paint = (bare = false) => {
    if (!country) return
    dirty = false
    held.forEach((texture, slot) => kit.bind(slot, texture))
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, kit.wide, kit.high)
    program.use()
    program.num('view', view[0], view[1], view[2], 0)
    program.num('span', kit.wide, kit.high)
    program.num('clock', clock)
    program.num('mood', mood)
    program.num('haunted', blocked + 1 || -9)
    glows.forEach((glow, index) => program.num(`glows[${index}]`, glow))
    kinds.forEach((kind, index) => program.num(`kinds[${index}]`, kind))
    kit.draw(page)
    sprites.clear()
    drawBoats(sprites.put, clock)
    drawQuay(sprites.put, moorings, clock)
    if (!bare) drawDiggers(sprites.put, country.terrains.flatMap((terrain, index) => terrain === 'brick' ? [index] : []), blocked, Math.floor(clock * 12))
    if (!bare) {
      flock.draw(sprites.put)
      drawSmoke(sprites.put, homes, clock)
      const walking = robber.stride
      robber.draw(sprites.put, since)
      since = 0
      if (walking || robber.stride) stirred()
    }
    drawClouds(sprites.put, country.hills.filter((hill) => country!.terrains[hill.index] === 'ore'), clock)
    drawGulls(sprites.put, clock)
    drawMotes(sprites.put, clock)
    sprites.draw(view, clock, mood)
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
    if (drive.present || voyage.phase !== 'home' || calm.matches) { if (dirty) { mood = wanted; paint() } return }
    const step = Math.min(gap, 0.1)
    clock += step
    since = step
    mood += (wanted - mood) * (1 - Math.exp(-step * 7))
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
    look: (at?: Point) => { flock.look(at); robber.look(at) },
    mark: (next: Mark[], smoking: Home[], tense: boolean) => { homes = smoking; wanted = Number(tense); marks.lay(next); dirty = true },
    moor: (next: Mooring[]) => { moorings = next; dirty = true },
    glow: (next: number[]) => { glows = new Float32Array([0, ...next]); dirty = true },
    haunt: (hill: Hill | undefined) => { blocked = hill?.index ?? -1; robber.haunt(hill && { x: hill.at[0], y: hill.at[1] }, calm.matches); dirty = true },
    get stride() { return robber.stride },
    portrait: (on: CanvasRenderingContext2D, wide: number, bare: boolean) => {
      const scale = wide / (WIDE + 2 * WING)
      view = [WING * scale, 0, scale]
      kit.size(wide, Math.round(HIGH * scale))
      paint(bare)
      on.drawImage(canvas, -WING, 0, WIDE + 2 * WING, HIGH)
      fitted()
    },
    dispose: () => { cancelAnimationFrame(turn); kit.dispose() },
  }
}
export type Life = NonNullable<Awaited<ReturnType<typeof createLife>>>
