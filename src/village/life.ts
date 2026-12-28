import * as THREE from 'three'
import type { GameDisplayState } from '../game/types'
import type { HeightAt, Home } from './homes'
import type { Ink } from './ink'
import { lanePoint, METRES, seeded, type Land } from './land'
import { RATE_CELL, type Sign } from './signs'
import { layStreet, POSE, STILLS, type Mover, type Still, type StillKind, type Street, type Wire } from './street'
import type { Chunk, Stand, Things } from './things'
import * as models from './things'

type Rgb = [number, number, number]

const NEAR = 85
const FAR = 112
const BLOCK = 36
const CLOSE = 18

type Track = { points: Float32Array; steps: number; length: number }
type Walker = Mover & { track: Track; cycle: number }
type Place = { x: number; y: number; z: number; yaw: number; ease: number }
type Plougher = { x: number; z: number; along: number; pace: number; ring: number; trailer: boolean }
type Block = Chunk & { x: number; z: number; far: number }
type Focus = { x: number; z: number; d?: number; yaw?: number }

const BULK = [1, 1.18, 1.3, 1.24, 1.12]
const bulk = (seed: number) => BULK[Math.min(4, Math.floor(((seed * 5.31) % 1) * 5))]
const CARRIED = new Set(['walk', 'child', 'dog'])

export type Life = ReturnType<typeof createLife>

