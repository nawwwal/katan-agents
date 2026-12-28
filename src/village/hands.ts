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
  rest: (x: number, z: number, yaw: number) => { x: number; z: number; yaw: number } | undefined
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
  let grip = 20
  let middle: Touch = { x: 0, y: 0 }
  let pinch: { gap: number; angle: number; d: number; yaw: number } | undefined
  let trail: Array<{ x: number; y: number; at: number }> = []
  let lastTap = { at: 0, x: 0, y: 0 }
  let turning = false
  let glide: { x: number; y: number; kind: 'look' | 'turn' | 'slide' } | undefined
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

  const steepAt = (x: number, z: number) => Math.hypot(ask.heightAt(x + 1, z) - ask.heightAt(x - 1, z), ask.heightAt(x, z + 1) - ask.heightAt(x, z - 1)) / 2
  const stroll = (dx: number, dz: number) => {
    const goal = view.goal
    if (goal.d < 32) {
      const feet = view.stance(goal)
      if (steepAt(feet.x + dx, feet.z + dz) > 0.75 && ask.heightAt(feet.x + dx, feet.z + dz) > ask.heightAt(feet.x, feet.z)) return
    }
    goal.x += dx
    goal.z += dz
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
    change.look = goal.look * (1 - smooth(16, 60, next))
    if (factor > 1 && goal.d < 80) {
      const feet = goal.d < 32 ? view.stance(goal) : goal
      const rest = ask.rest(feet.x, feet.z, goal.yaw)
      if (rest) {
        const open = view.clear({ ...rest, d: 80, look: 0 })
        const pull = Math.min(1, (factor - 1) * 2.2) * (1 - smooth(48, 80, goal.d))
        change.x = goal.x + (open.x - goal.x) * pull
        change.z = goal.z + (open.z - goal.z) * pull
        change.yaw = goal.yaw + Math.atan2(Math.sin(open.yaw - goal.yaw), Math.cos(open.yaw - goal.yaw)) * pull
      }
    }
    if (factor < 1 && next < 64) {
      const rest = ask.rest(change.x ?? goal.x, change.z ?? goal.z, goal.yaw)
      if (rest) {
        const pull = Math.min(1, (1 - factor) * 2.4) * (1 - smooth(18, 64, next))
        const turn = Math.atan2(Math.sin(rest.yaw - goal.yaw), Math.cos(rest.yaw - goal.yaw))
        change.x = (change.x ?? goal.x) + (rest.x - (change.x ?? goal.x)) * pull
        change.z = (change.z ?? goal.z) + (rest.z - (change.z ?? goal.z)) * pull
        change.yaw = goal.yaw + turn * pull
      }
    }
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
      held = under(x, y) ?? new THREE.Vector3(view.now.x, ask.heightAt(view.now.x, view.now.z), view.now.z)
      grip = reachOf()
      view.steer({ x: view.now.x, z: view.now.z, d: view.now.d, yaw: view.now.yaw, look: view.now.look }, 24)
    } else if (touches.size === 2) {
      moved = true
      const [a, b] = [...touches.values()]
      pinch = { gap: Math.hypot(a.x - b.x, a.y - b.y), angle: Math.atan2(b.y - a.y, b.x - a.x), d: view.now.d, yaw: view.now.yaw }
      middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      held = under(middle.x, middle.y) ?? held
    }
  }

  const perPixel = () => {
    const box = host.getBoundingClientRect()
    return (Math.tan((view.camera.fov * Math.PI) / 360) * 2) / Math.max(1, box.height)
  }

  const reachOf = () => Math.min(1.35, Math.max(0.7, view.camera.position.distanceTo(held) / view.now.d)) * view.now.d

  const slide = (dx: number, dy: number) => {
    const scale = perPixel() * grip
    const { yaw } = view.goal
    const deep = scale * 1.7
    stroll(-Math.cos(yaw) * dx * scale - Math.sin(yaw) * dy * deep, Math.sin(yaw) * dx * scale - Math.cos(yaw) * dy * deep)
    view.steer({}, 30)
  }

  const look = (dx: number, dy: number, quick = 26) => {
    const feet = view.stance(view.goal)
    const k = perPixel() * 1.35
    view.goal.yaw += dx * k
    const moved = view.stance(view.goal)
    view.steer({ x: view.goal.x + feet.x - moved.x, z: view.goal.z + feet.z - moved.z, look: view.goal.look + dy * k * 0.8 }, quick)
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
      const now = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      grip = view.now.d
      slide(now.x - middle.x, now.y - middle.y)
      middle = now
      return
    }
    if (!moved && Math.hypot(x - start.x, y - start.y) < TAP) return
    if (!moved) { moved = true; if (carrying) ask.hover(x, y, event.pointerType === 'touch') }
    trail.push({ x, y, at: performance.now() })
    if (trail.length > 6) trail.shift()
    if (carrying) { ask.hover(x, y, event.pointerType === 'touch'); return }
    const lane = inLane()
    if (lane > 0.5) look(x - before.x, y - before.y)
    else if (turning) view.steer({ yaw: view.goal.yaw + (x - before.x) * 0.0042, d: view.goal.d * Math.exp((y - before.y) * 0.004) }, 26)
    else slide(x - before.x, y - before.y)
  }

  const up = (event: PointerEvent) => {
    if (!touches.has(event.pointerId)) return
    const { x, y } = local(event)
    touches.delete(event.pointerId)
    if (pinch) {
      if (touches.size < 2) {
        pinch = undefined
        const rest = [...touches.values()][0]
        if (rest) { start = rest; trail = []; grip = view.now.d }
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
    const calmed = Math.min(1, 520 / Math.hypot(vx, vy))
    glide = { x: vx * calmed, y: vy * calmed, kind: inLane() > 0.5 ? 'look' : turning ? 'turn' : 'slide' }
  }

  const closer = (x: number, y: number) => {
    const spot = under(x, y)
    if (!spot || spot.y < 1) return
    if (view.now.d > 180) { view.fly(view.clear({ x: spot.x, z: spot.z, d: 88, look: 0, yaw: view.goal.yaw }), 3); return }
    const rest = ask.rest(spot.x, spot.z, view.goal.yaw)
    if (rest) view.fly({ ...rest, d: 15, look: 0 }, 3)
  }

  const wheel = (event: WheelEvent) => {
    if (!ask.awake()) return
    event.preventDefault()
    const { x, y } = local(event)
    glide = undefined
    const unit = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? 240 : 1
    const push = Math.max(-320, Math.min(320, event.deltaY * unit))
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
      const fade = Math.exp(-dt * 6)
      if (glide.kind === 'look') look(glide.x * dt, glide.y * dt, 18)
      else if (glide.kind === 'turn') view.steer({ yaw: view.goal.yaw + glide.x * dt * 0.0038 }, 18)
      else slide(glide.x * dt, glide.y * dt)
      glide.x *= fade
      glide.y *= fade
      if (Math.hypot(glide.x, glide.y) < 14) glide = undefined
    }
    if (!keys.size) return
    const has = (...names: string[]) => names.some((name) => keys.has(name))
    const lane = inLane()
    const pace = dt * (4.5 * lane + view.now.d * 0.55 * (1 - lane))
    const ahead = (has('arrowup', 'w') ? 1 : 0) - (has('arrowdown', 's') ? 1 : 0)
    const side = (has('arrowright', 'd') ? 1 : 0) - (has('arrowleft', 'a') ? 1 : 0)
    const turn = (has('.', ']') ? 1 : 0) - (has(',', '[') ? 1 : 0)
    const { yaw } = view.goal
    const swing = lane > 0.5 && has('arrowleft', 'arrowright') ? side : 0
    const strafe = swing ? 0 : side
    const zoom = (has('-', '_') ? 1 : 0) - (has('=', '+') ? 1 : 0)
    if (ahead || strafe) stroll((-Math.sin(yaw) * ahead + Math.cos(yaw) * strafe) * pace, (-Math.cos(yaw) * ahead - Math.sin(yaw) * strafe) * pace)
    const spin = (turn + swing) * dt * 1.5
    if (spin && lane > 0.5) look(-spin / (perPixel() * 1.35), 0, 12)
    view.steer({
      yaw: lane > 0.5 ? view.goal.yaw : yaw - spin,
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
