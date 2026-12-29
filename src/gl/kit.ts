import type { Mesh } from './shapes'

export const strokes = () => {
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

export const fetchArt = async (path: string, solid = false) => {
  const answer = await fetch(path)
  if (!answer.ok) throw new Error(path)
  return createImageBitmap(await answer.blob(), { premultiplyAlpha: solid ? 'premultiply' : 'none', colorSpaceConversion: 'none' })
}

export const createKit = (canvas: HTMLCanvasElement, alpha = false) => {
  const gl = canvas.getContext('webgl2', { alpha, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false })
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
  const upload = (mesh: Mesh) => {
    const hold = gl.createVertexArray()
    const buffers = [gl.createBuffer(), gl.createBuffer(), gl.createBuffer()]
    gl.bindVertexArray(hold)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0])
    gl.bufferData(gl.ARRAY_BUFFER, mesh.points, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0)
    if (mesh.source) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers[1])
      gl.bufferData(gl.ARRAY_BUFFER, mesh.source, gl.STATIC_DRAW)
      gl.enableVertexAttribArray(1)
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0)
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[2])
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.order, gl.STATIC_DRAW)
    return { hold, buffers, count: mesh.order.length }
  }
  const draw = ({ hold, count }: { hold: WebGLVertexArrayObject; count: number }) => { gl.bindVertexArray(hold); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0) }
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
  const bristles = () => {
    const held = texture(strokes(), { smooth: false })
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT)
    return held
  }
  const blank = texture(undefined)
  const bind = (unit: number, held: WebGLTexture | undefined | null) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, held ?? blank) }

  let [wide, high] = [0, 0]
  const stages: { size: () => void }[] = []
  const still = () => { for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value) }
  const makeStage = (deepened = false) => {
    const page = texture(undefined, { smooth: false })
    const far = gl.createTexture()
    const frame = gl.createFramebuffer()
    const rough = gl.createFramebuffer()
    const [tone, deep] = [gl.createRenderbuffer(), gl.createRenderbuffer()]
    const size = () => {
      gl.bindTexture(gl.TEXTURE_2D, page)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, wide, high, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, page, 0)
      if (deepened) {
        gl.bindTexture(gl.TEXTURE_2D, far)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, wide, high, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null)
        still()
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, far, 0)
      }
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
      gl.blitFramebuffer(0, 0, wide, high, 0, 0, wide, high, deepened ? gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT : gl.COLOR_BUFFER_BIT, gl.NEAREST)
    }
    const stage = { page, far, size, open, close }
    stages.push(stage)
    return stage
  }
  const depthOf = (paint: () => void, w: number, h: number) => {
    const deep = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, deep)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, w, h)
    still()
    const frame = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, deep, 0)
    gl.drawBuffers([gl.NONE])
    gl.viewport(0, 0, w, h)
    gl.enable(gl.DEPTH_TEST)
    gl.depthMask(true)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    paint()
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.deleteFramebuffer(frame)
    return deep
  }
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  gl.depthFunc(gl.LEQUAL)

  return {
    gl, built, upload, draw, texture, bristles, bind, makeStage, depthOf,
    get wide() { return wide },
    get high() { return high },
    size: (w: number, h: number) => {
      if (w === wide && h === high) return
      ;[wide, high] = [w, h]
      canvas.width = w
      canvas.height = h
      stages.forEach((stage) => stage.size())
    },
    dispose: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  }
}
export type Kit = NonNullable<ReturnType<typeof createKit>>
export type Program = ReturnType<Kit['built']>
