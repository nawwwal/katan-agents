import { createKit, fetchArt, type Program } from '../dive/kit'
import { COVER } from '../dive/paint'
import { sheet } from '../dive/shapes'
import { matrixOf, type Eye, type Vec } from '../dive/space'
import { through, type Window } from './frame'
import { CLOSE, DISTANCE, MOVE, NEARBY, YONDER } from './paint'
import plan from './road.json'
import { CORNER, REST, roadShapes, SIGN, type RoadName } from './shapes'

export type Board = 'upper' | 'lower'
export type Take = {
  eye: Eye
  window: Window
  zoom: number
  truck: number
  aside: number
  spin: number
  whirl: number
  heave: number
  nod: number
  smear: number
  clock: number
  live: number
  gust: number
  boards: Record<Board, { lift: number; press: number }>
  tear: number
  from: 'clear' | 'scene'
  to: 'clear' | 'scene'
}

const BASE = '/paint/drive/'
const pieces = plan.pieces as Record<string, number[]>
const ORDER: Exclude<RoadName, 'far'>[] = ['road', 'left', 'right', 'post', 'lower', 'upper', 'truck']
export const NAIL: Record<Board, Vec> = { upper: [3.36, 3.9, SIGN], lower: [3.36, 2.72, SIGN] }

export const createDrive = (canvas: HTMLCanvasElement) => {
  const kit = createKit(canvas, true)
  if (!kit) return undefined
  const { gl, built, upload, draw, texture, bind, makeStage } = kit
  const nearby = built(MOVE, NEARBY, { atlas: 0, grain: 1 })
  const distance = built(YONDER, DISTANCE, { far: 0, sea: 1, grain: 2 })
  const close = built(COVER, CLOSE, { now: 0, next: 1, grain: 2 })
  const forms = Object.fromEntries(Object.entries(roadShapes(pieces)).map(([name, mesh]) => [name, upload(mesh)])) as Record<RoadName, ReturnType<typeof upload>>
  const cover = upload(sheet(1, 1, (u, v) => [u * 2 - 1, v * 2 - 1, 0]))
  const land = matrixOf(REST)
  const shelf: { atlas?: WebGLTexture; far?: WebGLTexture; sea?: WebGLTexture; grain?: WebGLTexture } = {}
  const [first, second] = [makeStage(), makeStage()]
  gl.disable(gl.DEPTH_TEST)
  gl.depthMask(false)

  const outfit = (program: Program, name: string) => {
    const box = pieces[name]
    program.num('crop', box[0], box[1], box[4], box[5])
    program.num('tile', box[2], box[3])
  }
  const paint = (take: Take) => {
    distance.use()
    distance.grid('view', through(matrixOf({ ...take.eye, at: REST.at }), take.window))
    distance.grid('land', land)
    distance.num('frame', plan.far[0], plan.far[1], plan.far[2], plan.far[3])
    distance.num('zoom', take.zoom)
    distance.num('clock', take.clock)
    distance.num('live', take.live)
    bind(0, shelf.far)
    bind(1, shelf.sea)
    bind(2, shelf.grain)
    draw(forms.far)
    nearby.use()
    nearby.grid('view', through(matrixOf(take.eye), take.window))
    nearby.grid('land', land)
    nearby.num('size', plan.size[0], plan.size[1])
    nearby.num('clock', take.clock)
    nearby.num('gust', take.gust)
    nearby.num('spin', take.spin)
    nearby.num('whirl', take.whirl)
    bind(0, shelf.atlas)
    bind(1, shelf.grain)
    for (const name of ORDER) {
      const riding = name === 'truck'
      const board = name === 'upper' || name === 'lower' ? take.boards[name] : undefined
      outfit(nearby, name)
      nearby.num('open', name === 'road' ? 1 : 0)
      nearby.num('smear', name === 'road' ? take.smear : name === 'left' || name === 'right' ? take.smear * 0.7 : 0)
      nearby.num('run', ...(name === 'left' ? [0.862, 0.507, 0] : [0, 1, name === 'road' ? 1 : 0]) as Vec)
      nearby.num('bend', name === 'left' ? CORNER : 0)
      nearby.num('sway', name === 'right' ? take.live * 1.6 : name === 'left' ? take.live * 0.7 : 0)
      nearby.num('wheels', name === 'truck' ? 1 : 0)
      nearby.num('glow', board ? board.lift * 0.75 - board.press * 0.5 : 0)
      nearby.num('pivot', ...(board ? NAIL[name as Board] : [0, 0, 0] as Vec))
      nearby.num('swing', board ? board.lift * -0.03 + board.press * 0.012 : 0)
      nearby.num('shift', riding ? take.aside : 0, 0, riding ? take.truck : board ? board.press * 0.12 - board.lift * 0.1 : 0)
      nearby.num('heave', riding ? take.heave : 0)
      nearby.num('nod', riding ? take.nod : 0)
      draw(forms[name])
    }
  }

  const ready = (async () => {
    const [atlas, far, sea] = await Promise.all(['pieces', 'far', 'sea'].map((name) => fetchArt(`${BASE}${name}.webp`)))
    shelf.atlas = texture(atlas)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, 3)
    shelf.far = texture(far, { mirror: true })
    shelf.sea = texture(sea, { smooth: false })
    shelf.grain = kit.bristles()
  })()

  return {
    ready,
    size: kit.size,
    show: (take: Take) => {
      first.open()
      if (take.from !== 'clear') paint(take)
      first.close()
      const turning = take.tear > 0 && take.to === 'scene'
      if (turning) { second.open(); paint(take); second.close() }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, kit.wide, kit.high)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      close.use()
      close.num('tear', Math.min(1, take.tear))
      close.num('ratio', kit.wide / kit.high)
      close.num('solid', take.from === 'clear' ? 0 : 1, take.to === 'clear' ? 0 : 1)
      bind(0, first.page)
      bind(1, turning ? second.page : first.page)
      bind(2, shelf.grain)
      draw(cover)
    },
    finish: () => gl.finish(),
    dispose: kit.dispose,
  }
}
export type Drive = NonNullable<ReturnType<typeof createDrive>>
