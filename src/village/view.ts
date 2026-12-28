import * as THREE from 'three'
import { smooth } from './land'

const STOPS = [
  { d: 5, pitch: 0.5, fov: 56, lift: 1.75 },
  { d: 14, pitch: 4, fov: 53, lift: 2.2 },
  { d: 40, pitch: 13, fov: 46, lift: 3 },
  { d: 110, pitch: 24, fov: 41, lift: 2 },
  { d: 320, pitch: 28, fov: 41, lift: 0 },
  { d: 1000, pitch: 29, fov: 40, lift: 0 },
]

const curve = (key: 'pitch' | 'fov' | 'lift') => {
  const xs = STOPS.map((stop) => Math.log(stop.d))
  const ys = STOPS.map((stop) => stop[key])
  const slopes = xs.slice(1).map((x, index) => (ys[index + 1] - ys[index]) / (x - xs[index]))
  const tangents = ys.map((_, index) => {
    if (index === 0) return slopes[0]
    if (index === ys.length - 1) return slopes[slopes.length - 1]
    const a = slopes[index - 1]
    const b = slopes[index]
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  })
  return (d: number) => {
    const x = Math.log(d)
    if (x <= xs[0]) return ys[0]
    if (x >= xs[xs.length - 1]) return ys[ys.length - 1]
    let index = 0
    while (x > xs[index + 1]) index += 1
    const width = xs[index + 1] - xs[index]
    const t = (x - xs[index]) / width
    const t2 = t * t
    const t3 = t2 * t
    return (2 * t3 - 3 * t2 + 1) * ys[index] + (t3 - 2 * t2 + t) * width * tangents[index] + (-2 * t3 + 3 * t2) * ys[index + 1] + (t3 - t2) * width * tangents[index + 1]
  }
}

const pitchAt = curve('pitch')
const fovAt = curve('fov')
const liftAt = curve('lift')

export type Pose = { x: number; z: number; d: number; yaw: number; look: number }

export const NEAREST = 5.5
export const FARTHEST = 1500

const turn = (from: number, to: number) => {
  const delta = (to - from) % (Math.PI * 2)
  return delta > Math.PI ? delta - Math.PI * 2 : delta < -Math.PI ? delta + Math.PI * 2 : delta
}

export type View = ReturnType<typeof createView>

