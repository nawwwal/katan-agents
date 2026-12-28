import type { GameDisplayState } from '../game/types'
import { clearance } from './corners'
import { FOOTPRINT, type HeightAt, type Home } from './homes'
import { lanePoint, seeded, vertexPoint, type Land } from './land'
import { layLanes, type Lane } from './lanes'
import { WEAR } from './things'

type Rgb = [number, number, number]

export const STILLS = ['van', 'car', 'bins', 'postbox', 'board', 'pole', 'bench', 'tubs', 'stall', 'crates', 'bike', 'picnic', 'cone', 'trestle', 'pram', 'barrow'] as const
export type StillKind = (typeof STILLS)[number]
export const POSE = { stand: 0, work: 1, wave: 2, cycle: 5, push: 6, sit: 7, chat: 8, lean: 9 } as const

export type Still = { kind: StillKind; x: number; y: number; z: number; yaw: number; size: number; tint: Rgb }
export type Soul = { x: number; y: number; z: number; yaw: number; size: number; pose: number; wear: number; top: Rgb; bottom: Rgb; seed: number }
export type Beast = { kind: 'dog' | 'cat'; x: number; y: number; z: number; yaw: number; size: number; pose: number; seed: number; tint: Rgb }
export type Line = { x: number; y: number; z: number; yaw: number; seed: number; tint: Rgb; cloth: Rgb }
export type MoverKind = 'walk' | 'dog' | 'child' | 'cycle' | 'pram' | 'barrow' | 'wheel'
export type Mover = { kind: MoverKind; route: string[]; start: number; pace: number; off: number; size: number; wear: number; top: Rgb; bottom: Rgb; paint: Rgb; seed: number }
export type Wire = [number, number, number, number, number, number]
export type Street = { stills: Still[]; souls: Soul[]; beasts: Beast[]; lines: Line[]; movers: Mover[]; wires: Wire[]; vans: Array<{ route: string[]; start: number; pace: number }> }
export type Size = 'hamlet' | 'street' | 'town'

const TOPS: Rgb[] = [[0.80, 0.79, 0.75], [0.045, 0.09, 0.24], [0.52, 0.09, 0.06], [0.05, 0.24, 0.20], [0.24, 0.42, 0.62], [0.42, 0.14, 0.24], [0.66, 0.30, 0.20], [0.16, 0.18, 0.20]]
const COATS: Rgb[] = [[0.70, 0.40, 0.03], [0.04, 0.10, 0.24], [0.55, 0.06, 0.04], [0.03, 0.22, 0.24], [0.16, 0.24, 0.10]]
const LEGS: Rgb[] = [[0.060, 0.12, 0.27], [0.12, 0.22, 0.40], [0.36, 0.28, 0.17], [0.035, 0.040, 0.055], [0.20, 0.20, 0.19]]
const PAINT: Rgb[] = [[0.03, 0.20, 0.16], [0.46, 0.05, 0.035], [0.05, 0.14, 0.36], [0.60, 0.62, 0.64]]
const CARS: Rgb[] = [[0.10, 0.28, 0.34], [0.48, 0.05, 0.04], [0.72, 0.73, 0.72], [0.035, 0.06, 0.12], [0.22, 0.34, 0.22]]
const AWNINGS: Rgb[] = [[0.06, 0.20, 0.14], [0.48, 0.06, 0.04], [0.05, 0.13, 0.32]]
const BLOOMS: Rgb[] = [[0.66, 0.04, 0.03], [0.14, 0.22, 0.72], [0.80, 0.30, 0.40], [0.50, 0.20, 0.58], [0.86, 0.85, 0.80]]
const CATS: Rgb[] = [[0.035, 0.032, 0.032], [0.50, 0.24, 0.07], [0.22, 0.20, 0.18], [0.70, 0.68, 0.63]]
const CREAM: Rgb = [0.80, 0.74, 0.58]
const PLAIN: Rgb = [0.8, 0.8, 0.76]

