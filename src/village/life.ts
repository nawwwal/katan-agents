import type { GameDisplayState } from '../game/types'
import { clearance } from './corners'
import { FOOTPRINT, type HeightAt, type Home } from './homes'
import type { Ink } from './ink'
import { edgePoints, lanePoint, METRES, seeded, vertexPoint, type Land } from './land'
import { RATE_CELL, type Sign } from './signs'
import type { Stand, Things } from './things'
import * as models from './things'

type Rgb = [number, number, number]

const SHIRTS: Rgb[] = [[0.80, 0.79, 0.75], [0.10, 0.20, 0.34], [0.72, 0.50, 0.16], [0.52, 0.12, 0.09], [0.18, 0.34, 0.28], [0.62, 0.66, 0.70], [0.36, 0.20, 0.30]]
const TROUSERS: Rgb[] = [[0.10, 0.16, 0.28], [0.17, 0.25, 0.40], [0.40, 0.33, 0.22], [0.08, 0.085, 0.10], [0.44, 0.42, 0.38]]
const FRAMES: Rgb[] = [[0.05, 0.22, 0.18], [0.50, 0.08, 0.05], [0.10, 0.24, 0.44]]

type Walker = { route: string[]; along: number; side: number; pace: number; size: number; shirt: Rgb; trousers: Rgb; seed: number; bike: boolean; dog: boolean }
type Driver = { route: string[]; along: number; pace: number }
type Plougher = { x: number; z: number; along: number; pace: number; ring: number; trailer: boolean }

export type Life = ReturnType<typeof createLife>

