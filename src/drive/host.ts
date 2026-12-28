import { matrixOf, type Vec } from '../dive/space'
import { createDrive, type Board, type Take } from './engine'
import { crop, spotOf, through, type Window } from './frame'
import plan from './road.json'
import { REST, SIGN } from './shapes'
import { adrift, ARRIVE, arriveAt, boards, LEAVE, leaveAt, settled } from './shot'
import { drive } from './store'

export type Aim = 'signs' | 'code' | 'away'
export type Parts = { shell: HTMLElement; upper: HTMLElement; lower: HTMLElement; hook: HTMLElement; hung: HTMLElement }

const WIDEST = 2304
const TEAR = 0.5
const HANG = { left: 1132, right: 1512, top: 524 }
const TALL = 1136 / 1488
const pieces = plan.pieces as Record<string, number[]>
const world = (x: number, y: number): Vec => [((x - 768) / REST.lens.focal) * SIGN, REST.at[1] + ((REST.lens.horizon - y) / REST.lens.focal) * SIGN, SIGN]
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const spring = () => ({ at: 0, pace: 0 })
const pull = (s: { at: number; pace: number }, to: number, stiff: number, damp: number, dt: number) => {
  for (let left = dt; left > 0; left -= 1 / 240) {
    const step = Math.min(left, 1 / 240)
    s.pace += ((to - s.at) * stiff * stiff - 2 * damp * stiff * s.pace) * step
    s.at += s.pace * step
  }
}
let shown = false

