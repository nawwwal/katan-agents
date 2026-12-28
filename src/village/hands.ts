import * as THREE from 'three'
import { smooth } from './noise'
import { NEAREST, type Pose, type View } from './view'

type Touch = { x: number; y: number }

export type Hands = ReturnType<typeof createHands>

const TAP = 9
const TAP_TIME = 420

export const createHands = (host: HTMLElement, view: View, ask: {
  heightAt: (x: number, z: number) => number
  tap: (x: number, y: number, touch: boolean) => boolean
  hover: (x: number, y: number, touch: boolean) => boolean
  grab: (x: number, y: number) => boolean
  drop: (x: number, y: number) => void
  awake: () => boolean
}) => {
  const touches = new Map<number, Touch>()
  const ray = new THREE.Raycaster()
  const point = new THREE.Vector2()
  const hit = new THREE.Vector3()
  let start: Touch = { x: 0, y: 0 }
  let began = 0
  let moved = false
  let carrying = false
  let held = new THREE.Vector3()
  let level = 20
  let pinch: { gap: number; angle: number; d: number; yaw: number } | undefined
  let trail: Array<{ x: number; y: number; at: number }> = []
  let lastTap = { at: 0, x: 0, y: 0 }
  let turning = false
  let glide: { x: number; z: number; yaw: number } | undefined
  const keys = new Set<string>()

  const local = (event: { clientX: number; clientY: number }) => {
    const box = host.getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top, w: box.width, h: box.height }
  }

  const under = (px: number, py: number, plane?: number) => {
    const box = host.getBoundingClientRect()
    point.set((px / box.width) * 2 - 1, 1 - (py / box.height) * 2)
    ray.setFromCamera(point, view.camera)
    const { origin, direction } = ray.ray
    if (plane !== undefined) {
      if (direction.y > -0.02) return undefined
      return hit.copy(origin).addScaledVector(direction, (plane - origin.y) / direction.y).clone()
    }
    let near = view.camera.near
    const far = view.now.d * 3 + 500
    for (let index = 0; index < 90; index += 1) {
      const y = origin.y + direction.y * near
      const over = y - Math.max(0, ask.heightAt(origin.x + direction.x * near, origin.z + direction.z * near))
      if (over < 0.05 + near * 0.0008) return hit.copy(origin).addScaledVector(direction, near).clone()
      near += Math.max(0.12, over * 0.55)
      if (near > far) break
    }
    return undefined
  }

  const inLane = () => 1 - smooth(18, 46, view.now.d)

  const zoomAt = (px: number, py: number, factor: number, quick = 13) => {
    const goal = view.goal
    const next = Math.min(view.home(), Math.max(NEAREST, goal.d * factor))
    const spot = factor < 1 ? under(px, py) : undefined
    const change: Partial<Pose> = { d: next }
    if (spot && Math.hypot(spot.x, spot.z) < 420) {
      const pull = 1 - next / goal.d
      change.x = goal.x + (spot.x - goal.x) * pull * 1.05
      change.z = goal.z + (spot.z - goal.z) * pull * 1.05
    } else if (factor > 1) {
      const out = smooth(view.home() * 0.45, view.home(), next)
      change.x = goal.x * (1 - out * 0.5)
      change.z = goal.z * (1 - out * 0.5)
      if (out > 0.2) change.yaw = goal.yaw * (1 - out * 0.6)
    }
    change.look = goal.look * smooth(60, 16, next)
    view.steer(change, quick)
  }

  const down = (event: PointerEvent) => {
    if (!ask.awake() || event.button > 2) return
    const { x, y } = local(event)
    host.setPointerCapture(event.pointerId)
    touches.set(event.pointerId, { x, y })
    glide = undefined
    if (touches.size === 1) {
      start = { x, y }
      began = performance.now()
      moved = false
      turning = event.button === 2 || event.shiftKey
      trail = [{ x, y, at: began }]
      carrying = event.button === 0 && ask.grab(x, y)
      const spot = under(x, y)
      level = spot ? spot.y : ask.heightAt(view.now.x, view.now.z)
      held = under(x, y, level) ?? new THREE.Vector3(view.now.x, level, view.now.z)
      view.steer({ x: view.now.x, z: view.now.z, d: view.now.d, yaw: view.now.yaw, look: view.now.look }, 24)
    } else if (touches.size === 2) {
      moved = true
      const [a, b] = [...touches.values()]
      pinch = { gap: Math.hypot(a.x - b.x, a.y - b.y), angle: Math.atan2(b.y - a.y, b.x - a.x), d: view.now.d, yaw: view.now.yaw }
      level = under((a.x + b.x) / 2, (a.y + b.y) / 2)?.y ?? level
      held = under((a.x + b.x) / 2, (a.y + b.y) / 2, level) ?? held
    }
  }

  const slide = (px: number, py: number) => {
    const now = under(px, py, level)
    if (!now) return
    const dx = held.x - now.x
    const dz = held.z - now.z
    const most = view.now.d * 0.5
    const far = Math.hypot(dx, dz)
    const cut = far > most ? most / far : 1
    view.goal.x = view.now.x + dx * cut
    view.goal.z = view.now.z + dz * cut
    view.steer({}, 30)
  }

  const move = (event: PointerEvent) => {
    const { x, y } = local(event)
    const before = touches.get(event.pointerId)
    if (!before) {
      if (event.pointerType !== 'touch') host.style.cursor = ask.hover(x, y, false) ? 'pointer' : 'grab'
      return
    }
    touches.set(event.pointerId, { x, y })
    if (pinch && touches.size >= 2) {
      const [a, b] = [...touches.values()]
      const gap = Math.max(20, Math.hypot(a.x - b.x, a.y - b.y))
      let turn = Math.atan2(b.y - a.y, b.x - a.x) - pinch.angle
      turn = Math.atan2(Math.sin(turn), Math.cos(turn))
      view.steer({ d: pinch.d * (pinch.gap / gap), yaw: pinch.yaw + (Math.abs(turn) > 0.1 ? turn - Math.sign(turn) * 0.1 : 0) }, 30)
      slide((a.x + b.x) / 2, (a.y + b.y) / 2)
      return
    }
    if (!moved && Math.hypot(x - start.x, y - start.y) < TAP) return
    if (!moved) { moved = true; if (carrying) ask.hover(x, y, event.pointerType === 'touch') }
    trail.push({ x, y, at: performance.now() })
    if (trail.length > 6) trail.shift()
    if (carrying) { ask.hover(x, y, event.pointerType === 'touch'); return }
    const lane = inLane()
    if (lane > 0.5 || turning) {
      const k = 0.0042
      view.steer({ yaw: view.goal.yaw + (x - before.x) * k * (turning && lane < 0.5 ? 1 : 0.9), look: view.goal.look + (y - before.y) * k * 0.8 * (lane > 0.5 ? 1 : 0) }, 26)
      if (turning && lane < 0.5) view.steer({ d: view.goal.d * Math.exp((y - before.y) * 0.004) }, 26)
    } else slide(x, y)
  }

  const up = (event: PointerEvent) => {
    if (!touches.has(event.pointerId)) return
    const { x, y } = local(event)
    touches.delete(event.pointerId)
    if (pinch) {
      if (touches.size < 2) {
        pinch = undefined
        const rest = [...touches.values()][0]
        if (rest) { start = rest; trail = []; held = under(rest.x, rest.y, level) ?? held }
      }
      return
    }
    if (carrying && moved) { carrying = false; ask.drop(x, y); return }
    carrying = false
    const now = performance.now()
    if (!moved && now - began < TAP_TIME && event.type === 'pointerup') {
      const twice = now - lastTap.at < 340 && Math.hypot(x - lastTap.x, y - lastTap.y) < 26
      if (ask.tap(x, y, event.pointerType === 'touch')) { lastTap.at = 0; return }
      if (twice) { closer(x, y); lastTap.at = 0 } else lastTap = { at: now, x, y }
      return
    }
    const oldest = trail.find((item) => now - item.at < 90)
    if (!oldest || !moved) return
    const span = Math.max(16, now - oldest.at) / 1000
    const vx = (x - oldest.x) / span
    const vy = (y - oldest.y) / span
    if (Math.hypot(vx, vy) < 120) return
    if (inLane() > 0.5 || turning) glide = { x: 0, z: 0, yaw: vx * 0.0038 }
    else {
      const from = under(x, y, level)
      const to = under(x + vx * 0.02, y + vy * 0.02, level)
      if (from && to) glide = { x: (from.x - to.x) / 0.02, z: (from.z - to.z) / 0.02, yaw: 0 }
    }
  }

  const closer = (x: number, y: number) => {
    const spot = under(x, y)
    if (!spot || spot.y < 1) return
    const d = view.now.d > 180 ? 88 : view.now.d > 40 ? 15 : 8
    view.fly({ x: spot.x, z: spot.z, d, look: 0 }, 3)
  }

  const wheel = (event: WheelEvent) => {
    if (!ask.awake()) return
    event.preventDefault()
    const { x, y } = local(event)
    glide = undefined
    const unit = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? 240 : 1
    const push = Math.max(-160, Math.min(160, event.deltaY * unit))
    if (Math.abs(event.deltaX) > Math.abs(event.deltaY) * 1.4) { view.steer({ yaw: view.goal.yaw + event.deltaX * unit * 0.0016 }, 14); return }
    zoomAt(x, y, Math.exp(push * (event.ctrlKey ? 0.011 : 0.0021)))
  }

  const typing = (event: KeyboardEvent) => event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [role="dialog"], [data-roving], [role="toolbar"]') !== null
  const MOVES = new Set(['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd', '=', '+', '-', '_', ',', '.', '[', ']'])
  const press = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey || !ask.awake() || typing(event)) return
    const key = event.key.toLowerCase()
    if (key === 'home' || key === '0') { event.preventDefault(); view.fly({ x: 0, z: 0, d: view.home(), yaw: 0, look: 0 }, 3); return }
    if (!MOVES.has(key)) return
    event.preventDefault()
    glide = undefined
    keys.add(key)
  }
  const release = (event: KeyboardEvent) => { keys.delete(event.key.toLowerCase()) }
  const letGo = () => keys.clear()
  const menu = (event: Event) => event.preventDefault()

  host.style.touchAction = 'none'
  host.addEventListener('pointerdown', down)
  host.addEventListener('pointermove', move)
  host.addEventListener('pointerup', up)
  host.addEventListener('pointercancel', up)
  host.addEventListener('contextmenu', menu)
  host.addEventListener('wheel', wheel, { passive: false })
  addEventListener('keydown', press)
  addEventListener('keyup', release)
  addEventListener('blur', letGo)

  const step = (dt: number) => {
    if (glide) {
      const decay = Math.exp(-dt * 3.4)
      view.steer({ x: view.goal.x + glide.x * dt, z: view.goal.z + glide.z * dt, yaw: view.goal.yaw + glide.yaw * dt }, 18)
      glide = { x: glide.x * decay, z: glide.z * decay, yaw: glide.yaw * decay }
      if (Math.hypot(glide.x, glide.z) < view.now.d * 0.004 && Math.abs(glide.yaw) < 0.01) glide = undefined
    }
    if (!keys.size) return
    const has = (...names: string[]) => names.some((name) => keys.has(name))
    const lane = inLane()
    const pace = dt * (4.5 * lane + view.now.d * 0.55 * (1 - lane))
    const ahead = (has('arrowup', 'w') ? 1 : 0) - (has('arrowdown', 's') ? 1 : 0)
    const side = (has('arrowright', 'd') ? 1 : 0) - (has('arrowleft', 'a') ? 1 : 0)
    const turn = (has('.', ']') ? 1 : 0) - (has(',', '[') ? 1 : 0)
    const yaw = view.goal.yaw
    const swing = lane > 0.5 && has('arrowleft', 'arrowright') ? side : 0
    const strafe = swing ? 0 : side
    const zoom = (has('-', '_') ? 1 : 0) - (has('=', '+') ? 1 : 0)
    view.steer({
      x: view.goal.x + (-Math.sin(yaw) * ahead + Math.cos(yaw) * strafe) * pace,
      z: view.goal.z + (-Math.cos(yaw) * ahead - Math.sin(yaw) * strafe) * pace,
      yaw: yaw - (turn + swing) * dt * 1.5,
      d: view.goal.d * Math.exp(zoom * dt * 1.8),
    }, 12)
  }

  return {
    step, under,
    busy: () => touches.size > 0,
    dispose: () => {
      host.removeEventListener('pointerdown', down)
      host.removeEventListener('pointermove', move)
      host.removeEventListener('pointerup', up)
      host.removeEventListener('pointercancel', up)
      host.removeEventListener('contextmenu', menu)
      host.removeEventListener('wheel', wheel)
      removeEventListener('keydown', press)
      removeEventListener('keyup', release)
      removeEventListener('blur', letGo)
    },
  }
}
