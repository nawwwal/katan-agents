import type { Board, GameDisplayState } from '../game/types'
import { voyage } from '../painted/voyage'
import type { Point } from '../painted/frame'
import island from '../painted/island.json'
import { createPainter } from './painter'
import { METRES, readHeight, type Country, type Layout } from './survey'
import { boardView, frameOf, type View } from './view'
import { createStir, type Stir } from './stir'
import { createWalker, type Walker, type Wish } from './walker'

const WIDEST = 2304
const LENGTH = 4.4
const TEAR = 1.5
const typing = (target: EventTarget | null) => target instanceof HTMLElement && Boolean(target.closest('input, textarea, select, dialog, [role="dialog"]'))
const smooth = (from: number, to: number, t: number) => { const c = Math.min(1, Math.max(0, (t - from) / (to - from))); return c * c * (3 - 2 * c) }
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const wrap = (angle: number) => angle - Math.round(angle / (Math.PI * 2)) * Math.PI * 2

const KEYS: Record<string, [keyof Omit<Wish, 'fast'>, number]> = { KeyW: ['ahead', 1], ArrowUp: ['ahead', 1], KeyS: ['ahead', -1], ArrowDown: ['ahead', -1], KeyA: ['side', -1], KeyD: ['side', 1], ArrowLeft: ['turn', -1], ArrowRight: ['turn', 1], KeyQ: ['turn', -1], KeyE: ['turn', 1] }

const swoop = (t: number, ratio: number, end: View, ground: (x: number, z: number) => number): View => {
  const board = boardView(ratio)
  const ahead = 14
  const [ex, ez] = [-Math.sin(end.yaw), -Math.cos(end.yaw)]
  const aim = [end.x + ex * ahead, end.y, end.z + ez * ahead]
  const from = [board.x - aim[0], board.y - aim[1], board.z - aim[2]]
  const far = Math.hypot(from[0], from[1], from[2])
  const near = smooth(0, 1, t)
  const away = far * (ahead / far) ** near
  const [startTurn, startRise] = [Math.atan2(from[0], from[2]), Math.asin(from[1] / far)]
  const turn = startTurn + wrap(end.yaw - startTurn) * smooth(0.12, 0.96, t)
  const rise = startRise * (1 - smooth(0.34, 1, t))
  const flat = Math.cos(rise) * away
  const x = aim[0] + Math.sin(turn) * flat
  const z = aim[2] + Math.cos(turn) * flat
  const y = Math.max(aim[1] + Math.sin(rise) * away, ground(x, z) + 1.6 + 9 * smooth(0, 0.4, 1 - t))
  const look = smooth(0, 0.4, t)
  const [dx, dy, dz] = [aim[0] - x, aim[1] - y, aim[2] - z]
  const yaw = Math.atan2(-dx, -dz)
  const pitch = Math.atan2(dy, Math.hypot(dx, dz))
  return { x, y, z, yaw: board.yaw + wrap(yaw - board.yaw) * look, pitch: mix(mix(board.pitch, pitch, look), end.pitch, smooth(0.8, 1, t)), roll: Math.sin(t * Math.PI) * Math.max(-0.12, Math.min(0.12, wrap(end.yaw - startTurn) * -0.08)), fov: mix(board.fov, end.fov, smooth(0.05, 0.85, t)), shift: board.shift! * (1 - smooth(0, 0.5, t)) }
}

const landingFor = (country: Country, game: GameDisplayState, viewer: string | undefined, at?: Point) => {
  const corners = island.corners as unknown as Record<string, number[]>
  const rank = (id: string) => {
    const home = game.buildings[id]
    const [x, y] = corners[id]
    if (!at) return Math.hypot(x - 700, y - 520) - (home ? 2000 : 0) - (home && home.playerId === viewer ? 2000 : 0)
    return Math.hypot(x - at.x, (y - at.y) * 1.6) - (home ? 90 : 0) - (home && home.playerId === viewer ? 70 : 0)
  }
  const id = Object.keys(country.landings).reduce((best, next) => rank(next) < rank(best) ? next : best)
  return country.landings[id]
}

const outline = ({ board, roadOwners, buildings, players }: Layout) => JSON.stringify([(board as Board).hexes.map((tile) => [tile.id, tile.terrain, tile.number]), roadOwners, buildings, players.map(({ id, color }) => [id, color])])

export type Plates = { isle: HTMLCanvasElement; goods: HTMLCanvasElement }