const REACH: Record<StillKind, [along: number, across: number]> = {
  van: [2.4, 0.95], car: [2.0, 0.9], bins: [0.75, 0.42], postbox: [0.32, 0.32], board: [0.8, 0.2], pole: [0.2, 0.2], bench: [0.9, 0.34],
  tubs: [0.55, 0.3], stall: [1.15, 0.5], crates: [0.62, 0.3], bike: [0.9, 0.25], picnic: [0.8, 0.75], cone: [0.18, 0.18], trestle: [0.8, 0.28], pram: [0.6, 0.3], barrow: [0.75, 0.35],
}

type Roll = () => number
const pick = <T,>(roll: Roll, list: readonly T[]) => list[Math.floor(roll() * list.length)]
const shuffled = <T,>(roll: Roll, list: readonly T[]) => {
  const out = [...list]
  for (let index = out.length - 1; index > 0; index -= 1) {
    const other = Math.floor(roll() * (index + 1))
    ;[out[index], out[other]] = [out[other], out[index]]
  }
  return out
}

export const doorLane = (land: Land, roads: GameDisplayState['roadOwners'], vertexId: string) => {
  const board = land.board
  const pivot = vertexPoint(board, vertexId)
  return board.vertices[vertexId].edges.map((edgeId) => {
    const start = vertexPoint(board, board.edges[edgeId].vertices[0])
    const forward = Math.hypot(start.x - pivot.x, start.z - pivot.z) < 1
    const near = lanePoint(board, edgeId, forward ? 7 / 72 : 1 - 7 / 72)
    const far = lanePoint(board, edgeId, forward ? 23 / 72 : 1 - 23 / 72)
    return { edgeId, forward, score: (roads[edgeId] ? 2 : 0) + Math.cos(Math.atan2(far.x - near.x, far.z - near.z)) }
  }).sort((left, right) => right.score - left.score)[0]
}

export const sizeAt = (game: Pick<GameDisplayState, 'buildings'>, homes: Home[], vertexId: string): Size => game.buildings[vertexId].type === 'city'
  ? 'town'
  : homes.filter((home) => home.vertexId === vertexId).length >= 3 ? 'street' : 'hamlet'

type Scene = 'chat' | 'walkies' | 'bench' | 'stall' | 'bins' | 'gardener' | 'biker' | 'post' | 'board' | 'family' | 'van' | 'car' | 'builders' | 'picnic' | 'washing'

const DOORSTEP: Record<Size, Scene[]> = {
  hamlet: ['walkies', 'gardener', 'chat', 'biker', 'family'],
  street: ['chat', 'bench', 'stall', 'walkies', 'biker', 'family', 'gardener'],
  town: ['stall', 'board', 'post', 'bench', 'chat', 'family', 'biker'],
}

