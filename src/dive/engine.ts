import plan from './lane.json'
import swell from './swell.json'
import { BACKDROP, COVER, EAR, EAR_PLACE, FINISH, ISLAND, LAY, PLACE, SHADOW, SMOKE } from './paint'
import { landAt, laneShapes, LANDING, sheet, FIELD, FIELD_EDGE, type LaneName, type Mesh } from './shapes'
import { FRAME, ISLE, LANE, matrixOf, unproject, type Eye, type Vec } from './space'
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

type Piece = { name: LaneName; crop?: string; trust?: boolean; beyond?: boolean; base: Vec; lead?: number }
const PIECES: Piece[] = [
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
]
const FOLK: LaneName[] = ['van', 'gardener', 'shade', 'boy', 'dog', 'woman']
const CHIMNEYS: [LaneName, number, number, number, number][] = [['smokeRow', -5.02, 6.35, 2.6, 3.1], ['smokeFar', 8.65, 7.4, 3, 4.6]]
const BASE = '/paint/lane/'
const fetchArt = async (name: string) => createImageBitmap(await (await fetch(`${BASE}${name}.webp`)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })

const strokes = () => {
  const size = 1024
  const page = new OffscreenCanvas(size, size)
  const pen = page.getContext('2d', { willReadFrequently: true })!
  let state = 7
  const roll = () => { state = (state * 16807) % 2147483647; return state / 2147483647 }
  pen.fillStyle = 'rgb(128 128 0)'
  pen.fillRect(0, 0, size, size)
  const count = 900
  const order = Array.from({ length: count }, (_, i) => i / count).map((value) => ({ value, key: roll() })).sort((a, b) => a.key - b.key)
  order.forEach(({ value }) => {
    const [x, y, long, thick] = [roll() * size, roll() * size, 170 + roll() * 300, 22 + roll() * 48]
    const tilt = -0.24 + (roll() - 0.5) * 0.3
    const hairs = Math.round(thick / 2.2)
    const threads = Array.from({ length: hairs }, () => ({ off: (roll() - 0.5) * thick, from: roll() * 40, to: roll() * 70, tone: Math.max(0, Math.min(255, value * 255 + (roll() - 0.5) * 26)), sheen: roll() * 255 }))
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      if (x + dx < -420 || x + dx > size + 420 || y + dy < -160 || y + dy > size + 160) continue
      pen.setTransform(Math.cos(tilt), Math.sin(tilt), -Math.sin(tilt), Math.cos(tilt), x + dx, y + dy)
      for (const { off, from, to, tone, sheen } of threads) {
        pen.fillStyle = `rgb(${tone | 0} ${sheen | 0} 0)`
        pen.fillRect(-long / 2 + from, off, long - from - to, 2.6)
      }
    }
  })
  return page
}

