import plan from './lane.json'
import swell from './swell.json'
import { createKit, fetchArt } from './kit'
import { BACKDROP, COVER, EAR, EAR_PLACE, FINISH, ISLAND, PLACE, SMOKE } from './paint'
import { createScene, type Piece } from './scene'
import { landAt, laneShapes, LANDING, sheet, FIELD, FIELD_EDGE, type LaneName } from './shapes'
import { FRAME, ISLE, LANE, matrixOf, unproject, type Eye } from './space'
import { STATIONS, type Station } from './path'

export type Glimpse = {
  isle?: Eye
  lane?: Eye
  tear?: number
  rush?: number
  heart?: [number, number]
  from?: Station | 'land'
  to?: Station | 'land'
  turn?: number
  beat?: number
  alive?: number
  people?: boolean
  spare?: Station
  bare?: boolean
  ears?: boolean
}

const PIECES: Piece<LaneName>[] = [
  { name: 'farTree', crop: 'farTree', trust: true, beyond: true, base: [0.14, 0.16, 0.36] },
  { name: 'hill', crop: 'hill', trust: true, beyond: true, base: [0.95, 0.62, 0.16] },
  { name: 'nearTree', crop: 'nearTree', trust: true, beyond: true, base: [0.13, 0.16, 0.34] },
  { name: 'ground', crop: 'ground', trust: true, beyond: true, base: [0.86, 0.66, 0.42] },
  { name: 'kerb', crop: 'kerb', lead: 0.12, base: [0.8, 0.6, 0.6] },
  { name: 'stop', crop: 'stop', lead: 0.12, base: [0.4, 0.3, 0.5] },
  { name: 'wheat', beyond: true, base: [0.98, 0.7, 0.2] },
  { name: 'row', crop: 'row', base: [0.8, 0.35, 0.4] },
  { name: 'redBulk', beyond: true, base: [0.36, 0.2, 0.42] },
  { name: 'redNear', beyond: true, base: [0.93, 0.3, 0.32] },
  { name: 'red', crop: 'red', base: [0.93, 0.3, 0.32] },
  { name: 'cornerBulk', beyond: true, base: [0.3, 0.17, 0.42] },
  { name: 'glass', crop: 'glass', base: [0.95, 0.6, 0.35] },
  { name: 'cornerNear', beyond: true, base: [0.98, 0.72, 0.56] },
  { name: 'corner', crop: 'corner', base: [0.98, 0.72, 0.56] },
  { name: 'terrace', crop: 'terrace', lead: 0.05, beyond: true, base: [0.9, 0.5, 0.35] },
  { name: 'pots', crop: 'pots', base: [0.8, 0.4, 0.3] },
  { name: 'hedgeR', crop: 'hedgeR', beyond: true, base: [0.12, 0.2, 0.26] },
  { name: 'hedgeL', crop: 'hedgeL', beyond: true, base: [0.12, 0.2, 0.26] },
  { name: 'gate', crop: 'gate', lead: 0.3, base: [0.8, 0.45, 0.3] },
  { name: 'hedgeNear', beyond: true, base: [0.16, 0.25, 0.28] },
  ...(['van', 'gardener', 'shade', 'boy', 'dog', 'woman'] as const).map((name) => ({ name, crop: name, base: [0, 0, 0], lead: 0.12, loose: true }) satisfies Piece<LaneName>),
]
const CHIMNEYS: [LaneName, number, number, number, number][] = [['smokeRow', -5.02, 6.35, 2.6, 3.1], ['smokeFar', 8.65, 7.4, 3, 4.6]]
const BASE = '/paint/lane/'
export const createDive = (canvas: HTMLCanvasElement) => {
  const kit = createKit(canvas)
  if (!kit) return undefined
  const { gl, built, upload, draw, texture, bind, makeStage } = kit
  const landEye: Eye = { at: LANDING, yaw: 0, pitch: 0, roll: 0, lens: LANE }
  const lane = createScene<LaneName, Station>(kit, { plan: plan as unknown as { size: number[]; pieces: Record<string, number[]> }, shapes: laneShapes, pieces: PIECES, stops: STATIONS, landing: landEye })
  const { forms, land: landing } = lane
  const smoke = built(PLACE, SMOKE, { grain: 1 })
  const backdrop = built(PLACE, BACKDROP, { atlas: 0 })
  const island = built(PLACE, ISLAND, { isle: 0, goods: 2, under: 3, mask: 4 })
  const ear = built(EAR_PLACE, EAR, { atlas: 0 })
  const finish = built(COVER, FINISH, { now: 0, next: 2, grain: 1 })

  const cover = upload(sheet(1, 1, (u, v) => [u * 2 - 1, v * 2 - 1, 0]))
  const swellAt = (x: number, y: number) => {
    const [i, j] = [Math.max(0, Math.min(71, (x / 1536) * 72 - 0.5)), Math.max(0, Math.min(47, (y / 1024) * 48 - 0.5))]
    const [a, b] = [Math.floor(i), Math.floor(j)]
    const [p, q] = [i - a, j - b]
    const cell = (r: number, c: number) => swell[Math.min(47, r)][Math.min(71, c)]
    return (cell(b, a) * (1 - p) + cell(b, a + 1) * p) * (1 - q) + (cell(b + 1, a) * (1 - p) + cell(b + 1, a + 1) * p) * q
  }
  const isleForms = {
    drop: upload(sheet(16, 60, (u, v) => {
      const y = v < 0.3 ? -1600 + (v / 0.3) * 1713 : 113 + ((v - 0.3) / 0.7) * 1300
      const z = y <= 113 ? 900 : 40 + 860 * Math.max(0, (1413 - y) / 1300) ** 3.4
      return unproject(-1500 + u * 4536, y, z, ISLE, [0, 0, 0])
    })),
    land: upload(sheet(192, 120, (u, v) => {
      const [x, y] = [u * 1536, 850 - v * 800]
      const z = y > 740 ? 122 - (y - 740) * 0.04 : 122 + ((740 - y) / 640) * 133
      return unproject(x, y, z - 7 * swellAt(x, y), ISLE, [0, 0, 0])
    })),
    truck: upload(sheet(24, 8, (u, v) => unproject(u * 1536, 1024 - v * 420, 6 + v * 3.4, ISLE, [0, 0, 0]))),
  }
  const ears = (() => {
    const hold = gl.createVertexArray()
    gl.bindVertexArray(hold)
    const blade = sheet(4, 6, (u, v) => [u - 0.5, v, 0])
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, blade.points, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, blade.order, gl.STATIC_DRAW)
    let state = 11
    const roll = () => { state = (state * 16807) % 2147483647; return state / 2147483647 }
    const seeds: number[][] = []
    for (let z = FIELD_EDGE - 1.2; z > -66; z -= 0.62) {
      const wide = 16
      for (let x = -wide; x < wide - 4; x += 1.05) seeds.push([x + (roll() - 0.5) * 0.9 - 2, FIELD - 0.45, z + (roll() - 0.5) * 0.5, 1.0 + roll() * 0.42])
    }
    seeds.sort((a, b) => b[2] - a[2])
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(seeds.flat()), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(1)
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0)
    gl.vertexAttribDivisor(1, 1)
    return { hold, order: blade.order.length, count: seeds.length }
  })()
  gl.bindVertexArray(null)

  const shelf: Record<string, WebGLTexture> = {}
  const isleView = matrixOf({ at: [0, 0, 0], yaw: 0, pitch: 0, roll: 0, lens: ISLE })
  const [first, second] = [makeStage(), makeStage()]

  const cropOf = (anchor: number) => {
    const ratio = kit.wide / kit.high / (FRAME.wide / FRAME.high)
    return { x: Math.max(1, 1 / ratio), y: Math.max(1, ratio), anchor }
  }

  const paintLane = (look: Glimpse) => {
    const view = matrixOf(look.lane!, cropOf(0))
    gl.disable(gl.DEPTH_TEST)
    backdrop.use()
    backdrop.grid('view', view)
    backdrop.grid('land', landing)
    bind(0, shelf.drop)
    draw(forms.drop)
    gl.enable(gl.DEPTH_TEST)
    lane.paint(look.lane!, view, look, (piece) => piece.loose ? look.people !== false : true)
    const beat = Math.floor((look.beat ?? 0) * 12)
    const alive = look.people === false ? 0 : look.alive ?? 0
    if (alive > 0.01) {
      bind(1, shelf.grain)
        smoke.use()
        smoke.grid('view', view)
        smoke.num('beat', beat / 12)
        smoke.num('alive', alive)
        gl.depthMask(false)
        for (const [name, x, y, wide, high] of CHIMNEYS) {
          smoke.num('foot', x, y, 0)
          smoke.num('tall', wide, high)
          draw(forms[name])
        }
        gl.depthMask(true)
    }
    if (look.lane!.at[2] < 3 && !look.bare && look.ears !== false) {
      ear.use()
      ear.grid('view', view)
      ear.num('gust', Math.floor((look.beat ?? 0) * 12) / 12)
      bind(0, shelf.ear)
      gl.bindVertexArray(ears.hold)
      gl.depthMask(false)
      gl.drawElementsInstanced(gl.TRIANGLES, ears.order, gl.UNSIGNED_INT, 0, ears.count)
      gl.depthMask(true)
    }
  }
  const paintIsle = (look: Glimpse) => {
    const view = matrixOf(look.isle!, cropOf(1))
    gl.disable(gl.DEPTH_TEST)
    backdrop.use()
    backdrop.grid('view', view)
    backdrop.grid('land', isleView)
    bind(0, shelf.isleDrop)
    draw(isleForms.drop)
    gl.enable(gl.DEPTH_TEST)
    island.use()
    island.grid('view', view)
    island.grid('land', isleView)
    bind(0, shelf.isle)
    bind(2, shelf.goods)
    bind(3, shelf.isleUnder)
    bind(4, shelf.isleMask)
    island.num('truck', 0)
    draw(isleForms.land)
    island.num('truck', 1)
    draw(isleForms.truck)
  }

  const ready = (async () => {
    const [pieces, drop, earArt, isleDrop, isleUnder, isleMask] = await Promise.all(['pieces', 'drop', 'ear', 'isle-drop', 'isle-under', 'isle-mask'].map((name) => fetchArt(`${BASE}${name}.webp`)))
    shelf.pieces = texture(pieces)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, 2)
    shelf.drop = texture(drop, { mirror: true })
    shelf.ear = texture(earArt)
    shelf.isleDrop = texture(isleDrop, { mirror: true })
    shelf.isleUnder = texture(isleUnder)
    shelf.isleMask = texture(isleMask, { smooth: false })
    shelf.grain = kit.bristles()
    lane.dress(shelf.pieces, shelf.grain)
    await Promise.all((Object.keys(STATIONS) as Station[]).map(async (name) => {
      const art = await fetchArt(`${BASE}at-${name}.webp`).catch(() => undefined)
      if (art) lane.stop(name, art)
    }))
  })()

  return {
    ready,
    size: kit.size,
    dress: (isle: TexImageSource, goods: TexImageSource) => {
      if (shelf.isle) { gl.deleteTexture(shelf.isle); gl.deleteTexture(shelf.goods) }
      shelf.isle = texture(isle)
      shelf.goods = texture(goods, { solid: true })
    },
    show: (look: Glimpse) => {
      const both = Boolean(look.isle && look.lane)
      first.open()
      if (look.isle) paintIsle(look)
      else paintLane(look)
      first.close()
      if (both) { second.open(); paintLane(look); second.close() }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, kit.wide, kit.high)
      gl.disable(gl.DEPTH_TEST)
      finish.use()
      bind(0, first.page)
      bind(1, shelf.grain)
      bind(2, both ? second.page : first.page)
      finish.num('tear', both ? look.tear ?? 0 : 0)
      finish.num('rush', look.rush ?? 0)
      finish.num('heart', ...(look.heart ?? [0.5, 0.5]))
      finish.num('ratio', kit.wide / kit.high)
      draw(cover)
    },
    finish: () => gl.finish(),
    dispose: kit.dispose,
  }
}
export type Dive = NonNullable<ReturnType<typeof createDive>>
export { landAt }