export const layStreet = (land: Land, heightAt: HeightAt, game: Pick<GameDisplayState, 'roadOwners' | 'buildings' | 'players'>, homes: Home[]): Street => {
  const street: Street = { stills: [], souls: [], beasts: [], lines: [], movers: [], wires: [], vans: [] }
  const board = land.board
  const lanes = new Map(layLanes(land).map((lane) => [lane.edgeId, lane]))
  const taken: Array<{ x: number; z: number; r: number }> = []
  const room = (x: number, z: number, r: number) => taken.every((spot) => Math.hypot(spot.x - x, spot.z - z) > spot.r + r)

  const ground = (x: number, z: number) => heightAt(x, z)
  const sound = (x: number, z: number, pad: number) => ground(x, z) > 11 && clearance(homes, x, z) > pad

  const soul = (roll: Roll, x: number, z: number, yaw: number, pose: number, extra = 0, size = 0.95 + roll() * 0.09, top?: Rgb, lift = 0) => {
    const style = roll()
    const child = (extra & WEAR.child) !== 0
    let wear = WEAR.folk | extra
    let shirt = top ?? pick(roll, TOPS)
    if (!(extra & (WEAR.work | WEAR.apron))) {
      if (style < 0.32 && pose !== POSE.sit) { wear |= WEAR.coat; shirt = top ?? pick(roll, COATS) }
      else if (style < 0.50) wear |= WEAR.bib
    }
    if (roll() < 0.46) wear |= WEAR.hair
    else if (!(wear & WEAR.work) && roll() < 0.3) wear |= WEAR.cap
    street.souls.push({ x, y: ground(x, z) + lift, z, yaw, size: child ? 0.64 + roll() * 0.08 : size, pose, wear, top: shirt, bottom: pick(roll, LEGS), seed: roll() })
  }
  const beast = (roll: Roll, kind: Beast['kind'], x: number, z: number, yaw: number, pose = 0, lift = 0) =>
    street.beasts.push({ kind, x, y: ground(x, z) + lift, z, yaw, size: 0.94 + roll() * 0.14, pose, seed: roll(), tint: pick(roll, CATS) })

  const tangent = (lane: Lane, along: number) => lane.at(Math.min(lane.length - 1, Math.max(0, along)), 0).yaw

  const gated = (lane: Lane, side: 1 | -1, along: number, half: number) => {
    const info = lane.sides.find((item) => item.side === side)!
    return Math.abs(along - info.gate) < 2.3 + half
  }

  const stage = (roll: Roll, lane: Lane, forward: boolean, along0: number, side: 1 | -1) => {
    const dir = forward ? 1 : -1
    const along = forward ? along0 : lane.length - along0
    const frame = (da: number, dd: number) => {
      const s = Math.min(lane.length - 1.2, Math.max(0.2, along + dir * da))
      const point = lane.at(s, side * (1.85 + dd))
      const way = point.yaw
      return { x: point.x, z: point.z, along: way, camera: way + (forward ? 0 : Math.PI), away: way + (forward ? Math.PI : 0), inward: way + (side * Math.PI) / 2, outward: way - (side * Math.PI) / 2 }
    }
    const put = (kind: StillKind, da: number, dd: number, turn: 'along' | 'inward' | 'camera', tint: Rgb = PLAIN, jitter = 0.12) => {
      const at = frame(da, dd)
      street.stills.push({ kind, x: at.x, y: ground(at.x, at.z), z: at.z, yaw: at[turn] + (roll() - 0.5) * jitter, size: 1, tint })
      return at
    }
    return { dir, along, frame, put }
  }

  const act = (scene: Scene, roll: Roll, lane: Lane, forward: boolean, along0: number, side: 1 | -1) => {
    const long = scene === 'van' || scene === 'car' ? 3 : scene === 'builders' ? 2.6 : scene === 'stall' || scene === 'bench' || scene === 'picnic' ? 1.8 : 1.3
    const { dir, along, frame, put } = stage(roll, lane, forward, along0, side)
    const origin = frame(0, 0)
    if (along < 2 || along > lane.length - 2) return false
    if (gated(lane, side, along, long * 0.6)) return false
    if (!room(origin.x, origin.z, long)) return false
    for (const da of [-long * 0.8, 0, long * 0.8]) {
      const point = frame(da, scene === 'van' || scene === 'car' || scene === 'picnic' ? 0.2 : 0.45)
      if (!sound(point.x, point.z, 0.35)) return false
    }
    taken.push({ x: origin.x, z: origin.z, r: long })
    if (scene === 'chat') {
      const a = frame(-0.55, 0.3)
      const b = frame(0.55, 0.45)
      soul(roll, a.x, a.z, (dir > 0 ? a.along : a.along + Math.PI) + side * dir * 0.35, POSE.chat)
      soul(roll, b.x, b.z, (dir > 0 ? b.along + Math.PI : b.along) - side * dir * 0.35, roll() < 0.5 ? POSE.chat : POSE.stand)
      if (roll() < 0.4) { const d = frame(1.35, 0.05); beast(roll, 'dog', d.x, d.z, d.outward, POSE.sit) }
    } else if (scene === 'walkies') {
      const a = frame(0, 0.2)
      soul(roll, a.x, a.z, a.inward + side * 0.5, roll() < 0.3 ? POSE.wave : POSE.stand)
      const d = frame(0.75, -0.05)
      beast(roll, 'dog', d.x, d.z, d.camera + side * 0.3, roll() < 0.6 ? POSE.sit : POSE.stand)
      put('tubs', -1.0, 0.45, 'inward', pick(roll, BLOOMS))
    } else if (scene === 'bench') {
      const at = put('bench', -0.2, 0.42, 'inward', PLAIN, 0.05)
      const seat = frame(-0.65, 0.34)
      soul(roll, seat.x, seat.z, at.inward, POSE.sit)
      if (roll() < 0.55) { const other = frame(0.3, 0.34); soul(roll, other.x, other.z, at.inward, POSE.sit) }
      put('tubs', 1.25, 0.45, 'along', pick(roll, BLOOMS))
      if (roll() < 0.5) { const d = frame(-1.35, -0.05); beast(roll, 'dog', d.x, d.z, d.inward, POSE.sit) }
    } else if (scene === 'stall') {
      put('stall', 0, 0.40, 'inward', pick(roll, AWNINGS), 0.04)
      const keeper = frame(1.5, 0.1)
      soul(roll, keeper.x, keeper.z, keeper.inward + side * 0.4, POSE.chat, WEAR.apron)
      const buyer = frame(-0.15, -0.55)
      soul(roll, buyer.x, buyer.z, buyer.outward, POSE.stand)
      put('crates', -1.6, 0.4, 'inward', PLAIN, 0.5)
    } else if (scene === 'bins') {
      const at = put('bins', 0, 0.45, 'inward')
      const top = frame(0.36, 0.45)
      beast(roll, 'cat', top.x, top.z, at.camera + side * 0.6, 0, 1.07)
      const a = frame(-1.2, 0.3)
      if (roll() < 0.5) soul(roll, a.x, a.z, a.camera, POSE.stand)
    } else if (scene === 'gardener') {
      const a = frame(0, 0.35)
      soul(roll, a.x, a.z, a.outward, POSE.work, roll() < 0.5 ? WEAR.cap : 0)
      put('barrow', 1.15, 0.25, 'along', pick(roll, AWNINGS), 0.4)
      put('tubs', -1.1, 0.45, 'inward', pick(roll, BLOOMS))
    } else if (scene === 'biker') {
      put('bike', 0.2, 0.5, 'along', pick(roll, PAINT), 0.06)
      const a = frame(-0.9, 0.2)
      soul(roll, a.x, a.z, a.camera + side * (roll() - 0.5), roll() < 0.4 ? POSE.wave : POSE.stand)
    } else if (scene === 'post') {
      const at = put('postbox', 0, 0.45, 'inward')
      const a = frame(0.1, -0.2)
      soul(roll, a.x, a.z, at.outward, POSE.lean)
      if (roll() < 0.5) { const d = frame(-0.8, -0.1); beast(roll, 'dog', d.x, d.z, d.camera, POSE.sit) }
    } else if (scene === 'board') {
      put('board', 0, 0.55, 'inward', PLAIN, 0.03)
      const a = frame(-0.45, -0.3)
      soul(roll, a.x, a.z, a.outward + 0.2, POSE.stand)
      if (roll() < 0.7) { const b = frame(0.5, -0.15); soul(roll, b.x, b.z, b.outward - 0.35, POSE.chat) }
    } else if (scene === 'family') {
      const a = frame(-0.3, 0.35)
      soul(roll, a.x, a.z, a.inward + side * 0.4, POSE.stand)
      const c = frame(0.4, 0.1)
      soul(roll, c.x, c.z, c.camera, roll() < 0.7 ? POSE.wave : POSE.stand, WEAR.child)
      const d = frame(1.2, 0.0)
      beast(roll, 'dog', d.x, d.z, d.away, POSE.stand)
    } else if (scene === 'van') {
      put('van', 0, 0.15, 'along', CREAM, 0.03)
      const a = frame(3.0, 0.1)
      soul(roll, a.x, a.z, a.away, POSE.push)
      put('crates', 3.7, 0.35, 'along', PLAIN, 0.6)
    } else if (scene === 'car') {
      put('car', 0, 0.15, 'along', pick(roll, CARS), 0.03)
    } else if (scene === 'picnic') {
      put('picnic', 0, 0.2, 'along', PLAIN, 0.08)
      for (const off of [-0.66, 0.66]) {
        const seat = frame((roll() - 0.5) * 0.7, 0.2 + off)
        soul(roll, seat.x, seat.z, off > 0 ? seat.inward : seat.outward, POSE.sit)
      }
    } else if (scene === 'builders') {
      put('trestle', 1.6, 0.15, 'inward', PLAIN, 0.2)
      for (const [da, dd] of [[2.6, -0.45], [0.6, -0.5], [-0.8, -0.4]]) put('cone', da, dd, 'along', PLAIN, 3)
      const a = frame(0.2, 0.25)
      soul(roll, a.x, a.z, a.camera, POSE.stand, WEAR.work)
      const b = frame(-1.3, 0.4)
      soul(roll, b.x, b.z, b.outward, POSE.work, WEAR.work)
      put('barrow', -2.2, 0.3, 'along', [0.04, 0.16, 0.10], 0.4)
      put('crates', 2.7, 0.4, 'along', PLAIN, 0.6)
    } else if (scene === 'washing') {
      const point = frame(0, 3.4)
      if (!sound(point.x, point.z, 2.6)) return false
      street.lines.push({ x: point.x, y: ground(point.x, point.z), z: point.z, yaw: point.along + Math.PI / 2, seed: roll(), tint: pick(roll, TOPS), cloth: [0.84, 0.83, 0.78] })
      const a = frame(0.6, 0.45)
      soul(roll, a.x, a.z, a.outward, POSE.work)
    }
    return true
  }

  const gatepost = (roll: Roll, lane: Lane, side: 1 | -1) => {
    const info = lane.sides.find((item) => item.side === side)!
    if (info.verge === 'cliff' || info.verge === 'heather') return
    const hinge = lane.at(info.gate, 3.5 * side)
    if (clearance(homes, hinge.x, hinge.z) <= 2) return
    const along = hinge.yaw + Math.PI / 2
    const reach = roll() < 0.5 ? -1.75 : 1.75
    const x = hinge.x + Math.cos(along) * reach
    const z = hinge.z - Math.sin(along) * reach
    if (clearance(homes, x, z) <= 1) return
    street.beasts.push({ kind: 'cat', x, y: ground(hinge.x, hinge.z) + 1.44, z, yaw: hinge.yaw + (side * Math.PI) / 2 + (roll() - 0.5) * 0.8, size: 1, pose: 0, seed: roll(), tint: pick(roll, CATS) })
  }

  const attempt = (scene: Scene, roll: Roll, lane: Lane, forward: boolean, along: number, side: 1 | -1) => {
    for (const shift of [0, 1.6, -1.6, 3.2]) for (const hand of [side, -side as 1 | -1]) if (act(scene, roll, lane, forward, along + shift, hand)) return true
    return false
  }

  for (const vertexId of Object.keys(game.buildings)) {
    const door = doorLane(land, game.roadOwners, vertexId)
    const eye = lanePoint(board, door.edgeId, door.forward ? 22 / 72 : 1 - 22 / 72)
    taken.push({ x: eye.x, z: eye.z, r: 3.6 })
  }

  for (const vertexId of Object.keys(game.buildings)) {
    const roll = seeded(`${land.seed}/street/door/${vertexId}`)
    const size = sizeAt(game, homes, vertexId)
    const door = doorLane(land, game.roadOwners, vertexId)
    const lane = lanes.get(door.edgeId)!
    const scenes = shuffled(roll, DOORSTEP[size])
    const first: 1 | -1 = roll() < 0.5 ? 1 : -1
    const second = -first as 1 | -1
    const slots: Array<[number, 1 | -1]> = size === 'town' ? [[15, first], [11.5, second], [8, first], [4.5, second], [31, second]] : size === 'street' ? [[15, first], [9, second], [3.5, first], [31, second]] : [[15, first], [9, second], [3, first]]
    let next = 0
    for (const [along, side] of slots) {
      for (let tries = 0; tries < scenes.length; tries += 1) {
        const scene = scenes[(next + tries) % scenes.length]
        if (attempt(scene, roll, lane, door.forward, along + (roll() - 0.5) * 1.2, side)) { next += tries + 1; break }
      }
    }
    gatepost(roll, lane, first)

    const pivot = vertexPoint(board, vertexId)
    const dx = lanePoint(board, door.edgeId, door.forward ? 10 / 72 : 1 - 10 / 72).x - pivot.x
    const dz = lanePoint(board, door.edgeId, door.forward ? 10 / 72 : 1 - 10 / 72).z - pivot.z
    const outward = Math.atan2(dx, dz)
    const square = size === 'town' ? 5 : size === 'street' ? 2 : 1
    for (let group = 0; group < square; group += 1) for (let tries = 0; tries < 12; tries += 1) {
      const angle = group === 0 ? outward + Math.PI + (roll() - 0.5) * 1.6 : roll() * Math.PI * 2
      const far = 3.4 + roll() * (size === 'town' ? 6 : 3.5)
      const x = pivot.x + Math.sin(angle) * far
      const z = pivot.z + Math.cos(angle) * far
      if (!sound(x, z, 1.8) || !room(x, z, 1.5)) continue
      taken.push({ x, z, r: 1.5 })
      if (size === 'town' && group === 1) {
        street.stills.push({ kind: 'picnic', x, y: ground(x, z), z, yaw: angle, size: 1, tint: PLAIN })
        for (const off of [-0.66, 0.66]) soul(roll, x + Math.sin(angle) * off, z + Math.cos(angle) * off, off > 0 ? angle + Math.PI : angle, POSE.sit)
      } else if (size === 'town' && group === 2) {
        street.stills.push({ kind: 'bench', x, y: ground(x, z), z, yaw: angle + Math.PI, size: 1, tint: PLAIN })
        soul(roll, x + Math.cos(angle) * 0.4, z - Math.sin(angle) * 0.4, angle + Math.PI, POSE.sit)
      } else {
        const turn = roll() * Math.PI * 2
        for (const end of [-0.55, 0.55]) soul(roll, x + Math.sin(turn) * end, z + Math.cos(turn) * end, end > 0 ? turn + Math.PI : turn, POSE.chat)
      }
      break
    }
  }

  for (const home of homes) {
    if (home.kind === 'church') continue
    const roll = seeded(`${land.seed}/street/garden/${home.vertexId}/${home.x.toFixed(1)}`)
    if (roll() > 0.14) continue
    const lx = (roll() - 0.5) * FOOTPRINT[home.kind].length * 0.7
    const lz = -FOOTPRINT[home.kind].width / 2 - 2.6
    const x = home.x + lx * Math.cos(home.yaw) + lz * Math.sin(home.yaw)
    const z = home.z - lx * Math.sin(home.yaw) + lz * Math.cos(home.yaw)
    if (!sound(x, z, 1) || !room(x, z, 0.8)) continue
    taken.push({ x, z, r: 0.8 })
    soul(roll, x, z, roll() * Math.PI * 2, roll() < 0.6 ? POSE.work : POSE.stand, 0)
  }

  const owned = Object.keys(game.roadOwners)
  const touching = (vertexId: string) => board.vertices[vertexId].edges.filter((id) => game.roadOwners[id])
  const joined = (from: string) => {
    const route = [from]
    for (let guard = 0; guard < 4; guard += 1) {
      const tail = board.edges[route[route.length - 1]]
      const used = new Set(route.slice(0, -1).flatMap((id) => board.edges[id].vertices))
      const step = owned.find((id) => !route.includes(id) && board.edges[id].vertices.some((vertex) => tail.vertices.includes(vertex) && !used.has(vertex)) && !board.edges[id].vertices.some((vertex) => used.has(vertex)))
      if (!step) break
      route.push(step)
    }
    return route
  }

  owned.forEach((edgeId) => {
    const lane = lanes.get(edgeId)!
    const roll = seeded(`${land.seed}/street/lane/${edgeId}`)
    const [from, to] = board.edges[edgeId].vertices
    const open = (vertexId: string) => !game.buildings[vertexId] && touching(vertexId).length === 1
    if (open(to)) attempt('builders', roll, lane, false, 6, roll() < 0.5 ? 1 : -1)
    else if (open(from)) attempt('builders', roll, lane, true, 6, roll() < 0.5 ? 1 : -1)

    const mix = shuffled<Scene>(roll, ['walkies', 'chat', 'biker', 'gardener', 'bins', 'family', 'car', 'bench', 'washing', 'van'])
    let next = 0
    for (const spot of [24, 48]) {
      const along = spot + (roll() - 0.5) * 8
      const side: 1 | -1 = roll() < 0.5 ? 1 : -1
      for (let tries = 0; tries < 4; tries += 1) {
        const scene = mix[next % mix.length]
        next += 1
        if (attempt(scene, roll, lane, roll() < 0.5, along, side)) break
      }
    }
    if (roll() < 0.6) gatepost(roll, lane, roll() < 0.5 ? 1 : -1)

    const line: 1 | -1 = roll() < 0.5 ? 1 : -1
    let last: { x: number; y: number; z: number; yaw: number } | undefined
    for (let along = 10 + roll() * 6; along < lane.length - 6; along += 21) {
      const point = lane.at(along, 4.3 * line)
      if (gated(lane, line, along, 0) || !sound(point.x, point.z, 1.2) || !room(point.x, point.z, 0.4)) { last = undefined; continue }
      const here = { x: point.x, y: ground(point.x, point.z), z: point.z, yaw: tangent(lane, along) }
      street.stills.push({ kind: 'pole', ...here, size: 1, tint: PLAIN })
      if (last) for (const arm of [-0.48, 0.48]) street.wires.push([
        last.x + Math.cos(last.yaw) * arm, last.y + 7.24, last.z - Math.sin(last.yaw) * arm,
        here.x + Math.cos(here.yaw) * arm, here.y + 7.24, here.z - Math.sin(here.yaw) * arm,
      ])
      last = here
    }
  })

  const roll = seeded(`${land.seed}/street/movers`)
  const kinds = shuffled<MoverKind>(roll, ['walk', 'dog', 'cycle', 'pram', 'child', 'wheel', 'barrow', 'walk', 'dog'])
  owned.forEach((edgeId, index) => {
    const own = seeded(`${land.seed}/street/mover/${edgeId}`)
    if (index % 3 === 2) return
    const route = joined(edgeId)
    const kind = kinds[index % kinds.length]
    const pace = kind === 'cycle' ? 3.6 + own() : kind === 'child' ? 1.7 + own() * 0.4 : kind === 'barrow' ? 0.9 : 1.05 + own() * 0.35
    const work = kind === 'barrow' ? WEAR.work : 0
    let wear: number = WEAR.folk | work
    if (!work && own() < 0.35) wear |= WEAR.coat
    else if (!work && own() < 0.3) wear |= WEAR.bib
    if (own() < 0.5) wear |= WEAR.hair
    if (kind === 'child') wear = (wear & ~WEAR.coat) | WEAR.child
    street.movers.push({
      kind, route, start: own() * 144, pace, off: kind === 'cycle' ? 0.55 : 0.78, size: kind === 'child' ? 0.68 : 0.95 + own() * 0.08, wear,
      top: pick(own, wear & WEAR.coat ? COATS : TOPS), bottom: pick(own, LEGS), paint: pick(own, PAINT), seed: own(),
    })
  })
  const longest = owned.map(joined).sort((left, right) => right.length - left.length)
  if (longest.length) street.vans.push({ route: longest[0], start: 14, pace: 4.4 })

  return street
}