export const createTrip = async (shell: HTMLElement, host: HTMLElement) => {
  const canvas = document.createElement('canvas')
  canvas.className = 'lane-view'
  canvas.setAttribute('aria-hidden', 'true')
  const painter = createPainter(canvas)
  if (!painter) return undefined
  const surveyor = new Worker(new URL('./survey.worker.ts', import.meta.url), { type: 'module' })
  host.after(canvas)
  await painter.ready

  let country: Country | undefined
  let game: GameDisplayState | undefined
  let viewer: string | undefined
  let drawn = ''
  let waiting: Array<() => void> = []
  let mode: 'home' | 'dive' | 'lane' = 'home'
  let walker: Walker | undefined
  let stir: Stir | undefined
  let end: View | undefined
  let [t, way, beat] = [0, 1, 0]
  let detail = 1
  let slow = 0
  let due = 0
  let last = 0
  let quiet = false
  let listening: AbortController | undefined
  const held = new Set<string>()
  let grip: { x: number; y: number; moved: number } | undefined

  surveyor.onmessage = ({ data }: MessageEvent<Country>) => {
    country = data
    painter.dress(data)
    walker?.settle(data)
    if (stir) stir.settle(data)
    else stir = createStir(data)
    haunt()
    if (mode === 'home') rehearse(data)
    waiting.forEach((tell) => tell())
    waiting = []
    if (mode === 'lane') run()
  }
  const rehearse = (now: Country) => {
    painter.size(480, 320)
    painter.show(boardView(1.5), 0)
    if (game) {
      const view = createWalker(now, landingFor(now, game, viewer)).step(0, { ahead: 0, turn: 0, side: 0, fast: false }, true)
      stir!.meet(view)
      painter.show(view, 0, 1, stir!.step(0, 0, view), stir!.crook(0, view))
      painter.print(view)
    }
    painter.kit.gl.finish()
  }
  const haunt = () => { const field = game?.board.hexes.find(({ id }) => id === game!.board.robberHexId); stir?.haunt(field && { x: field.x * METRES, z: field.z * METRES }) }
  const plan = (next: GameDisplayState, who?: string) => {
    game = next
    viewer = who
    haunt()
    const key = outline(next)
    if (key === drawn) return
    drawn = key
    const { board, players, roadOwners, buildings } = next
    surveyor.postMessage({ board, players, roadOwners, buildings } satisfies Layout)
  }

  const fit = () => {
    const { width, height } = shell.getBoundingClientRect()
    const grain = Math.min(devicePixelRatio, 2, WIDEST / width) * detail
    painter.size(Math.round(width * grain), Math.round(height * grain))
  }
  const ratio = () => painter.kit.wide / painter.kit.high
  const under = (x: number, z: number) => Math.max(0, readHeight(country!.heights, x, z))
  const wish = (): Wish => {
    const now: Wish = { ahead: 0, turn: 0, side: 0, fast: held.has('ShiftLeft') || held.has('ShiftRight') }
    for (const code of held) if (KEYS[code]) now[KEYS[code][0]] += KEYS[code][1]
    return now
  }
  const paint = (dt: number) => {
    if (mode === 'dive') {
      const view = swoop(t, ratio(), end!, under)
      painter.show(view, beat, 1, stir!.step(dt, beat, view), stir!.crook(beat, view))
      painter.print(view, Math.min(1, (t * LENGTH) / TEAR), Math.min(1, (t * LENGTH) / 0.8))
      return
    }
    end = walker!.step(dt, wish(), quiet)
    painter.show(end, beat, quiet ? 0 : 1, stir!.step(quiet ? 0 : dt, beat, end), stir!.crook(beat, end))
    painter.print(end)
  }
  const home = () => {
    mode = 'home'
    cancelAnimationFrame(due)
    due = 0
    held.clear()
    listening?.abort()
    canvas.classList.remove('shown')
    walker = undefined
    voyage.phase = 'home'
  }
  const step = (now: number) => {
    due = 0
    const gap = Math.max(0, now - last)
    const dt = Math.min(0.05, gap / 1000)
    last = now
    if (mode === 'home') return
    slow = gap > 21 && gap < 200 ? slow + 1 : Math.max(0, slow - 0.5)
    if (slow > 12 && detail > 0.5) { detail *= 0.82; slow = 0; fit() }
    if (!quiet) beat += dt
    if (mode === 'dive') {
      t = Math.min(1, Math.max(0, t + (dt / LENGTH) * (way > 0 ? 1 : -1.8)))
      if (way < 0 && t <= 0) return home()
      if (way > 0 && t >= 1) { mode = 'lane'; voyage.phase = 'there' }
    }
    paint(dt)
    if (!quiet || held.size || walker?.moving || grip) due = requestAnimationFrame(step)
  }
  const run = () => { if (due) return; last = performance.now(); due = requestAnimationFrame(step) }

  const back = () => {
    if (quiet) return home()
    if (mode === 'home') return
    way = -1
    if (mode === 'lane') { mode = 'dive'; t = 1; voyage.phase = 'going' }
    run()
  }
  const pick = (event: PointerEvent) => {
    const lens = frameOf(end!, ratio())
    const box = canvas.getBoundingClientRect()
    const [u, v] = [((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2]
    const ray = [0, 1, 2].map((i) => lens.ahead[i] + lens.right[i] * u * lens.tan * lens.ratio + lens.up[i] * v * lens.tan)
    for (let far = 1; far < 160; far *= 1.04) {
      const [x, y, z] = [end!.x + ray[0] * far, end!.y + ray[1] * far, end!.z + ray[2] * far]
      if (y < under(x, z)) return { x, z }
    }
    const long = Math.hypot(ray[0], ray[2])
    return { x: end!.x + (ray[0] / long) * 30, z: end!.z + (ray[2] / long) * 30 }
  }
  const listen = () => {
    listening = new AbortController()
    const { signal } = listening
    window.addEventListener('keydown', (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey || typing(event.target)) return
      if (event.key === 'Escape') { event.preventDefault(); back(); return }
      if (event.key === 'Shift') { held.add(event.code); return }
      if (!KEYS[event.code]) return
      event.preventDefault()
      held.add(event.code)
      run()
    }, { signal })
    window.addEventListener('keyup', (event) => { held.delete(event.code) }, { signal })
    window.addEventListener('blur', () => { held.clear() }, { signal })
    window.addEventListener('resize', () => { fit(); paint(0) }, { signal })
    canvas.addEventListener('wheel', (event) => { event.preventDefault(); walker?.push(-event.deltaY * 0.028); if (mode === 'lane') run() }, { signal, passive: false })
    canvas.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return
      canvas.setPointerCapture(event.pointerId)
      grip = { x: event.clientX, y: event.clientY, moved: 0 }
      walker?.halt()
    }, { signal })
    canvas.addEventListener('pointermove', (event) => {
      if (!grip || mode !== 'lane') return
      const [dx, dy] = [event.clientX - grip.x, event.clientY - grip.y]
      grip = { x: event.clientX, y: event.clientY, moved: grip.moved + Math.abs(dx) + Math.abs(dy) }
      const scale = end!.fov / canvas.clientHeight
      if (grip.moved > 5) walker!.look(dx * scale, dy * scale)
      run()
    }, { signal })
    canvas.addEventListener('pointerup', (event) => {
      if (grip && grip.moved <= 5 && mode === 'lane') { walker!.walkTo(pick(event)); run() }
      grip = undefined
    }, { signal })
    canvas.addEventListener('pointercancel', () => { grip = undefined }, { signal })
  }
  voyage.back = back
  voyage.walk = (steps) => { if (mode !== 'lane') return; walker!.push(steps * 14); run() }

  return {
    plan,
    surveyed: () => country ? Promise.resolve() : new Promise<void>((done) => { waiting.push(done) }),
    go: ({ isle, goods }: Plates, at?: Point) => {
      if (!country || !game) { voyage.phase = 'home'; return }
      quiet = matchMedia('(prefers-reduced-motion: reduce)').matches
      painter.plate(isle, goods)
      fit()
      walker = createWalker(country, landingFor(country, game, viewer, at))
      end = walker.step(0, { ahead: 0, turn: 0, side: 0, fast: false }, true)
      stir!.meet(end)
      ;[t, way, slow] = [0, 1, 0]
      mode = quiet ? 'lane' : 'dive'
      listen()
      if (quiet) voyage.phase = 'there'
      paint(0)
      canvas.classList.add('shown')
      performance.mark('dive-shown')
      run()
    },
    dispose: () => {
      if (mode !== 'home') home()
      voyage.back = undefined
      voyage.walk = undefined
      surveyor.terminate()
      painter.dispose()
      canvas.remove()
    },
  }
}
export type Trip = NonNullable<Awaited<ReturnType<typeof createTrip>>>