export const createLife = (things: Things) => {
  const people = things.crowd(models.person(), 18)
  const crowdFar = things.crowd(models.personFar(), 64)
  const dogs = things.crowd(models.dog(), 24)
  const cats = things.crowd(models.cat(), 24)
  const bikes = things.crowd(models.bicycle(), 14)
  const prams = things.crowd(models.pram(), 6)
  const barrows = things.crowd(models.barrow(), 6)
  const washes = things.crowd(models.washing(), 16, 0.4)
  const vans = things.crowd(models.van(), 4, 1.5)
  const tractors = things.crowd(models.tractor(), 12, 1.5)
  const trailers = things.crowd(models.trailer(), 12, 1.5)
  const boats = things.crowd(models.boat(), 24, 1.7)
  const gulls = things.crowd(models.gull(), 26, 1.2, false)
  const furniture = things.heap()
  const templates = new Map<StillKind, THREE.BufferGeometry>(STILLS.map((kind) => [kind, ({
    van: models.van, car: models.car, ev: models.ev, parcel: models.parcel, defib: models.defib, shelter: models.stop, fingerpost: models.signpost, scooter: models.scooter,
    trampoline: models.trampoline, paddling: models.paddling, rotary: models.rotary, solar: models.solar, bins: models.bins, postbox: models.postbox, board: models.board, pole: models.pole, bench: models.bench, tubs: models.pots,
    stall: models.stall, crates: models.crates, bike: models.bicycle, picnic: models.picnic, cone: models.cone, trestle: models.trestle, pram: models.pram, barrow: models.barrow, olive: models.olive, can: models.can,
  })[kind]()]))

  let land: Land | undefined
  let heightAt: HeightAt = () => 20
  let street: Street | undefined
  let walkers: Walker[] = []
  let drivers: Array<{ track: Track; metres: number; pace: number; rate: number; shy: boolean }> = []
  let lately = 0
  let ploughers: Plougher[] = []
  let flocks: Array<{ x: number; z: number; r: number; y: number; phase: number; pace: number }> = []
  let blocks: Block[] = []
  let shown: Block[] = []
  const seen = { x: 1e9, z: 0, near: false }
  const eye = { x: 1e9, z: 1e9 }
  const seenEye = { x: 1e9, z: 1e9 }
  const standing = { far: 0, people: 0, dogs: 0, cats: 0, washes: 0, bikes: 0, prams: 0, barrows: 0 }
  const here: Place = { x: 0, y: 0, z: 0, yaw: 0, ease: 0 }
  const beside: Place = { x: 0, y: 0, z: 0, yaw: 0, ease: 0 }
  const vanAt: Place[] = Array.from({ length: 4 }, () => ({ x: 0, y: 0, z: 0, yaw: 0, ease: 0 }))
  const vanTint: Rgb = [0.72, 0.73, 0.74]
  const trailerTint: Rgb = [0.72, 0.52, 0.16]

  const lay = (route: string[], [first, last] = [0, route.length * 72]): Track => {
    const board = land!.board
    const each = 72
    const points = new Float32Array((last - first + 1) * 3)
    let at = 0
    let length = 0
    route.forEach((edgeId, index) => {
      const edge = board.edges[edgeId]
      const flip = route.length > 1 && (index < route.length - 1 ? board.edges[route[index + 1]].vertices.includes(edge.vertices[0]) : board.edges[route[index - 1]].vertices.includes(edge.vertices[1]))
      for (let step = index ? 1 : 0; step <= each; step += 1) {
        if (index * each + step < first || index * each + step > last) continue
        const t = step / each
        const point = lanePoint(board, edgeId, flip ? 1 - t : t)
        if (at) length += Math.hypot(point.x - points[at - 3], point.z - points[at - 1])
        points[at] = point.x
        points[at + 1] = heightAt(point.x, point.z)
        points[at + 2] = point.z
        at += 3
      }
    })
    return { points, steps: last - first, length }
  }

  const on = (track: Track, metres: number, off: number, out: Place) => {
    const total = track.length
    const lap = ((metres % (total * 2)) + total * 2) % (total * 2)
    const back = lap > total
    const rest = Math.min(total - 0.01, back ? total * 2 - lap : lap)
    const where = (rest / total) * track.steps
    const index = Math.min(track.steps - 1, Math.floor(where))
    const t = where - index
    const p = track.points
    const a = index * 3
    const dx = p[a + 3] - p[a]
    const dz = p[a + 5] - p[a + 2]
    const span = (Math.hypot(dx, dz) || 1) * (back ? -1 : 1)
    const ease = Math.min(1, Math.min(rest, total - rest) / 5)
    out.x = p[a] + dx * t - (dz / span) * off * ease
    out.y = p[a + 1] + (p[a + 4] - p[a + 1]) * t
    out.z = p[a + 2] + dz * t + (dx / span) * off * ease
    out.yaw = Math.atan2(dx / span, dz / span)
    out.ease = ease
    return out
  }

  const bake = (stills: Still[], wires: Wire[]) => {
    const groups = new Map<string, { stills: Still[]; wires: Wire[]; x: number; z: number }>()
    const group = (x: number, z: number) => {
      const gx = Math.floor(x / BLOCK)
      const gz = Math.floor(z / BLOCK)
      const key = `${gx}/${gz}`
      let found = groups.get(key)
      if (!found) groups.set(key, found = { stills: [], wires: [], x: (gx + 0.5) * BLOCK, z: (gz + 0.5) * BLOCK })
      return found
    }
    for (const still of stills) group(still.x, still.z).stills.push(still)
    for (const wire of wires) group((wire[0] + wire[3]) / 2, (wire[2] + wire[5]) / 2).wires.push(wire)
    return [...groups.values()].map((block): Block => {
      let count = block.wires.length * 6 * 6 * 3
      for (const still of block.stills) count += templates.get(still.kind)!.getAttribute('position').count
      const position = new Float32Array(count * 3)
      const normal = new Float32Array(count * 3)
      const aTone = new Float32Array(count * 3)
      const aSlot = new Float32Array(count)
      let at = 0
      for (const still of block.stills) {
        const source = templates.get(still.kind)!
        const from = source.getAttribute('position').array
        const facing = source.getAttribute('normal').array
        const tone = source.getAttribute('aTone').array
        const slot = source.getAttribute('aSlot').array
        const c = Math.cos(still.yaw)
        const s = Math.sin(still.yaw)
        for (let index = 0; index < slot.length; index += 1) {
          const v = index * 3
          const w = at * 3
          const painted = slot[index] === models.SLOT.tint
          const livery = slot[index] === models.SLOT.paint && tone[v] < 0
          position[w] = still.x + (from[v] * c + from[v + 2] * s) * still.size
          position[w + 1] = still.y + from[v + 1] * still.size
          position[w + 2] = still.z + (-from[v] * s + from[v + 2] * c) * still.size
          normal[w] = facing[v] * c + facing[v + 2] * s
          normal[w + 1] = facing[v + 1]
          normal[w + 2] = -facing[v] * s + facing[v + 2] * c
          aTone[w] = painted || livery ? still.tint[0] : tone[v]
          aTone[w + 1] = painted || livery ? still.tint[1] : tone[v + 1]
          aTone[w + 2] = painted || livery ? still.tint[2] : tone[v + 2]
          aSlot[at] = painted ? models.SLOT.fixed : slot[index]
          at += 1
        }
      }
      for (const [ax, ay, az, bx, by, bz] of block.wires) {
        const length = Math.hypot(bx - ax, bz - az) || 1
        const sx = (-(bz - az) / length) * 0.011
        const sz = ((bx - ax) / length) * 0.011
        const point = (t: number, side: number, rise: number) => [ax + (bx - ax) * t + sx * side, ay + (by - ay) * t - Math.sin(t * Math.PI) * 0.42 + rise, az + (bz - az) * t + sz * side]
        for (let step = 0; step < 6; step += 1) for (const [side, rise, other, lift] of [[-1, 0, 1, 0], [1, 0, 0, 0.018], [0, 0.018, -1, 0]]) {
          const a = point(step / 6, side, rise)
          const b = point((step + 1) / 6, side, rise)
          const d = point(step / 6, other, lift)
          const e = point((step + 1) / 6, other, lift)
          for (const vertex of [a, b, e, a, e, d]) {
            position.set(vertex, at * 3)
            normal.set([0, 1, 0], at * 3)
            aTone.set([0.02, 0.022, 0.025], at * 3)
            at += 1
          }
        }
      }
      return { position, normal, aTone, aSlot, x: block.x, z: block.z, far: 0 }
    })
  }

  const byReach = (left: Block, right: Block) => left.far - right.far

  const look = (focus: Focus | undefined) => {
    const back = focus?.d ?? 0
    eye.x = (focus?.x ?? 1e9) + Math.sin(focus?.yaw ?? 0) * back
    eye.z = (focus?.z ?? 1e9) + Math.cos(focus?.yaw ?? 0) * back
  }

  const refocus = (focus: Focus | undefined, near: boolean) => {
    seenEye.x = eye.x
    seenEye.z = eye.z
    seen.near = near
    seen.x = focus?.x ?? 0
    seen.z = focus?.z ?? 0
    const within = (x: number, z: number, reach: number) => !focus || Math.hypot(x - focus.x, z - focus.z) < reach
    let count = 0
    if (near) for (const block of blocks) {
      if (!within(block.x, block.z, FAR)) continue
      block.far = focus ? Math.hypot(block.x - focus.x, block.z - focus.z) : 0
      shown[count] = block
      count += 1
    }
    shown.length = count
    shown.sort(byReach)
    furniture.pour(shown, count)
    standing.people = standing.far = standing.dogs = standing.cats = standing.washes = 0
    if (!near || !street) return
    if (focus) street.souls.sort((left, right) => Math.hypot(left.x - eye.x, left.z - eye.z) - Math.hypot(right.x - eye.x, right.z - eye.z))
    for (const item of street.souls) {
      if (!within(item.x, item.z, NEAR) || standing.people + standing.far >= 52) continue
      const close = standing.people < 13 && Math.hypot(item.x - eye.x, item.z - eye.z) < CLOSE
      const crowd = close ? people : crowdFar
      crowd.put(close ? standing.people++ : standing.far++, item.x, item.y, item.z, item.yaw, item.size, 0, 0, item.pose, item.wear, item.seed, item.top, item.bottom)
    }
    for (const item of street.beasts) {
      if (!within(item.x, item.z, NEAR)) continue
      if (item.kind === 'dog') dogs.put(standing.dogs++, item.x, item.y, item.z, item.yaw, item.size * bulk(item.seed), 0, 0, item.pose, 0, item.seed)
      else cats.put(standing.cats++, item.x, item.y, item.z, item.yaw, item.size, 0, 0, item.pose, 0, item.seed, item.tint)
    }
    for (const item of street.lines) if (within(item.x, item.z, FAR)) washes.put(standing.washes++, item.x, item.y, item.z, item.yaw, 1, 0, 0, 0, 0, item.seed, item.tint, item.cloth)
  }

  const sync = (next: Land, height: HeightAt, ink: Ink, game: Pick<GameDisplayState, 'roadOwners' | 'buildings' | 'players'>, homes: Home[], trees: Array<{ x: number; z: number; size: number }>) => {
    land = next
    heightAt = height
    ploughers = []
    flocks = []
    const roll = seeded(`${land.seed}/life`)
    street = layStreet(land, heightAt, game, homes, trees)
    walkers = street.movers.map((mover) => ({ ...mover, track: lay(mover.route, mover.span), cycle: (Math.PI * 2) / (1.44 * mover.size) }))
    drivers = street.vans.map((van) => ({ track: lay(van.route), metres: van.start + lately * van.pace, pace: van.pace, rate: van.pace, shy: false }))
    blocks = bake(street.stills, street.wires)
    shown = []
    furniture.reserve(blocks.reduce((sum, block) => sum + block.aSlot.length, 0))
    seen.x = 1e9
    for (const plot of land.plots) if (plot.terrain === 'grain') ploughers.push({ x: plot.x, z: plot.z, along: roll() * 300, pace: 1.7 + roll() * 0.6, ring: 43 + roll() * 3, trailer: roll() < 0.6 })
    const signs: Sign[] = []
    const moored: Stand[] = []
    land.coves.forEach((cove, index) => {
      const facing = cove.oz > 0.5
      const far = facing ? 50 : 78
      const beside = facing ? (cove.ox >= 0 ? -41 : 41) : 0
      const x = cove.x + cove.ox * far - cove.oz * beside
      const z = cove.z + cove.oz * far + cove.ox * beside
      const yaw = Math.PI / 2 * (index % 2 ? 1 : -1) + (roll() - 0.5) * 0.24
      const seed = Math.min(0.99, roll())
      moored.push({ x, y: 0, z, yaw, pose: 4, seed, size: 1.4, cloth: [0.86, 0.85, 0.80] })
      signs.push({ x, y: 0, z, yaw: yaw - Math.PI / 2 * (index % 2 ? 1 : -1), width: 4.4 * 1.4, height: 4.4 * 1.4, cell: RATE_CELL[cove.resource ?? 'any'], swell: 1.7, shift: [index % 2 ? 0.51 : -0.51, 4.6 * 1.4, 1.17], seed })
      for (let small = 0; small < (cove.quay ? 3 : 1); small += 1) {
        const off = cove.quay ? [-0.9, 0.7, -0.15][small] : roll() < 0.5 ? -1 : 1
        const far = cove.quay ? [34, 46, 52][small] : 54 + roll() * 8
        moored.push({ x: cove.x + cove.ox * far - cove.oz * off * 13, y: 0, z: cove.z + cove.oz * far + cove.ox * off * 13, yaw: roll() * 6.28, pose: 4, seed: roll(), size: 0.72 })
      }
      flocks.push({ x, z, r: 16 + roll() * 16, y: 22 + roll() * 14, phase: roll() * 6, pace: 0.14 + roll() * 0.08 })
      flocks.push({ x: cove.x, z: cove.z, r: 20 + roll() * 20, y: 40 + roll() * 12, phase: roll() * 6, pace: -0.12 - roll() * 0.06 })
    })
    boats.fill(moored)
    return signs
  }

  const travel = (now: number, focus: Focus | undefined, calm: boolean) => {
    let folk = standing.people
    let distant = standing.far
    const dress = (at: Place, size: number, beat: number, stride: number, pose: number, wear: number, seed: number, top: Rgb, bottom: Rgb) => {
      const close = folk < 18 && Math.hypot(at.x - eye.x, at.z - eye.z) < CLOSE
      const crowd = close ? people : crowdFar
      crowd.put(close ? folk++ : distant++, at.x, at.y, at.z, at.yaw, size, beat, stride, pose, wear, seed, top, bottom)
    }
    let pups = standing.dogs
    let wheels = 0
    let carts = 0
    let loads = 0
    const clock = calm ? 0 : now
    for (const walker of walkers) {
      const metres = walker.start + clock * walker.pace
      let off = walker.off
      on(walker.track, metres, off, here)
      if (focus && Math.hypot(here.x - focus.x, here.z - focus.z) > NEAR) continue
      for (let index = 0; index < drivers.length; index += 1) if (Math.hypot(here.x - vanAt[index].x, here.z - vanAt[index].z) < 6) off = 1.7
      if ((focus?.d ?? 1e9) < 34) {
        const gap = Math.hypot(here.x - eye.x, here.z - eye.z)
        const t = Math.min(1, Math.max(0, (11 - gap) / 7))
        off += (1.95 * (Math.sign(off) || 1) - off) * t * t * (3 - 2 * t)
      }
      if (off !== walker.off) on(walker.track, metres, off, here)
      const go = calm ? 0 : 1
      const kind = walker.kind
      if (kind === 'cycle' && !calm) {
        dress(here, walker.size, metres, 1, POSE.cycle, walker.wear & ~models.WEAR.dress, walker.seed, walker.top, walker.bottom)
        bikes.put(wheels++, here.x, here.y, here.z, here.yaw, walker.size, metres, 1, 0, 0, walker.seed, walker.paint)
        continue
      }
      const carried = CARRIED.has(kind)
      dress(here, walker.size, metres * walker.cycle, go, carried ? POSE.stand : POSE.push, walker.wear, walker.seed, walker.top, walker.bottom)
      const c = Math.cos(here.yaw)
      const s = Math.sin(here.yaw)
      if (kind === 'pram' || kind === 'barrow') {
        const x = here.x + s * 0.95 * walker.size
        const z = here.z + c * 0.95 * walker.size
        const y = heightAt(x, z)
        if (kind === 'pram') prams.put(carts++, x, y, z, here.yaw, 1, metres, go, 0, 0, walker.seed, walker.paint)
        else barrows.put(loads++, x, y, z, here.yaw, 1, metres, go, 0, 0, walker.seed, walker.paint)
      } else if (kind === 'wheel' || kind === 'cycle') {
        const x = here.x - c * 0.46 + s * 0.1
        const z = here.z + s * 0.46 + c * 0.1
        bikes.put(wheels++, x, here.y, z, here.yaw, 0.95, metres, 0, 0, 0, walker.seed, walker.paint)
      } else if (kind === 'dog' || kind === 'child') {
        on(walker.track, metres + 1.3, off - 0.35 * Math.sign(off), beside)
        dogs.put(pups++, beside.x, beside.y, beside.z, beside.yaw, bulk(walker.seed), metres * (Math.PI * 2) / 0.52, go, 0, 0, walker.seed)
      }
    }
    people.show(folk)
    crowdFar.show(distant)
    dogs.show(pups)
    bikes.show(wheels)
    prams.show(carts)
    barrows.show(loads)
  }

  const step = (now: number, near: boolean, focus?: Focus, calm = false, bound?: Focus) => {
    if (!land) return
    things.calm(calm)
    look(focus)
    if (near !== seen.near || seen.x === 1e9 || (focus && (Math.hypot(focus.x - seen.x, focus.z - seen.z) > 14 || Math.hypot(eye.x - seenEye.x, eye.z - seenEye.z) > 6))) refocus(focus, near)
    const clock = calm ? 0 : now
    const dt = calm ? 0 : Math.min(0.1, Math.max(0, now - lately))
    lately = now
    const landing = bound && (bound.d ?? 1e9) < 34 && (focus?.d ?? 0) > 34 ? bound : undefined
    for (let index = 0; index < drivers.length; index += 1) {
      const driver = drivers[index]
      const last = vanAt[index]
      for (let hop = 0; landing && hop < 12 && Math.hypot(landing.x - last.x, landing.z - last.z) < 52; hop += 1) {
        driver.metres += driver.track.length / 6
        on(driver.track, driver.metres, 0.2, last)
      }
      const dx = eye.x - last.x
      const dz = eye.z - last.z
      const gap = Math.hypot(dx, dz)
      const coming = dx * Math.sin(last.yaw) + dz * Math.cos(last.yaw) > -3
      const afoot = (focus?.d ?? 1e9) < 34
      driver.shy = afoot && coming && gap < (driver.shy ? 40 : 24)
      const wish = driver.shy ? (gap < 12 ? -11 : gap < 34 ? -3.2 : 0) : afoot && coming && gap < 46 ? 0 : driver.pace
      driver.rate += (wish - driver.rate) * (1 - Math.exp(-dt * 2.6))
      driver.metres += driver.rate * dt
      const at = on(driver.track, driver.metres, 0.2, vanAt[index])
      vans.put(index, at.x, at.y + 0.02, at.z, at.yaw, 1, 0, 0, 0, 0, 0.5, vanTint)
    }
    vans.show(drivers.length)
    if (near) travel(now, focus, calm)
    else {
      people.show(0)
      crowdFar.show(0)
      dogs.show(0)
      bikes.show(0)
      prams.show(0)
      barrows.show(0)
    }
    cats.show(near ? standing.cats : 0)
    washes.show(near ? standing.washes : 0)
    let pulls = 0
    let carts = 0
    for (const item of ploughers) {
      const along = item.along + clock * item.pace
      const side = item.ring
      const lap = ((along % (side * 6)) + side * 6) % (side * 6)
      const corner = Math.floor(lap / side)
      const t = lap / side - corner
      const from = (corner * Math.PI) / 3 + Math.PI / 6
      const to = ((corner + 1) * Math.PI) / 3 + Math.PI / 6
      const ax = item.x + Math.cos(from) * side
      const az = item.z + Math.sin(from) * side
      const bx = item.x + Math.cos(to) * side
      const bz = item.z + Math.sin(to) * side
      const x = ax + (bx - ax) * t
      const z = az + (bz - az) * t
      const yaw = Math.atan2(bx - ax, bz - az) - Math.max(0, t - 0.9) * 10 * (Math.PI / 3)
      const y = heightAt(x, z)
      tractors.put(pulls++, x, y, z, yaw, 1, 0, 0, 0, 0, 0.5)
      if (item.trailer) trailers.put(carts++, x, y, z, yaw, 1, 0, 0, 0, 0, 0.5, trailerTint)
    }
    tractors.show(pulls)
    trailers.show(carts)
    let birds = 0
    for (const flock of flocks) for (let bird = 0; bird < 2; bird += 1) {
      const angle = flock.phase + clock * flock.pace + bird * 0.42
      gulls.put(birds++, flock.x + Math.cos(angle) * flock.r, flock.y + Math.sin(clock * 0.4 + bird + flock.phase) * 3, flock.z + Math.sin(angle) * flock.r, -angle + (flock.pace > 0 ? 0 : Math.PI), 1, 0, 0, 0, 0, (flock.phase / 6 + bird * 0.3) % 1)
    }
    gulls.show(birds)
  }
  return { sync, step }
}

export const gateSigns = (land: Land, heightAt: HeightAt, gates: Array<{ x: number; z: number; yaw: number; number?: number; seed: number }>): Sign[] => gates.filter((gate) => gate.number).map((gate) => ({
  x: gate.x, y: heightAt(gate.x, gate.z), z: gate.z, yaw: gate.yaw, width: 1.25, height: 1.25, cell: 4 + gate.number!, swell: 0, shift: [0, 1.15, 0.1], seed: gate.seed,
}))

export const fieldFlags = (land: Land, heightAt: HeightAt): Sign[] => land.plots.filter((plot) => plot.tile.number).flatMap((plot) => {
  const at = { x: plot.x, y: heightAt(plot.x, plot.z - 16), z: plot.z - 16, yaw: 0, swell: -1, seed: 0 }
  const tall = plot.terrain === 'lumber' ? 19 : 8
  return [{ ...at, width: 1, height: tall, cell: 17, shift: [0, tall / 2, 0] }, { ...at, width: 3.6, height: 3.6, cell: 4 + plot.tile.number!, shift: [0, tall, 0] }] as Sign[]
})

export { METRES }
