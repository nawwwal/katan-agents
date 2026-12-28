import { voyage } from '../painted/voyage'
import { createDive } from './engine'
import { LAND } from './path'
import { shotAt, strollAt } from './shot'

const WIDEST = 2304
const PACE = 0.17
const STOPS = [0, 0.27, 0.55, 1]
const FORWARD = new Set(['ArrowUp', 'KeyW'])
const BACKWARD = new Set(['ArrowDown', 'KeyS'])
const typing = (target: EventTarget | null) => target instanceof HTMLElement && Boolean(target.closest('input, textarea, select, dialog, [role="dialog"]'))

export const createTrip = async (shell: HTMLElement, host: HTMLElement) => {
  const canvas = document.createElement('canvas')
  canvas.className = 'lane-view'
  canvas.setAttribute('aria-hidden', 'true')
  const dive = createDive(canvas)
  if (!dive) return undefined
  await dive.ready
  host.after(canvas)
  dive.size(96, 64)
  for (const at of [0.2, 2.2, 3.4, 4.4]) { await new Promise(requestAnimationFrame); dive.show(shotAt(at, [700, 420])) }
  await new Promise(requestAnimationFrame)
  dive.show(strollAt(0.4, 3, 1))

  let mode: 'home' | 'dive' | 'lane' | 'leaving' = 'home'
  let spot: [number, number] = [700, 420]
  let [t, way] = [0, 1]
  let [s, speed, since, owed, held] = [0, 0, 0, 0, 0]
  let [leftFrom, leftSince, leaving] = [0, 0, 0]
  let detail = 1
  let slow = 0
  let due = 0
  let last = 0
  let quiet = false
  let listening: AbortController | undefined

  const fit = () => {
    const { width, height } = shell.getBoundingClientRect()
    const grain = Math.min(devicePixelRatio, 2, WIDEST / width) * detail
    dive.size(Math.round(width * grain), Math.round(height * grain))
  }
  const show = () => dive.show(mode === 'dive' ? shotAt(t, spot) : { ...strollAt(s, since, Math.abs(speed) * 14 + (mode === 'leaving' ? 14 : 0)), ...(quiet ? { alive: 0, rush: 0 } : {}) })
  const home = () => {
    mode = 'home'
    cancelAnimationFrame(due)
    due = 0
    listening?.abort()
    canvas.classList.remove('shown')
    voyage.phase = 'home'
  }
  const arrive = () => {
    mode = 'lane'
    ;[s, speed, since, owed, held] = [0, 0, 0, 0, 0]
    voyage.phase = 'there'
  }
  const ease = (from: number) => 1 - (1 - from) ** 3

  const step = (now: number) => {
    due = 0
    const gap = Math.max(0, now - last)
    const dt = Math.min(0.05, gap / 1000)
    last = now
    if (mode === 'home') return
    slow = gap > 21 && gap < 200 ? slow + 1 : Math.max(0, slow - 0.5)
    if (slow > 12 && detail > 0.5) { detail *= 0.82; slow = 0; fit() }
    if (mode === 'dive') {
      t += dt * (way > 0 ? 1 : -2)
      if (t >= LAND) arrive()
      if (way < 0 && t <= 0) return home()
    } else if (mode === 'leaving') {
      leaving = Math.min(1, leaving + dt / (0.25 + leftFrom * 0.9))
      s = leftFrom * (1 - ease(leaving))
      since = leftSince * (1 - ease(leaving))
      if (leaving >= 1) { mode = 'dive'; t = LAND; way = -1 }
    } else {
      since += dt
      const want = held || Math.max(-1, Math.min(1, owed * 14))
      speed += (want * PACE - speed) * (1 - Math.exp(-dt * 5))
      const next = Math.min(1, Math.max(0, s + speed * dt))
      if (!held) owed = Math.abs(owed) < 0.003 ? 0 : owed - (next - s)
      if (next === s && (s === 0 || s === 1)) { speed = 0; if (Math.sign(owed) === (s ? 1 : -1)) owed = 0 }
      s = next
    }
    show()
    due = requestAnimationFrame(step)
  }
  const run = () => { last = performance.now(); due ||= requestAnimationFrame(step) }

  const back = () => {
    if (quiet) return home()
    if (mode === 'dive') { way = -1; return }
    if (mode !== 'lane') return
    mode = 'leaving'
    ;[leftFrom, leftSince, leaving] = [s, Math.min(since, 8), 0]
    voyage.phase = 'going'
  }
  const walk = (steps: number) => {
    if (mode !== 'lane') return
    if (!quiet) { owed = Math.max(-1, Math.min(1, owed + steps * 0.26)); return }
    const near = STOPS.findIndex((stop) => stop >= s - 0.01)
    s = STOPS[Math.max(0, Math.min(STOPS.length - 1, near + Math.sign(steps)))]
    show()
  }
  const listen = () => {
    listening = new AbortController()
    const { signal } = listening
    window.addEventListener('keydown', (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey || typing(event.target)) return
      if (event.key === 'Escape') { event.preventDefault(); back(); return }
      const heading = FORWARD.has(event.code) ? 1 : BACKWARD.has(event.code) ? -1 : 0
      if (!heading) return
      event.preventDefault()
      if (!quiet) { held = heading; owed = 0 } else if (!event.repeat) walk(heading)
    }, { signal })
    window.addEventListener('keyup', (event) => { if (FORWARD.has(event.code) || BACKWARD.has(event.code)) held = 0 }, { signal })
    window.addEventListener('blur', () => { held = 0 }, { signal })
    window.addEventListener('resize', () => { fit(); show() }, { signal })
    canvas.addEventListener('wheel', (event) => {
      event.preventDefault()
      if (quiet || mode !== 'lane') return
      owed = Math.max(-0.5, Math.min(0.5, owed + event.deltaY / 2600))
    }, { signal, passive: false })
    canvas.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || mode !== 'lane') return
      if (quiet) return walk(1)
      canvas.setPointerCapture(event.pointerId)
      held = 1
      owed = 0
    }, { signal })
    for (const name of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(name, () => { held = 0 }, { signal })
  }
  voyage.back = back
  voyage.walk = walk

  return {
    dress: ({ isle, goods }: { isle: HTMLCanvasElement; goods: HTMLCanvasElement }) => { dive.dress(isle, goods); if (mode === 'home') { fit(); dive.show(shotAt(0, spot)) } },
    go: ({ isle, goods }: { isle: HTMLCanvasElement; goods: HTMLCanvasElement }, at: [number, number]) => {
      performance.mark('dive-dress')
      quiet = matchMedia('(prefers-reduced-motion: reduce)').matches
      dive.dress(isle, goods)
      fit()
      spot = at
      ;[t, way, slow] = [0, 1, 0]
      listen()
      if (quiet) arrive()
      else mode = 'dive'
      show()
      canvas.classList.add('shown')
      performance.mark('dive-shown')
      if (!quiet) run()
    },
    dispose: () => {
      if (mode !== 'home') home()
      voyage.back = undefined
      voyage.walk = undefined
      dive.dispose()
      canvas.remove()
    },
  }
}
export type Trip = NonNullable<Awaited<ReturnType<typeof createTrip>>>