export const createLife = (things: Things) => {
  const people = things.crowd(models.person(), 140)
  const dogs = things.crowd(models.dog(), 12)
  const bikes = things.crowd(models.bicycle(), 24)
  const vans = things.crowd(models.van(), 4, 1.5)
  const tractors = things.crowd(models.tractor(), 12, 1.5)
  const trailers = things.crowd(models.trailer(), 12, 1.5)
  const boats = things.crowd(models.boat(), 24, 1.7)
  const gulls = things.crowd(models.gull(), 26, 1.2, false)
  let land: Land | undefined
  let heightAt: HeightAt = () => 20
  let standing: Stand[] = []
  let walkers: Walker[] = []
  let drivers: Driver[] = []
  let ploughers: Plougher[] = []
  let flocks: Array<{ x: number; z: number; r: number; y: number; phase: number; pace: number }> = []

  const on = (route: string[], metres: number, off: number) => {
    const board = land!.board
    const spans = route.map((id) => edgePoints(board, id).length)
    const total = spans.reduce((sum, value) => sum + value, 0)
    const lap = ((metres % (total * 2)) + total * 2) % (total * 2)
    const back = lap > total
    let rest = Math.min(total - 0.01, back ? total * 2 - lap : lap)
    let index = 0
    while (index < spans.length - 1 && rest > spans[index]) { rest -= spans[index]; index += 1 }
    const edge = board.edges[route[index]]
    const flip = route.length > 1 ? (index < route.length - 1 ? board.edges[route[index + 1]].vertices.includes(edge.vertices[0]) : board.edges[route[index - 1]].vertices.includes(edge.vertices[1])) : false
    const t = Math.min(0.999, Math.max(0.001, rest / spans[index]))
    const at = lanePoint(board, route[index], flip ? 1 - t : t)
    const next = lanePoint(board, route[index], flip ? 1 - t - 0.01 : t + 0.01)
    const span = Math.hypot(next.x - at.x, next.z - at.z) || 1
    const dx = ((next.x - at.x) / span) * (back ? -1 : 1)
    const dz = ((next.z - at.z) / span) * (back ? -1 : 1)
    const near = Math.min(rest, total - rest)
    const ease = Math.min(1, near / 5)
    return { x: at.x - dz * off * ease, z: at.z + dx * off * ease, yaw: Math.atan2(dx, dz), turn: ease }
  }

  const sync = (next: Land, height: HeightAt, ink: Ink, game: Pick<GameDisplayState, 'roadOwners' | 'buildings' | 'players'>, homes: Home[]) => {
    land = next
    heightAt = height
    standing = []
    walkers = []
    drivers = []
    ploughers = []
    flocks = []
    const board = land.board
    const roll = seeded(`${land.seed}/life`)
    const pick = <T,>(list: T[]) => list[Math.floor(roll() * list.length)]
    const owned = Object.keys(game.roadOwners)
    const joined = (from: string) => {
      const route = [from]
      for (let guard = 0; guard < 5; guard += 1) {
        const tail = board.edges[route[route.length - 1]]
        const used = new Set(route.flatMap((id) => (id === route[route.length - 1] ? [] : board.edges[id].vertices)))
        const step = owned.find((id) => !route.includes(id) && board.edges[id].vertices.some((vertex) => tail.vertices.includes(vertex) && !used.has(vertex)) && !board.edges[id].vertices.some((vertex) => used.has(vertex)))
        if (!step) break
        route.push(step)
      }
      return route
    }
    owned.forEach((edgeId, index) => {
      const route = joined(edgeId)
      const count = index % 2 ? 1 : 2
      for (let slot = 0; slot < count; slot += 1) {
        const child = slot === 1
        walkers.push({ route: child ? [edgeId] : route, along: roll() * 90, side: child ? 0.8 : 1.5, pace: child ? 2.3 : 1.15 + roll() * 0.4, size: child ? 0.68 : 0.96 + roll() * 0.1, shirt: pick(SHIRTS), trousers: pick(TROUSERS), seed: roll(), bike: !child && roll() < 0.4, dog: child })
      }
    })
    const longest = owned.map(joined).sort((left, right) => right.length - left.length)[0]
    if (longest) drivers.push({ route: longest, along: 14, pace: 4.4 })

    for (const home of homes) {
      const print = FOOTPRINT[home.kind]
      const c = Math.cos(home.yaw)
      const s = Math.sin(home.yaw)
      const spot = (lx: number, lz: number) => ({ x: home.x + lx * c + lz * s, z: home.z - lx * s + lz * c })
      if (home.kind === 'church' || roll() < 0.32) continue
      const chore = roll()
      const lx = (roll() - 0.5) * print.length * 0.7
      const { x, z } = spot(lx, chore < 0.6 ? print.width / 2 + 1.5 : -print.width / 2 - 3)
      if (clearance(homes, x, z) < 0.5 || heightAt(x, z) < 11) continue
      standing.push({ x, y: Math.max(heightAt(x, z), home.y - 0.5), z, yaw: home.yaw + (chore < 0.4 ? Math.PI : roll() * 6.28), size: 0.94 + roll() * 0.12, tint: pick(SHIRTS), cloth: pick(TROUSERS), pose: chore < 0.5 ? 1 : chore > 0.9 ? 2 : 0, seed: roll() })
    }
    for (const [vertexId, building] of Object.entries(game.buildings)) {
      const { x, z } = vertexPoint(board, vertexId)
      const pairs = building.type === 'city' ? 4 : 1
      for (let pair = 0; pair < pairs; pair += 1) {
        const angle = roll() * 6.28
        const far = 2 + roll() * 5
        const cx = x + Math.cos(angle) * far
        const cz = z + Math.sin(angle) * far
        if (clearance(homes, cx, cz) < 1.2) continue
        const turn = roll() * 6.28
        for (const side of [-1, 1]) {
          const px = cx + Math.sin(turn) * side * 0.5
          const pz = cz + Math.cos(turn) * side * 0.5
          standing.push({ x: px, y: heightAt(px, pz), z: pz, yaw: side > 0 ? turn + Math.PI : turn, size: 0.94 + roll() * 0.12, tint: pick(SHIRTS), cloth: pick(TROUSERS), pose: 0, seed: roll() })
        }
      }
    }
    for (const plot of land.plots) if (plot.terrain === 'grain') ploughers.push({ x: plot.x, z: plot.z, along: roll() * 300, pace: 1.7 + roll() * 0.6, ring: 43 + roll() * 3, trailer: roll() < 0.6 })
    const signs: Sign[] = []
    const moored: Stand[] = []
    land.coves.forEach((cove, index) => {
      const x = cove.x + cove.ox * 84
      const z = cove.z + cove.oz * 84
      const yaw = Math.PI / 2 * (index % 2 ? 1 : -1) + (roll() - 0.5) * 0.24
      const seed = Math.min(0.99, roll())
      moored.push({ x, y: 0, z, yaw, pose: 4, seed, size: 1.5, cloth: [0.86, 0.85, 0.80] })
      signs.push({ x, y: 0, z, yaw: yaw - Math.PI / 2 * (index % 2 ? 1 : -1), width: 4.4 * 1.5, height: 4.4 * 1.5, cell: RATE_CELL[cove.resource ?? 'any'], swell: 1.7, shift: [index % 2 ? 0.55 : -0.55, 4.6 * 1.5, 1.25], seed })
      for (let small = 0; small < 1; small += 1) {
        const off = roll() < 0.5 ? -1 : 1
        const far = 54 + roll() * 8
        moored.push({ x: cove.x + cove.ox * far - cove.oz * off * 13, y: 0, z: cove.z + cove.oz * far + cove.ox * off * 13, yaw: roll() * 6.28, pose: 4, seed: roll(), size: 0.72 })
      }
      flocks.push({ x, z, r: 16 + roll() * 16, y: 22 + roll() * 14, phase: roll() * 6, pace: 0.14 + roll() * 0.08 })
      flocks.push({ x: cove.x, z: cove.z, r: 20 + roll() * 20, y: 40 + roll() * 12, phase: roll() * 6, pace: -0.12 - roll() * 0.06 })
    })
    boats.fill(moored)
    return signs
  }

  const step = (now: number, near: boolean) => {
    if (!land) return
    const crowd = standing.slice()
    const wheels: Stand[] = []
    const pets: Stand[] = []
    for (const walker of walkers) {
      const metres = walker.along + now * walker.pace
      const at = on(walker.route, metres, walker.side)
      const y = heightAt(at.x, at.z)
      crowd.push({ x: at.x, y, z: at.z, yaw: at.yaw, size: walker.size, tint: walker.shirt, cloth: walker.trousers, seed: walker.seed, beat: (metres * 4.4) / walker.size, stride: 1 })
      if (walker.bike) {
        const bx = at.x + Math.cos(at.yaw) * 0.55
        const bz = at.z - Math.sin(at.yaw) * 0.55
        wheels.push({ x: bx, y: heightAt(bx, bz), z: bz, yaw: at.yaw, tint: FRAMES[Math.floor(walker.seed * 3)] })
      }
      if (walker.dog) {
        const pet = on(walker.route, metres + 1.7, walker.side - 1)
        pets.push({ x: pet.x, y: heightAt(pet.x, pet.z), z: pet.z, yaw: pet.yaw, beat: metres * 7, stride: 1, seed: walker.seed })
      }
    }
    people.fill(near ? crowd : [])
    bikes.fill(near ? wheels : [])
    dogs.fill(near ? pets : [])
    vans.fill(drivers.map((driver) => {
      const at = on(driver.route, driver.along + now * driver.pace, 1.05)
      return { x: at.x, y: heightAt(at.x, at.z) + 0.02, z: at.z, yaw: at.yaw, tint: [0.80, 0.76, 0.66] }
    }))
    const pulls: Stand[] = []
    const carts: Stand[] = []
    for (const item of ploughers) {
      const along = item.along + now * item.pace
      const side = item.ring
      const lap = ((along % (side * 6)) + side * 6) % (side * 6)
      const corner = Math.floor(lap / side)
      const t = lap / side - corner
      const at = (index: number) => { const angle = (index * Math.PI) / 3 + Math.PI / 6; return { x: item.x + Math.cos(angle) * side, z: item.z + Math.sin(angle) * side } }
      const a = at(corner)
      const b = at(corner + 1)
      const x = a.x + (b.x - a.x) * t
      const z = a.z + (b.z - a.z) * t
      const heading = Math.atan2(b.x - a.x, b.z - a.z)
      const bend = Math.max(0, t - 0.9) * 10
      const yaw = heading - bend * (Math.PI / 3)
      pulls.push({ x, y: heightAt(x, z), z, yaw })
      if (item.trailer) carts.push({ x, y: heightAt(x, z), z, yaw, tint: [0.72, 0.52, 0.16] })
    }
    tractors.fill(pulls)
    trailers.fill(carts)
    gulls.fill(flocks.flatMap((flock) => [0, 1].map((bird): Stand => {
      const angle = flock.phase + now * flock.pace + bird * 0.42
      return { x: flock.x + Math.cos(angle) * flock.r, y: flock.y + Math.sin(now * 0.4 + bird + flock.phase) * 3, z: flock.z + Math.sin(angle) * flock.r, yaw: -angle + (flock.pace > 0 ? 0 : Math.PI), seed: Math.min(0.99, (flock.phase / 6 + bird * 0.3) % 1) }
    })))
  }
  return { sync, step }
}

export const gateSigns = (land: Land, heightAt: HeightAt, gates: Array<{ x: number; z: number; yaw: number; number?: number; seed: number }>): Sign[] => gates.filter((gate) => gate.number).map((gate) => ({
  x: gate.x, y: heightAt(gate.x, gate.z), z: gate.z, yaw: gate.yaw, width: 1.25, height: 1.25, cell: 4 + gate.number!, swell: 0, shift: [0, 1.15, 0.1], seed: gate.seed,
}))

export { METRES }
