import { createKit, fetchArt, strokes } from '../gl/kit'
import { CROOK, CROOK_AT, LAND, LAND_AT, LEAF, LEAF_AT, MEADOW_AT, SEA, SEA_AT, PRINT, SKY, SKY_AT, SOLID, SOLID_AT } from './brush'
import { STROKE, type Foliage } from './foliage'
import { mixPaints, PAINT_NAMES, TUBES } from './paints'
import { SOLID_STRIDE } from './solid'
import type { Crook } from './stir'
import { buildCast, type PartName, type Pose } from './cast'
import { fetchFigure } from './figure'
import { CELLS, FIELDS, readHeight, STEP, type Country } from './survey'
import { seen } from '../painted/frame'
import type { Root } from '../village/plots'
import { KNOTS } from './chart'
import { BOARD, DISC, frameOf, NEAR, SUN, sunFrame, type View } from './view'

const NEAR_REACH = 52
const LAWN = { side: 250, gap: 0.24 }
const BLADE = new Float32Array([-1, -0.55, -0.35, -1, 0.55, -1, 1, -0.3, 0.8, 0.7, 0.05, 1, -0.85, 0.65])

type Lens = ReturnType<typeof sunFrame>

export const createPainter = (canvas: HTMLCanvasElement) => {
  const kit = createKit(canvas)
  if (!kit) return undefined
  const { gl, built, upload, draw, bind, makeStage } = kit
  const units = { paints: 0, grain: 1, near: 2, wide: 3, fields: 4, map: 5, sky: 6, heights: 7, shift: 9 }
  const land = built(LAND_AT, LAND, units)
  const solid = built(SOLID_AT, SOLID, units)
  const leaf = built(LEAF_AT, LEAF, units)
  const meadow = built(MEADOW_AT, LEAF, units)
  const sky = built(SKY_AT, SKY, units)
  const sea = built(SEA_AT, SEA, units)
  const crooked = built(CROOK_AT, CROOK, { ...units, figure: 8 })
  const finish = built(SKY_AT, PRINT, { page: 0, grain: 1, isle: 2, goods: 3, bare: 4, deep: 5, first: 6, shift: 7 })
  const stage = makeStage(true)

  const set = (key: number, value: number) => gl.texParameteri(gl.TEXTURE_2D, key, value)
  const shelf: Record<string, WebGLTexture> = {}
  shelf.paints = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, shelf.paints)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, TUBES, PAINT_NAMES.length * 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, mixPaints())
  for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) set(key, value)
  shelf.grain = kit.texture(strokes())
  set(gl.TEXTURE_WRAP_S, gl.REPEAT)
  set(gl.TEXTURE_WRAP_T, gl.REPEAT)
  const sharp = gl.getExtension('EXT_texture_filter_anisotropic')
  if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8)

  const shade = (wide: number, high: number) => {
    const deep = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, deep)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, wide, high)
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) set(key, value)
    const frame = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, deep, 0)
    gl.drawBuffers([gl.NONE])
    return { deep, frame, wide, high, lens: sunFrame(0, 0, 0, 1, 1, 1) }
  }
  const nearShade = shade(2048, 2048)
  const wideShade = shade(4096, 2048)

  const cover = upload({ points: new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), order: new Uint32Array([0, 1, 2]) })
  const ocean = upload((() => {
    const [points, order]: [number[], number[]] = [[0, 0, 0], []]
    const rings = [30, 120, 480, 1600, 5000]
    rings.forEach((r, k) => { for (let i = 0; i < 32; i += 1) { const a = (i / 32) * Math.PI * 2; points.push(Math.cos(a) * r, 0, Math.sin(a) * r); const [p, q] = [1 + k * 32 + i, 1 + k * 32 + ((i + 1) % 32)]; if (k) order.push(p - 32, q, p, p - 32, q - 32, q); else order.push(0, q, p) } })
    return { points: new Float32Array(points), order: new Uint32Array(order) }
  })())
  const card = upload({ points: new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), order: new Uint32Array([0, 1, 2, 0, 2, 3]) })
  const blade = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, blade)
  gl.bufferData(gl.ARRAY_BUFFER, BLADE, gl.STATIC_DRAW)

  const lawn = gl.createVertexArray()
  gl.bindVertexArray(lawn)
  gl.bindBuffer(gl.ARRAY_BUFFER, blade)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

  const still = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
  const troupe = {} as Record<PartName, { solids: [WebGLVertexArrayObject, number]; strokes: [WebGLVertexArrayObject, number] }>
  const enlist = (cast: ReturnType<typeof buildCast>) => {
    for (const [name, { solids, strokes: dabs }] of Object.entries(cast)) {
      const body = gl.createVertexArray()
      gl.bindVertexArray(body)
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
      gl.bufferData(gl.ARRAY_BUFFER, solids, gl.STATIC_DRAW)
      for (const slot of [0, 1, 2]) { gl.enableVertexAttribArray(slot); gl.vertexAttribPointer(slot, 3, gl.FLOAT, false, SOLID_STRIDE * 4, slot * 12) }
      const wool = gl.createVertexArray()
      gl.bindVertexArray(wool)
      gl.bindBuffer(gl.ARRAY_BUFFER, blade)
      gl.enableVertexAttribArray(0)
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
      gl.bufferData(gl.ARRAY_BUFFER, dabs, gl.STATIC_DRAW)
      for (const slot of [1, 2, 3]) { gl.enableVertexAttribArray(slot); gl.vertexAttribPointer(slot, 4, gl.FLOAT, false, STROKE * 4, (slot - 1) * 16); gl.vertexAttribDivisor(slot, 1) }
      troupe[name as PartName] = { solids: [body, solids.length / SOLID_STRIDE], strokes: [wool, dabs.length / STROKE] }
    }
    gl.bindVertexArray(null)
  }
  enlist(buildCast())

  type Held = { hold: WebGLVertexArrayObject; buffers: WebGLBuffer[] }
  type Dressed = { ground: ReturnType<typeof upload>; solids: Held & { count: number; plain: number }; leaves: Held & { chunks: Foliage['chunks'] } }
  let dressed: Dressed | undefined
  let shaded = [1e9, 1e9]

  let country: { under: (x: number, z: number) => number } | undefined
  const dress = (next: Country) => {
    const { heights } = next
    country = { under: (x, z) => readHeight(heights, x, z) }
    const points = new Float32Array(CELLS * CELLS * 3)
    const source = new Float32Array(CELLS * CELLS * 3)
    const order: number[] = []
    const h = (i: number, j: number) => heights[Math.min(CELLS - 1, Math.max(0, j)) * CELLS + Math.min(CELLS - 1, Math.max(0, i))]
    for (let j = 0; j < CELLS; j += 1) for (let i = 0; i < CELLS; i += 1) {
      const at = (j * CELLS + i) * 3
      points.set([(i - (CELLS - 1) / 2) * STEP, h(i, j), (j - (CELLS - 1) / 2) * STEP], at)
      const [dx, dz] = [h(i - 1, j) - h(i + 1, j), h(i, j - 1) - h(i, j + 1)]
      const long = Math.hypot(dx, STEP * 2, dz)
      source.set([dx / long, (STEP * 2) / long, dz / long], at)
      if (i + 1 < CELLS && j + 1 < CELLS && Math.max(h(i, j), h(i + 1, j), h(i, j + 1), h(i + 1, j + 1)) > -2) {
        const a = j * CELLS + i
        order.push(a, a + CELLS, a + 1, a + 1, a + CELLS, a + CELLS + 1)
      }
    }
    const buffer = (data: Float32Array) => { const held = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, held); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return held }
    const ground = upload({ points, source, order: new Uint32Array(order) })
    const walls = gl.createVertexArray()
    gl.bindVertexArray(walls)
    const wallData = buffer(next.solids)
    for (const slot of [0, 1, 2]) { gl.enableVertexAttribArray(slot); gl.vertexAttribPointer(slot, 3, gl.FLOAT, false, SOLID_STRIDE * 4, slot * 12) }
    gl.enableVertexAttribArray(3)
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, SOLID_STRIDE * 4, 36)
    const hold = gl.createVertexArray()
    gl.bindVertexArray(hold)
    gl.bindBuffer(gl.ARRAY_BUFFER, blade)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    const data = buffer(next.foliage.strokes)
    for (const slot of [1, 2, 3, 4]) { gl.enableVertexAttribArray(slot); gl.vertexAttribDivisor(slot, 1) }
    gl.bindVertexArray(null)
    shelf.map = kit.texture(next.map)
    if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8)
    shelf.fields = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, shelf.fields)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, FIELDS, FIELDS, 0, gl.RED, gl.UNSIGNED_BYTE, next.fields)
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) set(key, value)
    shelf.heights = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, shelf.heights)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, CELLS, CELLS, 0, gl.RED, gl.FLOAT, heights)
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) set(key, value)
    shelf.shift = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, shelf.shift)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, KNOTS, KNOTS, 0, gl.RG, gl.FLOAT, next.shift)
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) set(key, value)
    dressed = { ground, solids: { hold: walls, buffers: [wallData], count: next.solids.length / SOLID_STRIDE, plain: next.plain }, leaves: { hold, buffers: [data], chunks: next.foliage.chunks } }
    shaded = [1e9, 1e9]
    cast(wideShade, sunFrame(0, 40, 0, 390, 175, 460), () => 0.5)
  }

  const paintLeaves = (lens: Lens, share: (chunk: Foliage['chunks'][number]) => number, gust: number) => {
    const { hold, buffers: [buffer], chunks } = dressed!.leaves
    leaf.use()
    leaf.grid('view', lens.matrix)
    leaf.num('right', ...lens.right)
    leaf.num('up', ...lens.up)
    leaf.num('gust', gust)
    leaf.grid('move', still)
    leaf.num('drop', 0)
    gl.bindVertexArray(hold)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    for (const chunk of chunks) {
      const part = share(chunk)
      if (part <= 0) continue
      leaf.num('share', part)
      leaf.num('total', chunk.count)
      for (const slot of [1, 2, 3, 4]) gl.vertexAttribPointer(slot, 4, gl.FLOAT, false, STROKE * 4, chunk.from * STROKE * 4 + (slot - 1) * 16)
      gl.drawArraysInstanced(gl.TRIANGLE_FAN, 0, BLADE.length / 2, Math.min(chunk.count, Math.ceil(chunk.count * part)))
    }
  }
  let crook: Crook | undefined
  const paintCrook = (lens: Lens) => {
    if (!crook || !shelf.figure) return
    crooked.use()
    crooked.grid('view', lens.matrix)
    crooked.num('right', ...lens.right)
    crooked.num('stand', crook.x, crook.y, crook.z, crook.tall)
    crooked.num('pose', crook.pose)
    bind(8, shelf.figure)
    draw(card)
  }
  const paintSolids = (from = 0, to = dressed!.solids.count) => { gl.bindVertexArray(dressed!.solids.hold); gl.drawArrays(gl.TRIANGLES, from, to - from) }

  const pinned = (at: Float32Array, root?: Root): Root => root ?? [at[12], at[13], at[14], 1e-6]

  const cast = (into: ReturnType<typeof shade>, lens: Lens, share: (chunk: Foliage['chunks'][number]) => number) => {
    into.lens = lens
    ;[2, 3].forEach((unit) => bind(unit, undefined))
    gl.bindFramebuffer(gl.FRAMEBUFFER, into.frame)
    gl.viewport(0, 0, into.wide, into.high)
    gl.enable(gl.DEPTH_TEST)
    gl.depthMask(true)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.enable(gl.POLYGON_OFFSET_FILL)
    gl.polygonOffset(1.5, 3)
    for (const [program, paint] of [[land, () => draw(dressed!.ground)], [solid, paintSolids]] as const) { program.use(); program.grid('view', lens.matrix); if (program === solid) { program.grid('move', still); program.num('drop', 0); program.num('lean', 0, 0, 0, 0) } paint() }
    paintLeaves(lens, share, 0)
    if (into === nearShade) paintCrook(lens)
    gl.disable(gl.POLYGON_OFFSET_FILL)
  }

  const grow = (swell: number) => { for (const program of [land, solid, leaf]) { program.use(); program.num('swell', swell) } }
  const first = () => {
    const lens = frameOf({ ...BOARD, near: 20 }, 2)
    grow(1)
    bind(units.shift, shelf.shift)
    bind(units.heights, shelf.heights)
    leaf.use()
    leaf.num('eye', BOARD.x, BOARD.y, BOARD.z)
    if (shelf.first) gl.deleteTexture(shelf.first)
    shelf.first = kit.depthOf(() => {
      land.use()
      land.grid('view', lens.matrix)
      draw(dressed!.ground)
      solid.use()
      solid.grid('view', lens.matrix)
      solid.grid('move', still)
      solid.num('drop', 0)
      solid.num('lean', 0, 0, 0, 0)
      paintSolids(0, dressed!.solids.plain)
      paintLeaves(lens as unknown as Lens, (chunk) => chunk.own ? 0 : 0.4, 0)
    }, 2048, 1024)
    grow(0)
  }

  const perform = (lens: Lens, poses: Pose[]) => {
    for (const drop of [1, 0]) {
      solid.use()
      solid.num('drop', drop)
      for (const { part, at, shade: falls, lean, rise = 0.42, root } of poses) {
        const [hold, count] = troupe[part]?.solids ?? []
        if (!hold || !count || (drop && !falls)) continue
        solid.num('lean', ...lean ?? [0, 0, 0, 0])
        solid.num('rise', rise)
        solid.num('figure', lean ? 1 : 0)
        solid.grid('move', at)
        gl.bindVertexArray(hold)
        gl.vertexAttrib4f(3, ...pinned(at, root))
        gl.drawArrays(gl.TRIANGLES, 0, count)
      }
    }
    leaf.use()
    leaf.grid('view', lens.matrix)
    leaf.num('right', ...lens.right)
    leaf.num('up', ...lens.up)
    leaf.num('share', 1)
    leaf.num('gust', 0)
    for (const { part, at, root } of poses) {
      const [hold, count] = troupe[part]?.strokes ?? []
      if (!hold || !count) continue
      leaf.num('total', count)
      leaf.grid('move', at)
      gl.bindVertexArray(hold)
      gl.vertexAttrib4f(4, ...pinned(at, root))
      gl.drawArraysInstanced(gl.TRIANGLE_FAN, 0, BLADE.length / 2, count)
    }
  }

  const show = (view: View, beat: number, gust = 1, poses: Pose[] = [], thief?: Crook, swell = 0) => {
    if (!dressed) return
    if (!swell && (thief?.x !== crook?.x || thief?.z !== crook?.z)) shaded = [1e9, 1e9]
    crook = thief
    const ratio = kit.wide / kit.high
    const lens = frameOf(view, ratio)
    const [cx, cz] = [view.x + lens.ahead[0] * NEAR_REACH * 0.7, view.z + lens.ahead[2] * NEAR_REACH * 0.7]
    if (swell < 0.3 && Math.hypot(cx - shaded[0], cz - shaded[1]) > 9 + swell * 90) {
      shaded = [cx, cz]
      const grain = (NEAR_REACH * 2) / 2048
      cast(nearShade, sunFrame(Math.round(cx / grain) * grain, view.y, Math.round(cz / grain) * grain, NEAR_REACH, NEAR_REACH, 260), (chunk) => Math.hypot(chunk.x - cx, chunk.z - cz) < 190 ? 1 : 0)
    }
    grow(swell)
    stage.open()
    gl.disable(gl.BLEND)
    for (const [name, unit] of Object.entries(units)) bind(unit, name === 'near' ? nearShade.deep : name === 'wide' ? wideShade.deep : shelf[name])
    for (const program of [land, solid, leaf, meadow, sea, sky, crooked]) {
      program.use()
      program.num('sun', ...SUN)
      program.num('disc', ...DISC)
      program.num('eye', view.x, view.y, view.z)
      program.num('beat', beat)
      program.grid('nearSun', nearShade.lens.matrix)
      program.grid('wideSun', wideShade.lens.matrix)
    }
    gl.enable(gl.DEPTH_TEST)
    land.use()
    land.grid('view', lens.matrix)
    draw(dressed.ground)
    solid.use()
    solid.grid('view', lens.matrix)
    solid.grid('move', still)
    solid.num('drop', 0)
    solid.num('lean', 0, 0, 0, 0)
    solid.num('figure', 0)
    if (swell > 0.02) { solid.num('drop', 1); paintSolids(dressed.solids.plain); solid.num('drop', 0) }
    gl.enable(gl.CULL_FACE)
    paintSolids()
    gl.disable(gl.CULL_FACE)
    perform(lens, poses)
    paintCrook(lens)
    const wideAngle = Math.hypot(lens.tan * ratio, lens.tan)
    paintLeaves(lens, (chunk) => {
      const [dx, dy, dz] = [chunk.x - view.x, chunk.y - view.y, chunk.z - view.z]
      const ahead = dx * lens.ahead[0] + dy * lens.ahead[1] + dz * lens.ahead[2]
      const far = Math.hypot(dx, dy, dz)
      const off = Math.sqrt(Math.max(0, far * far - ahead * ahead))
      if (off > Math.max(0, ahead) * wideAngle + 46 + swell * 60) return 0
      if (chunk.own && swell > 0) return Math.min(1, Math.max(0.2, 160 / Math.max(1, far - 30)))
      return Math.min(1, Math.max(0.16, 75 / Math.max(1, far - 30)))
    }, gust)
    if (view.y - country!.under(view.x, view.z) < 26) {
      meadow.use()
      meadow.grid('view', lens.matrix)
      meadow.num('right', ...lens.right)
      meadow.num('side', LAWN.side)
      meadow.num('gap', LAWN.gap)
      gl.bindVertexArray(lawn)
      gl.drawArraysInstanced(gl.TRIANGLE_FAN, 0, BLADE.length / 2, LAWN.side ** 2)
    }
    sea.use()
    sea.grid('view', lens.matrix)
    draw(ocean)
    gl.depthMask(false)
    sky.use()
    sky.num('right', ...lens.right)
    sky.num('up', ...lens.up)
    sky.num('ahead', ...lens.ahead)
    sky.num('lens', lens.tan * ratio, lens.tan, lens.shift)
    draw(cover)
    gl.depthMask(true)
    gl.enable(gl.BLEND)
    stage.close()
    grow(0)
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
  }

  const release = () => {
    if (!dressed) return
    const { ground, solids, leaves } = dressed
    for (const { hold, buffers } of [ground, solids, leaves]) { gl.deleteVertexArray(hold); buffers.forEach((held) => gl.deleteBuffer(held)) }
    ;['map', 'fields', 'heights', 'shift'].forEach((name) => gl.deleteTexture(shelf[name]))
    dressed = undefined
  }

  const print = (view: View, { hold = 0, whole = 0, drop = 1, swell = 0 } = {}) => {
    const ratio = kit.wide / kit.high
    const lens = frameOf(view, ratio)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, kit.wide, kit.high)
    gl.disable(gl.DEPTH_TEST)
    finish.use()
    bind(0, stage.page)
    bind(1, shelf.grain)
    bind(2, shelf.isle)
    bind(3, shelf.goods)
    bind(4, shelf.bare)
    bind(5, stage.far)
    bind(6, shelf.first)
    bind(7, shelf.shift)
    finish.num('right', ...lens.right)
    finish.num('up', ...lens.up)
    finish.num('ahead', ...lens.ahead)
    finish.num('lens', lens.tan * ratio, lens.tan, lens.shift)
    finish.num('eye', view.x, view.y, view.z)
    finish.num('size', kit.wide, kit.high)
    finish.num('hold', hold)
    finish.num('whole', whole)
    finish.num('swell', swell)
    finish.num('close', view.near ?? NEAR)
    finish.num('drop', drop)
    finish.num('sun', ...DISC)
    finish.num('grade', (1 - hold) * (1 - Math.min(1, Math.max(0, (view.y - country!.under(view.x, view.z) - 30) / 120))))
    const { across, down } = seen(ratio)
    finish.num('crop', across, down, 0)
    finish.grid('home', frameOf({ ...BOARD, near: 20 }, 2).matrix)
    draw(cover)
  }

  return {
    kit, stage, show, print,
    dress: (next: Country) => { const old = dressed; if (old) release(); dress(next) },
    plate: (isle: TexImageSource, bare: TexImageSource, goods: TexImageSource) => {
      for (const name of ['isle', 'bare', 'goods']) if (shelf[name]) gl.deleteTexture(shelf[name])
      shelf.bare = kit.texture(bare)
      first()
      shelf.isle = kit.texture(isle)
      shelf.goods = kit.texture(goods, { solid: true })
    },
    ready: Promise.all([fetchArt('/paint/walk/sky.webp').then((art) => { shelf.sky = kit.texture(art) }), fetchArt('/paint/walk/robber.webp', true).then((art) => { shelf.figure = kit.texture(art) }), ...['boy', 'dog', 'rider', 'bike', 'wheel', 'crank', 'pedal', 'gardener'].map((name) => fetchFigure(`/paint/walk/${name}.bin`, name).then(enlist))]),
    size: kit.size,
    dispose: kit.dispose,
  }
}
