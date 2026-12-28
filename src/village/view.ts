import * as THREE from 'three'
import { smooth } from './land'

const STOPS = [
  { d: 5, pitch: -3, fov: 60, lift: 1.9 },
  { d: 14, pitch: -4, fov: 58, lift: 2.6 },
  { d: 40, pitch: 11, fov: 50, lift: 3 },
  { d: 110, pitch: 23, fov: 46, lift: 2 },
  { d: 320, pitch: 26, fov: 50, lift: 0 },
  { d: 860, pitch: 25, fov: 38, lift: 0 },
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
export const FARTHEST = 2600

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
  let rise = 0
  let lean = 0
  let dip = 0
  let horizon = 0
  let raised: number | undefined
  let calm = false
  let climb = 0
  let arm = 1
  let grade = 0

  const tilt = (d: number) => pitchAt(d) + lean * smooth(150, 620, d)
  const lens = (d: number) => fovAt(d) * (1 + 0.42 * smooth(1, 0.62, aspect) * smooth(120, 520, d))

  const spring = (value: number, velocity: number, to: number, omega: number, dt: number) => {
    const offset = value - to
    const exp = Math.exp(-omega * dt)
    const temp = (velocity + omega * offset) * dt
    return { value: to + (offset + temp) * exp, velocity: (velocity - omega * temp) * exp }
  }

  const fit = (width: number, height: number, bottom: number, top = 0) => {
    aspect = width / Math.max(1, height)
    shelf = bottom / Math.max(1, height)
    const t = Math.tan((lens(860) * Math.PI) / 360)
    const air = top ? top / Math.max(1, height) : aspect < 1 ? 0.19 : 0.102
    const roof = 1 - air * 2
    const front = -1 + shelf * 2
    let next = FARTHEST
    let best = { front: 0, back: 0 }
    for (let pitch = 19.5; pitch <= (aspect < 1 ? 54 : 44); pitch += 0.5) {
      const slope = (pitch * Math.PI) / 180
      const at = (d: number, x: number, y: number, z: number) => {
        const depth = d - y * Math.sin(slope) - z * Math.cos(slope)
        return { x: x / (depth * t * aspect), y: (y * Math.cos(slope) - z * Math.sin(slope)) / (depth * t) }
      }
      for (let d = 420; d < next + (aspect < 1 ? 60 : 0); d += 5) {
        const near = Math.min(at(d, 0, -44, 330).y, at(d, 190, -44, 318).y)
        const rear = at(d, 0, 6, -300).y
        if (rear - near > roof - front || at(d, 334, -24, 40).x > 1) continue
        next = aspect < 1 ? Math.max(d, 420) : d
        lean = pitch - pitchAt(860)
        best = { front: near, back: rear }
        break
      }
    }
    raised = front + (roof - front - (best.back - best.front)) * (aspect < 1 ? 0.66 : 0.5) - best.front
    horizon = raised + best.back + (aspect < 1 ? 0.075 : 0.05)
    if (!rise) rise = raised
    const wasHome = Math.abs(goal.d - reach) < 2
    reach = next
    if (wasHome) goal.d = reach
  }

  const clear = (pose: Pose): Pose => {
    const pitch = (tilt(pose.d) * Math.PI) / 180
    const base = heightAt(pose.x, pose.z) + liftAt(pose.d) + 2
    const blocked = (yaw: number) => {
      let worst = 0
      for (let step = 3; step <= 16; step += 1) {
        const along = (step / 16) * pose.d
        const flat = along * Math.cos(pitch)
        worst = Math.max(worst, heightAt(pose.x + Math.sin(yaw) * flat, pose.z + Math.cos(yaw) * flat) + 3.5 - base - along * Math.sin(pitch))
      }
      return worst
    }
    const swings = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4, 1.9, -1.9, 2.5, -2.5]
    const best = swings.map((swing) => ({ yaw: pose.yaw + swing, cost: blocked(pose.yaw + swing) + Math.abs(swing) * 1.6 })).sort((left, right) => left.cost - right.cost)[0]
    return { ...pose, yaw: best.yaw }
  }

  const place = () => {
    const level = now.d
    const lane = 1 - smooth(16, 70, level)
    const pitch = (tilt(level) * Math.PI) / 180 + climb
    const flat = Math.cos(pitch)
    const ground = heightAt(now.x, now.z)
    target.set(now.x, floor + liftAt(level), now.z)
    const back = level * arm
    eye.set(target.x + Math.sin(now.yaw) * flat * back, target.y + Math.sin(pitch) * back, target.z + Math.cos(now.yaw) * flat * back)
    target.y += (Math.tan(now.look) * flat * back + grade) * lane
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
    camera.fov = lens(level) * (aspect < 0.8 ? 1 + 0.12 * lane : 1)
    camera.aspect = aspect
    camera.near = Math.min(12, Math.max(0.12, level * 0.012))
    camera.far = 14000
    camera.updateProjectionMatrix()
    const home = smooth(170, reach * 0.96, level)
    camera.projectionMatrix.elements[9] -= rise * home + shelf * 0.34 * (1 - home)
    dip = Math.max(0, (pitch - Math.atan((horizon - rise) * Math.tan((camera.fov * Math.PI) / 360)))) * smooth(150, reach * 0.9, level)
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    camera.updateMatrixWorld()
    return ground
  }

  const crest = () => {
    const gate = smooth(26, 46, now.d) * (1 - smooth(260, 420, now.d))
    if (gate <= 0) return 0
    const from = heightAt(now.x, now.z) + liftAt(now.d) + 1.5
    let steepest = -1
    for (let along = 14; along < now.d; along += 7) {
      const top = heightAt(now.x + Math.sin(now.yaw) * along, now.z + Math.cos(now.yaw) * along) + 3.5
      steepest = Math.max(steepest, Math.atan2(top - from, along))
    }
    return Math.min(0.7, Math.max(0, steepest - (tilt(now.d) * Math.PI) / 180)) * gate
  }

  const stance = (pose: Pose) => {
    const flat = Math.cos((tilt(pose.d) * Math.PI) / 180) * pose.d
    return { x: pose.x + Math.sin(pose.yaw) * flat, z: pose.z + Math.cos(pose.yaw) * flat }
  }

  const footing = () => {
    const lane = 1 - smooth(20, 42, now.d)
    const there = heightAt(now.x, now.z)
    if (lane <= 0) return there
    const feet = stance(now)
    return there + (heightAt(feet.x, feet.z) - there) * lane
  }

  const incline = () => {
    if (now.d > 70) return 0
    const feet = stance(now)
    return Math.min(3.4, Math.max(-2.4, (heightAt(now.x, now.z) - heightAt(feet.x, feet.z)) * 0.6))
  }

  const freeArm = () => {
    if (now.d < 20 || now.d > 260) return 1
    const pitch = (tilt(now.d) * Math.PI) / 180 + climb
    const from = floor + liftAt(now.d)
    for (let along = 8; along <= now.d; along += 4) {
      const flat = Math.cos(pitch) * along
      if (heightAt(now.x + Math.sin(now.yaw) * flat, now.z + Math.cos(now.yaw) * flat) + 1.2 > from + Math.sin(pitch) * along + 0.6) return Math.max(0.2, (along - 6) / now.d)
    }
    return 1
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
    const wanted = footing()
    floor += (wanted - floor) * (1 - Math.exp(-dt * (calm ? 30 : 7)))
    rise += ((raised ?? rise) - rise) * (1 - Math.exp(-dt * (calm ? 14 : 4)))
    climb += (crest() - climb) * (1 - Math.exp(-dt * 3.2))
    arm += (freeArm() - arm) * (1 - Math.exp(-dt * 6))
    grade += (incline() - grade) * (1 - Math.exp(-dt * 5))
    place()
  }

  const settle = () => { Object.assign(now, goal); for (const key of Object.keys(speed) as Array<keyof Pose>) speed[key] = 0; floor = footing(); climb = crest(); arm = freeArm(); grade = incline(); rise = raised ?? rise; place() }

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
    clear, stance, camera, now, goal, target,
    step, settle, fit, fly, steer, place,
    home: () => reach,
    dip: () => dip,
    calm: (value: boolean) => { calm = value },
    still: () => Math.abs(now.x - goal.x) + Math.abs(now.z - goal.z) < 0.02 && Math.abs(Math.log(now.d / goal.d)) < 0.0008 && Math.abs(turn(now.yaw, goal.yaw)) < 0.0008 && Math.abs(now.look - goal.look) < 0.0008,
  }
}