export const createDive = (canvas: HTMLCanvasElement) => {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false })
  if (!gl) return undefined
  const built = (vertex: string, fragment: string, slots: Record<string, number>) => {
    const program = gl.createProgram()
    for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(kind)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'shader')
      gl.attachShader(program, shader)
    }
    gl.bindAttribLocation(program, 0, 'point')
    gl.bindAttribLocation(program, 1, 'seed')
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'link')
    gl.useProgram(program)
    Object.entries(slots).forEach(([name, unit]) => gl.uniform1i(gl.getUniformLocation(program, name), unit))
    const places = new Map<string, WebGLUniformLocation | null>()
    const at = (name: string) => { if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name)); return places.get(name)! }
    return {
      use: () => gl.useProgram(program),
      num: (name: string, ...v: number[]) => v.length === 1 ? gl.uniform1f(at(name), v[0]) : v.length === 2 ? gl.uniform2f(at(name), v[0], v[1]) : v.length === 3 ? gl.uniform3f(at(name), v[0], v[1], v[2]) : gl.uniform4f(at(name), v[0], v[1], v[2], v[3]),
      grid: (name: string, m: Float32Array) => gl.uniformMatrix4fv(at(name), false, m),
    }
  }
  const lay = built(PLACE, LAY, { atlas: 0, grain: 1, tintA: 2, tintB: 3, deepA: 4, deepB: 5, deepL: 6, tintC: 7, deepC: 8 })
  const shadow = built(PLACE, SHADOW, { atlas: 0 })
  const smoke = built(PLACE, SMOKE, { grain: 1 })
  const backdrop = built(PLACE, BACKDROP, { atlas: 0 })
  const island = built(PLACE, ISLAND, { isle: 0, goods: 2, under: 3, mask: 4 })
  const ear = built(EAR_PLACE, EAR, { atlas: 0 })
  const finish = built(COVER, FINISH, { now: 0, next: 2, grain: 1 })

  const upload = (mesh: Mesh) => {
    const hold = gl.createVertexArray()
    gl.bindVertexArray(hold)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, mesh.points, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.order, gl.STATIC_DRAW)
    return { hold, count: mesh.order.length }
  }
  const draw = ({ hold, count }: { hold: WebGLVertexArrayObject; count: number }) => { gl.bindVertexArray(hold); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0) }
  const forms = Object.fromEntries(Object.entries(laneShapes).map(([name, mesh]) => [name, upload(mesh)])) as Record<LaneName, ReturnType<typeof upload>>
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

  const texture = (source: TexImageSource | undefined, { smooth = true, mirror = false, solid = false }: { smooth?: boolean; mirror?: boolean; solid?: boolean } = {}) => {
    const held = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, held)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, solid)
    if (source) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source)
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
    const wrap = mirror ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, smooth && source ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
    if (smooth && source) gl.generateMipmap(gl.TEXTURE_2D)
    return held
  }
  const blank = texture(undefined)
  const shelf: Record<string, WebGLTexture> = {}
  const tints: Partial<Record<Station, WebGLTexture>> = {}
  const deeps: Partial<Record<Station | 'land', WebGLTexture>> = {}
  const sights = Object.fromEntries(Object.entries(STATIONS).map(([name, eye]) => [name, matrixOf(eye)])) as Record<Station, Float32Array>
  const landing = matrixOf({ at: LANDING, yaw: 0, pitch: 0, roll: 0, lens: LANE })
  const isleView = matrixOf({ at: [0, 0, 0], yaw: 0, pitch: 0, roll: 0, lens: ISLE })
  const bind = (unit: number, held: WebGLTexture | undefined | null) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, held ?? blank) }

  let [wide, high] = [0, 0]
  const makeStage = () => {
    const page = texture(undefined, { smooth: false })
    const frame = gl.createFramebuffer()
    const rough = gl.createFramebuffer()
    const [tone, deep] = [gl.createRenderbuffer(), gl.createRenderbuffer()]
    const size = () => {
      gl.bindTexture(gl.TEXTURE_2D, page)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, wide, high, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, page, 0)
      gl.bindFramebuffer(gl.FRAMEBUFFER, rough)
      gl.bindRenderbuffer(gl.RENDERBUFFER, tone)
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, gl.RGBA8, wide, high)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, tone)
      gl.bindRenderbuffer(gl.RENDERBUFFER, deep)
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, gl.DEPTH_COMPONENT24, wide, high)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, deep)
    }
    const open = () => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, rough)
      gl.viewport(0, 0, wide, high)
      gl.depthMask(true)
      gl.clearColor(0.95, 0.42, 0.36, 1)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    }
    const close = () => {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, rough)
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, frame)
      gl.blitFramebuffer(0, 0, wide, high, 0, 0, wide, high, gl.COLOR_BUFFER_BIT, gl.NEAREST)
    }
    return { page, size, open, close }
  }
  const [first, second] = [makeStage(), makeStage()]
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  gl.depthFunc(gl.LEQUAL)

  const cropOf = (anchor: number) => {
    const ratio = wide / high / (FRAME.wide / FRAME.high)
    return { x: Math.max(1, 1 / ratio), y: Math.max(1, ratio), anchor }
  }
  const plates = plan.pieces as unknown as Record<string, number[]>
  const outfit = (program: typeof lay, crop?: string) => {
    const box = crop ? plates[crop] : undefined
    program.num('plated', box ? 1 : 0)
    if (!box) return
    program.num('crop', box[0], box[1], box[4], box[5])
    program.num('tile', box[2], box[3])
  }

  const measure = (view: Float32Array) => {
    const deep = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, deep)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, FRAME.wide, FRAME.high)
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value)
    const frame = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, deep, 0)
    gl.drawBuffers([gl.NONE])
    gl.viewport(0, 0, FRAME.wide, FRAME.high)
    gl.enable(gl.DEPTH_TEST)
    gl.depthMask(true)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    shadow.use()
    shadow.grid('view', view)
    shadow.grid('land', landing)
    shadow.num('size', plan.size[0], plan.size[1])
    bind(0, shelf.pieces)
    for (const piece of PIECES) { outfit(shadow, piece.crop); shadow.num('beyond', piece.beyond ? 1 : 0); shadow.num('trust', piece.trust ? 1 : 0); shadow.num('lead', piece.lead ?? 0); draw(forms[piece.name]) }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.deleteFramebuffer(frame)
    return deep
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
    lay.use()
    lay.grid('view', view)
    lay.grid('land', landing)
    lay.num('size', plan.size[0], plan.size[1])
    bind(0, shelf.pieces)
    bind(1, shelf.grain)
    const [from, to] = [look.from ?? 'land', look.to ?? 'land']
    const usable = (name: Station | 'land') => name !== 'land' && Boolean(tints[name]) && !look.bare
    lay.num('role', usable(from) ? 1 : 0, usable(to) ? 1 : 0)
    lay.num('turn', look.turn ?? 0)
    const afar = (name: Station | 'land') => { const home = name === 'land' ? LANDING : STATIONS[name].at; return Math.min(1, Math.hypot(...home.map((v, i) => v - look.lane!.at[i])) / 1.2) }
    lay.num('afar', afar(from), afar(to))
    if (usable(from)) lay.grid('viewA', sights[from as Station])
    if (usable(to)) lay.grid('viewB', sights[to as Station])
    bind(2, usable(from) ? tints[from as Station] : undefined)
    bind(3, usable(to) ? tints[to as Station] : undefined)
    bind(4, usable(from) ? deeps[from] : deeps.land)
    bind(5, usable(to) ? deeps[to] : deeps.land)
    bind(6, deeps.land)
    const spare = look.spare && usable(look.spare) ? look.spare : undefined
    lay.num('extra', spare ? 1 : 0)
    if (spare) lay.grid('viewC', sights[spare])
    bind(7, spare ? tints[spare] : undefined)
    bind(8, spare ? deeps[spare] : deeps.land)
    lay.num('loose', 0)
    for (const piece of PIECES) {
      outfit(lay, piece.crop)
      lay.num('beyond', piece.beyond ? 1 : 0)
      lay.num('trust', piece.trust ? 1 : 0)
      lay.num('base', ...piece.base)
      lay.num('lead', piece.lead ?? 0)
      draw(forms[piece.name])
    }
    if (look.people !== false) {
      lay.num('loose', 1)
      lay.num('lead', 0.12)
      lay.num('beyond', 0)
      const beat = Math.floor((look.beat ?? 0) * 12)
      const alive = look.alive ?? 0
      for (const name of FOLK) { outfit(lay, name); draw(forms[name]) }
      if (alive > 0.01) {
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
    const [pieces, drop, earArt, isleDrop, isleUnder, isleMask] = await Promise.all(['pieces', 'drop', 'ear', 'isle-drop', 'isle-under', 'isle-mask'].map(fetchArt))
    shelf.pieces = texture(pieces)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, 2)
    shelf.drop = texture(drop, { mirror: true })
    shelf.ear = texture(earArt)
    shelf.isleDrop = texture(isleDrop, { mirror: true })
    shelf.isleUnder = texture(isleUnder)
    shelf.isleMask = texture(isleMask, { smooth: false })
    shelf.grain = texture(strokes(), { smooth: false })
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT)
    deeps.land = measure(landing)
    await Promise.all((Object.keys(STATIONS) as Station[]).map(async (name) => {
      const art = await fetchArt(`at-${name}`).catch(() => undefined)
      if (!art) return
      tints[name] = texture(art)
      deeps[name] = measure(sights[name])
    }))
  })()

  return {
    ready,
    size: (w: number, h: number) => {
      if (w === wide && h === high) return
      ;[wide, high] = [w, h]
      canvas.width = w
      canvas.height = h
      first.size()
      second.size()
    },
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
      gl.viewport(0, 0, wide, high)
      gl.disable(gl.DEPTH_TEST)
      finish.use()
      bind(0, first.page)
      bind(1, shelf.grain)
      bind(2, both ? second.page : first.page)
      finish.num('tear', both ? look.tear ?? 0 : 0)
      finish.num('rush', look.rush ?? 0)
      finish.num('heart', ...(look.heart ?? [0.5, 0.5]))
      finish.num('ratio', wide / high)
      draw(cover)
    },
    finish: () => gl.finish(),
    dispose: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  }
}
export type Dive = NonNullable<ReturnType<typeof createDive>>
export { landAt }