export const createHost = ({ shell, upper, lower, hook, hung }: Parts) => {
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  shell.prepend(canvas)
  const scene = createDrive(canvas)
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  const quick = shown
  drive.present = true

  let aim: Aim = 'signs'
  let ready = false
  let [t, clock, arriving, leaving, due, last, slow, detail, stirred] = [quick || calm.matches ? ARRIVE : 0, 0, 0, 0, 0, 0, 0, 1, 0]
  let hurry = 1
  let parting: Take | undefined
  let frame: Window = { x: 0, y: 0, w: 1536, h: 1024 }
  let [wide, high] = [1, 1]
  const [lean, driftX, driftY, drop, tip] = [spring(), spring(), spring(), spring(), spring()]
  const lifts: Record<Board, ReturnType<typeof spring>> = { upper: spring(), lower: spring() }
  const dents: Record<Board, ReturnType<typeof spring>> = { upper: spring(), lower: spring() }
  const touch: Record<Board, { over: boolean; down: boolean; held: boolean }> = { upper: { over: false, down: false, held: false }, lower: { over: false, down: false, held: false } }
  const pointer = { x: 0, y: 0 }
  const listening = new AbortController()
  const { signal } = listening

  const boardWidth = () => Math.min(560, wide * 0.94, (high * 0.52) / TALL)
  const close = () => {
    const scale = wide / frame.w
    const far = (SIGN * (HANG.right - HANG.left) * scale) / boardWidth()
    const across = 1 - (boardWidth() / 2 + 40) / wide
    const x = frame.x + (wide < 760 ? 0.5 : across) * frame.w
    const y = frame.y + Math.max(0.36, 0.93 - (boardWidth() * TALL + 64) / high) * frame.h
    const nail = world((HANG.left + HANG.right) / 2, HANG.top)
    return [nail[0] - ((x - 768) / REST.lens.focal) * far, nail[1] - ((REST.lens.horizon - y) / REST.lens.focal) * far, SIGN - far] as Vec
  }
  const compose = (): Take => {
    if (parting) return leaveAt(leaving, parting)
    const start = calm.matches ? settled(frame) : { ...arriveAt(Math.min(t, ARRIVE), frame), clock }
    const base = calm.matches ? start : adrift(t - ARRIVE, start)
    const near = close()
    const still = Math.min(1, t / ARRIVE)
    base.live = calm.matches ? 0 : base.live
    base.eye.at = base.eye.at.map((v, i) => mix(v, near[i] + (v - REST.at[i]) * 0.3, lean.at) + (i === 0 ? driftX.at * still : i === 1 ? driftY.at * still : 0)) as Vec
    base.boards = boards()
    for (const name of ['upper', 'lower'] as const) base.boards[name] = { lift: lifts[name].at, press: dents[name].at }
    if (quick && arriving < TEAR && !calm.matches) { base.tear = Math.max(0.001, arriving / TEAR); base.from = 'clear' }
    return base
  }
  const place = (take: Take) => {
    const view = through(matrixOf(take.eye), take.window)
    const put = (x: number, y: number) => { const [u, v] = spotOf(view, world(x, y)); return [u * wide, v * high] }
    for (const [name, node] of [['upper', upper], ['lower', lower]] as const) {
      const [x, y, , , w, h] = pieces[name]
      const [left, top] = put(x, y)
      const [right, bottom] = put(x + w, y + h)
      node.style.transform = `translate(${left}px, ${top}px)`
      node.style.width = `${right - left}px`
      node.style.height = `${bottom - top}px`
    }
    const [left, top] = put(HANG.left, HANG.top)
    const [right] = put(HANG.right, HANG.top)
    hook.style.transform = `translate(${left}px, ${top}px) scale(${(right - left) / boardWidth()})`
    hook.toggleAttribute('data-out', drop.at > 0.01 && aim !== 'away')
    hung.style.transform = `translateY(${(drop.at - 1) * 104}%) rotate(${tip.at}rad)`
  }
  const lift = () => {
    const veil = document.getElementById('veil')
    if (!veil) return
    veil.classList.add('lifted')
    setTimeout(() => veil.remove(), 260)
  }
  const show = () => {
    const take = compose()
    if (ready) scene?.show(take)
    place(scene ? take : { ...settled(frame), eye: { ...REST, at: lean.at > 0.5 ? close() : REST.at } })
  }
  const settle = () => {
    lean.at = aim === 'code' ? 1 : 0
    drop.at = lean.at
    for (const s of [lean, drop, tip, driftX, driftY]) s.pace = 0
    for (const name of ['upper', 'lower'] as const) { lifts[name].at = touch[name].over || touch[name].held ? 1 : 0; dents[name].at = touch[name].down ? 1 : 0 }
  }
  const dispose = () => {
    cancelAnimationFrame(due)
    listening.abort()
    watcher.disconnect()
    scene?.dispose()
    canvas.remove()
    drive.present = false
  }
  const step = (now: number) => {
    due = 0
    if (calm.matches) { settle(); show(); if (parting) dispose(); return }
    const gap = Math.max(0, now - last)
    if (t >= ARRIVE && !parting && now - stirred > 1500 && gap < 14) { due = requestAnimationFrame(step); return }
    const dt = Math.min(0.05, gap / 1000)
    last = now
    slow = gap > 21 && gap < 200 ? slow + 1 : Math.max(0, slow - 0.5)
    if (slow > 12 && detail > 0.5) { detail *= 0.82; slow = 0; fit() }
    clock += dt
    if (ready) { t += dt; arriving += dt }
    if (t >= ARRIVE || parting) shown = true
    if (parting) { leaving += dt * hurry; if (leaving >= LEAVE) return dispose() }
    pull(lean, aim === 'code' ? 1 : 0, 6.4, 1, dt)
    const before = drop.at
    pull(drop, aim === 'code' && lean.at > 0.35 ? 1 : 0, aim === 'code' ? 13 : 22, aim === 'code' ? 0.72 : 1, dt)
    if (before < 0.96 && drop.at >= 0.96 && aim === 'code') tip.pace += 0.34
    pull(tip, 0, 6.5, 0.17, dt)
    pull(driftX, pointer.x * 0.17, 4.2, 1, dt)
    pull(driftY, pointer.y * 0.07, 4.2, 1, dt)
    for (const name of ['upper', 'lower'] as const) {
      pull(lifts[name], touch[name].over || touch[name].held ? 1 : 0, 19, 0.7, dt)
      pull(dents[name], touch[name].down ? 1 : 0, 34, 0.9, dt)
    }
    show()
    due = requestAnimationFrame(step)
  }
  const run = () => { stirred = performance.now(); if (!due) { last = stirred; due = requestAnimationFrame(step) } }
  const fit = () => {
    const box = shell.getBoundingClientRect()
    ;[wide, high] = [Math.max(1, box.width), Math.max(1, box.height)]
    frame = crop(wide, high)
    hook.style.width = `${boardWidth()}px`
    hook.style.fontSize = `${boardWidth() / 28}px`
    const grain = Math.min(devicePixelRatio, 2, WIDEST / wide) * detail
    scene?.size(Math.round(wide * grain), Math.round(high * grain))
    const flat = shell.querySelector<HTMLElement>('.flat')
    if (flat) Object.assign(flat.style, { width: `${(1536 * wide) / frame.w}px`, transform: `translate(${(-frame.x * wide) / frame.w}px, ${(-frame.y * wide) / frame.w}px)` })
  }
  const watcher = new ResizeObserver(() => { fit(); show(); run() })

  if (scene) void scene.ready.then(() => { if (signal.aborted) return; ready = true; performance.mark('drive-shown'); show(); lift(); run() }, () => { fall(); show() })
  const fall = () => {
    const still = new Image()
    still.className = 'flat'
    still.alt = ''
    still.onload = lift
    still.src = '/paint/drive/still.webp'
    canvas.replaceWith(still)
    fit()
  }
  if (!scene) fall()
  watcher.observe(shell)
  for (const [name, node] of [['upper', upper], ['lower', lower]] as const) {
    const mark = (change: Partial<(typeof touch)[Board]>) => { Object.assign(touch[name], change); run() }
    node.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') mark({ over: true }) }, { signal })
    node.addEventListener('pointerleave', () => mark({ over: false, down: false }), { signal })
    node.addEventListener('pointerdown', () => mark({ down: true }), { signal })
    node.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') mark({ down: true }) }, { signal })
    for (const name of ['pointerup', 'pointercancel', 'keyup'] as const) node.addEventListener(name, () => mark({ down: false }), { signal })
    node.addEventListener('focus', () => mark({ held: node.matches(':focus-visible') }), { signal })
    node.addEventListener('blur', () => mark({ held: false, down: false }), { signal })
  }
  window.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return
    pointer.x = (event.clientX / innerWidth - 0.5) * 2
    pointer.y = (0.5 - event.clientY / innerHeight) * 2
    stirred = performance.now()
  }, { signal })
  window.addEventListener('pointerdown', () => { if (parting) hurry = 3 }, { signal })
  calm.addEventListener('change', run, { signal })

  return {
    aim: (next: Aim) => {
      if (next === aim) return
      if (next === 'away') { parting = compose(); parting.tear = 0; parting.from = 'scene'; lift() }
      else if (parting) { parting = undefined; leaving = 0; hurry = 1 }
      aim = next
      run()
    },
    dispose: () => { if (!signal.aborted) dispose() },
  }
}
export type Host = ReturnType<typeof createHost>