export const createView = (heightAt: (x: number, z: number) => number, obstacles: () => Array<{ x: number; z: number; yaw: number; length: number; width: number }> = () => []) => {
  const camera = new THREE.PerspectiveCamera(30, 1.6, 1, 9000)
  const now: Pose = { x: 0, z: 0, d: 1400, yaw: 0, look: 0 }
  const goal: Pose = { ...now }
  const speed: Pose = { x: 0, z: 0, d: 0, yaw: 0, look: 0 }
  const target = new THREE.Vector3()
  const eye = new THREE.Vector3()
  let floor = heightAt(0, 0)
  let pace = 9
  let aspect = 1.6
  let shelf = 0
  let reach = 1000
  let calm = false

  const spring = (value: number, velocity: number, to: number, omega: number, dt: number) => {
    const offset = value - to
    const exp = Math.exp(-omega * dt)
    const temp = (velocity + omega * offset) * dt
    return { value: to + (offset + temp) * exp, velocity: (velocity - omega * temp) * exp }
  }

  const fit = (width: number, height: number, bottom: number) => {
    aspect = width / Math.max(1, height)
    shelf = bottom / Math.max(1, height)
    const fov = (fovAt(1000) * Math.PI) / 180
    const usable = 1 - shelf * 0.9
    const wide = 366 / (Math.tan(fov / 2) * aspect)
    const tall = 205 / (Math.tan(fov / 2) * usable)
    const next = Math.min(FARTHEST, Math.max(wide, tall) + 70)
    const wasHome = Math.abs(goal.d - reach) < 2
    reach = next
    if (wasHome) goal.d = reach
  }

  const place = () => {
    const level = now.d
    const lane = 1 - smooth(16, 70, level)
    const pitch = (pitchAt(level) * Math.PI) / 180 + now.look * (0.25 + 0.75 * lane)
    const flat = Math.cos(pitch)
    const ground = heightAt(now.x, now.z)
    target.set(now.x, floor + liftAt(level), now.z)
    eye.set(target.x + Math.sin(now.yaw) * flat * level, target.y + Math.sin(pitch) * level, target.z + Math.cos(now.yaw) * flat * level)
    if (level < 60) for (const box of obstacles()) {
      const dx = eye.x - box.x
      const dz = eye.z - box.z
      const c = Math.cos(box.yaw)
      const s = Math.sin(box.yaw)
      const lx = dx * c - dz * s
      const lz = dx * s + dz * c
      const px = box.length / 2 + 1.5 - Math.abs(lx)
      const pz = box.width / 2 + 1.5 - Math.abs(lz)
      if (px <= 0 || pz <= 0) continue
      const ox = px < pz ? Math.sign(lx || 1) * px : 0
      const oz = px < pz ? 0 : Math.sign(lz || 1) * pz
      eye.x += ox * c + oz * s
      eye.z += -ox * s + oz * c
    }
    const under = heightAt(eye.x, eye.z)
    const least = Math.max(under, -0.5) + 1.62
    if (eye.y < least) {
      const push = least - eye.y
      eye.y += push
      target.y += push * 0.75
    }
    camera.position.copy(eye)
    camera.up.set(0, 1, 0)
    camera.lookAt(target)
    camera.fov = fovAt(level) * (aspect < 0.8 ? 1 + 0.12 * lane : 1)
    camera.aspect = aspect
    camera.near = Math.min(12, Math.max(0.12, level * 0.012))
    camera.far = 14000
    camera.updateProjectionMatrix()
    const sink = shelf * (0.62 - 0.22 * lane)
    camera.projectionMatrix.elements[9] -= sink
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    camera.updateMatrixWorld()
    return ground
  }

  const step = (dt: number) => {
    if (calm) {
      const blend = 1 - Math.exp(-dt * 14)
      for (const key of ['x', 'z', 'look'] as const) now[key] += (goal[key] - now[key]) * blend
      now.d *= Math.pow(goal.d / now.d, blend)
      now.yaw += turn(now.yaw, goal.yaw) * blend
    } else {
      const omega = pace
      for (const key of ['x', 'z', 'look'] as const) {
        const next = spring(now[key], speed[key], goal[key], omega, dt)
        now[key] = next.value
        speed[key] = next.velocity
      }
      const zoom = spring(Math.log(now.d), speed.d, Math.log(goal.d), omega, dt)
      now.d = Math.exp(zoom.value)
      speed.d = zoom.velocity
      const spin = spring(now.yaw, speed.yaw, now.yaw + turn(now.yaw, goal.yaw), omega, dt)
      now.yaw = spin.value
      speed.yaw = spin.velocity
    }
    const wanted = heightAt(now.x, now.z)
    floor += (wanted - floor) * (1 - Math.exp(-dt * (calm ? 30 : 7)))
    place()
  }

  const settle = () => { Object.assign(now, goal); for (const key of Object.keys(speed) as Array<keyof Pose>) speed[key] = 0; floor = heightAt(now.x, now.z); place() }

  const bound = () => {
    const far = Math.hypot(goal.x, goal.z)
    const limit = 372 * (1 - smooth(420, reach, goal.d) * 0.86)
    if (far > limit) { goal.x *= limit / far; goal.z *= limit / far }
    goal.d = Math.min(reach, Math.max(NEAREST, goal.d))
    goal.look = Math.min(0.62, Math.max(-0.5, goal.look))
  }

  const fly = (pose: Partial<Pose>, slow = 2.1) => { Object.assign(goal, pose); bound(); pace = slow }
  const steer = (change: Partial<Pose>, quick = 11) => { Object.assign(goal, change); bound(); pace = quick }

  return {
    camera, now, goal, target,
    step, settle, fit, fly, steer, place,
    home: () => reach,
    calm: (value: boolean) => { calm = value },
    still: () => Math.abs(now.x - goal.x) + Math.abs(now.z - goal.z) < 0.02 && Math.abs(Math.log(now.d / goal.d)) < 0.0008 && Math.abs(turn(now.yaw, goal.yaw)) < 0.0008 && Math.abs(now.look - goal.look) < 0.0008,
  }
}
