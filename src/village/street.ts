import type { GameDisplayState } from '../game/types'
import { clearance } from './corners'
import { FOOTPRINT, type HeightAt, type Home } from './homes'
import { lanePoint, seeded, vertexPoint, type Land } from './land'
import { layLanes, type Lane } from './lanes'
import { WEAR } from './things'

type Rgb = [number, number, number]

export const STILLS = ['van', 'car', 'ev', 'bins', 'postbox', 'parcel', 'defib', 'shelter', 'fingerpost', 'scooter', 'trampoline', 'paddling', 'rotary', 'solar', 'board', 'pole', 'bench', 'tubs', 'stall', 'crates', 'bike', 'picnic', 'cone', 'trestle', 'pram', 'barrow'] as const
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

const TOPS: Rgb[] = [[0.62, 0.57, 0.46], [0.045, 0.075, 0.17], [0.17, 0.24, 0.15], [0.38, 0.12, 0.06], [0.07, 0.075, 0.085], [0.14, 0.24, 0.38], [0.76, 0.75, 0.70], [0.14, 0.15, 0.06], [0.22, 0.05, 0.08], [0.33, 0.34, 0.34]]
const BRIGHT: Rgb[] = [[0.72, 0.42, 0.02], [0.62, 0.06, 0.04], [0.04, 0.17, 0.55], [0.72, 0.28, 0.34]]
const LEGS: Rgb[] = [[0.045, 0.085, 0.20], [0.12, 0.21, 0.36], [0.45, 0.37, 0.23], [0.20, 0.18, 0.09], [0.030, 0.032, 0.040], [0.16, 0.16, 0.16]]
const PAINT: Rgb[] = [[0.03, 0.20, 0.16], [0.46, 0.05, 0.035], [0.05, 0.14, 0.36], [0.60, 0.62, 0.64]]
const CARS: Rgb[] = [[0.10, 0.28, 0.34], [0.48, 0.05, 0.04], [0.50, 0.52, 0.54], [0.035, 0.06, 0.12], [0.22, 0.34, 0.22], [0.80, 0.81, 0.80], [0.030, 0.032, 0.036], [0.05, 0.17, 0.42]]
const WHEELIES: Rgb[] = [[0.035, 0.13, 0.06], [0.04, 0.09, 0.30], [0.14, 0.075, 0.035], [0.10, 0.04, 0.16], [0.20, 0.22, 0.23]]
const TOYS: Rgb[] = [[0.05, 0.30, 0.62], [0.68, 0.08, 0.20], [0.20, 0.45, 0.08], [0.78, 0.36, 0.03]]
const VAN: Rgb = [0.80, 0.81, 0.82]
const TRACK = 1.7
const AWNINGS: Rgb[] = [[0.06, 0.20, 0.14], [0.48, 0.06, 0.04], [0.05, 0.13, 0.32]]
const BLOOMS: Rgb[] = [[0.66, 0.04, 0.03], [0.14, 0.22, 0.72], [0.80, 0.30, 0.40], [0.50, 0.20, 0.58], [0.86, 0.85, 0.80]]
const CATS: Rgb[] = [[0.035, 0.032, 0.032], [0.50, 0.24, 0.07], [0.22, 0.20, 0.18], [0.70, 0.68, 0.63]]
const PLAIN: Rgb = [0.8, 0.8, 0.76]

type Roll = () => number
const pick = <T,>(roll: Roll, list: readonly T[]) => list[Math.floor(roll() * list.length)]
const top = (roll: Roll) => pick(roll, roll() < 0.12 ? BRIGHT : TOPS)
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

type Scene = 'chat' | 'walkies' | 'bench' | 'stall' | 'bins' | 'gardener' | 'biker' | 'board' | 'family' | 'builders' | 'washing'

const DOORSTEP: Record<Size, Scene[]> = {
  hamlet: ['walkies', 'gardener', 'chat', 'biker', 'family', 'bins'],
  street: ['chat', 'bench', 'walkies', 'biker', 'family', 'gardener', 'bins'],
  town: ['board', 'bench', 'chat', 'family', 'biker', 'walkies', 'stall'],
}

export const layStreet = (land: Land, heightAt: HeightAt, game: Pick<GameDisplayState, 'roadOwners' | 'buildings' | 'players'>, homes: Home[]): Street => {
  const street: Street = { stills: [], souls: [], beasts: [], lines: [], movers: [], wires: [], vans: [] }
  const board = land.board
  const lanes = new Map(layLanes(land).map((lane) => [lane.edgeId, lane]))
  const taken: Array<{ x: number; z: number; r: number }> = []
  const room = (x: number, z: number, r: number) => taken.every((spot) => Math.hypot(spot.x - x, spot.z - z) > spot.r + r)

  const ground = (x: number, z: number) => heightAt(x, z)
  const sound = (x: number, z: number, pad: number) => ground(x, z) > 11 && clearance(homes, x, z) > pad

  const soul = (roll: Roll, x: number, z: number, yaw: number, pose: number, extra = 0, size = 0.95 + roll() * 0.09, shirt = top(roll), lift = 0) => {
    const style = roll()
    const child = (extra & WEAR.child) !== 0
    let wear = WEAR.folk | extra
    if (!(extra & (WEAR.work | WEAR.apron))) {
      if (style < 0.36) wear |= WEAR.jacket
      else if (style < 0.50 && !child) wear |= WEAR.dress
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
      const point = lane.at(s, side * Math.max(TRACK + 0.25, 2.35 + dd * 0.7))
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
    const long = scene === 'builders' ? 2.6 : scene === 'stall' || scene === 'bench' ? 1.8 : 1.3
    const { dir, along, frame, put } = stage(roll, lane, forward, along0, side)
    const origin = frame(0, 0)
    if (along < 2 || along > lane.length - 2) return false
    if (gated(lane, side, along, long * 0.6)) return false
    if (!room(origin.x, origin.z, long)) return false
    for (const da of [-long * 0.8, 0, long * 0.8]) {
      const point = frame(da, 0.45)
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
      const at = put('bins', 0, 0.45, 'inward', pick(roll, WHEELIES))
      const top = frame(0.36, 0.45)
      beast(roll, 'cat', top.x, top.z, at.camera + side * 0.6, 0, 1.07)
      const a = frame(-1.2, 0.3)
      if (roll() < 0.5) soul(roll, a.x, a.z, a.camera, POSE.stand)
    } else if (scene === 'gardener') {
      const a = frame(0, 0.35)
      soul(roll, a.x, a.z, a.outward, POSE.work, roll() < 0.5 ? WEAR.cap : 0)
      if (roll() < 0.2) put('barrow', 1.15, 0.25, 'along', pick(roll, AWNINGS), 0.4)
      else put('tubs', 1.15, 0.45, 'inward', pick(roll, BLOOMS))
      put('tubs', -1.1, 0.45, 'inward', pick(roll, BLOOMS))
    } else if (scene === 'biker') {
      put('bike', 0.2, 0.5, 'along', pick(roll, PAINT), 0.06)
      const a = frame(-0.9, 0.2)
      soul(roll, a.x, a.z, a.camera + side * (roll() - 0.5), roll() < 0.4 ? POSE.wave : POSE.stand)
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
    } else if (scene === 'builders') {
      put('trestle', 1.6, 0.15, 'inward', PLAIN, 0.2)
      for (const [da, dd] of [[2.6, -0.45], [0.6, -0.5], [-0.8, -0.4]]) put('cone', da, dd, 'along', PLAIN, 3)
      const a = frame(0.2, 0.25)
      soul(roll, a.x, a.z, a.camera, POSE.stand, WEAR.work)
      const b = frame(-1.3, 0.4)
      soul(roll, b.x, b.z, b.outward, POSE.work, WEAR.work)
      if (roll() < 0.3) put('barrow', -2.2, 0.3, 'along', [0.04, 0.16, 0.10], 0.4)
      put('crates', 2.7, 0.4, 'along', PLAIN, 0.6)
    } else if (scene === 'washing') {
      const point = frame(0, 3.4)
      if (!sound(point.x, point.z, 2.6)) return false
      street.lines.push({ x: point.x, y: ground(point.x, point.z), z: point.z, yaw: point.along + Math.PI / 2, seed: roll(), tint: top(roll), cloth: [0.84, 0.83, 0.78] })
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

  const route: Array<{ x: number; z: number }> = []
  for (const lane of lanes.values()) for (let along = 0; along <= lane.length; along += 1.2) route.push(lane.at(along, 0))
  const clear = (x: number, z: number) => route.reduce((least, point) => Math.min(least, Math.hypot(point.x - x, point.z - z)), 1e9)

  const free = (x: number, z: number, r: number, verge: number) => sound(x, z, r * 0.7) && clear(x, z) > verge && room(x, z, r) && Math.abs(ground(x + r, z) - ground(x - r, z)) < r * 0.45 && Math.abs(ground(x, z + r) - ground(x, z - r)) < r * 0.45

  const place = (roll: Roll, cx: number, cz: number, near: number, far: number, r: number, verge: number) => {
    for (let tries = 0; tries < 40; tries += 1) {
      const angle = roll() * Math.PI * 2
      const reach = near + roll() * (far - near)
      const x = cx + Math.sin(angle) * reach
      const z = cz + Math.cos(angle) * reach
      if (!free(x, z, r, verge)) continue
      taken.push({ x, z, r })
      return { x, z, angle }
    }
  }

  const drop = (roll: Roll, kind: StillKind, spot: { x: number; z: number } | undefined, yaw: number, tint: Rgb = PLAIN) => {
    if (spot) street.stills.push({ kind, x: spot.x, y: ground(spot.x, spot.z), z: spot.z, yaw: yaw + (roll() - 0.5) * 0.3, size: 1, tint })
    return spot
  }

  const facing = (x: number, z: number) => {
    let best = route[0]
    for (const point of route) if (Math.hypot(point.x - x, point.z - z) < Math.hypot(best.x - x, best.z - z)) best = point
    return Math.atan2(best.x - x, best.z - z)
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
  const offset = Math.floor(seeded(`${land.seed}/street/deck`)() * 6)

  const park = (roll: Roll, kind: 'car' | 'van' | 'ev', cx: number, cz: number) => {
    const tint = kind === 'van' ? VAN : pick(roll, CARS)
    for (const edgeId of shuffled(roll, owned)) {
      const lane = lanes.get(edgeId)!
      for (const side of shuffled(roll, lane.sides)) {
        if (side.verge === 'wall' || side.verge === 'fence' || side.verge === 'cliff') continue
        for (let along = 12; along < lane.length - 12; along += 4) {
          const point = lane.at(along, side.side * (TRACK + 1.3))
          if (Math.hypot(point.x - cx, point.z - cz) > 42 || Math.abs(along - side.gate) < 4) continue
          const ends = [lane.at(along - 2.4, side.side * (TRACK + 1.3)), lane.at(along + 2.4, side.side * (TRACK + 1.3))]
          if (![point, ...ends].every((end) => sound(end.x, end.z, 0.8) && room(end.x, end.z, 1.1) && clear(end.x, end.z) > TRACK + 1.15)) continue
          for (const end of [point, ...ends]) taken.push({ x: end.x, z: end.z, r: 1.1 })
          drop(roll, kind, point, Math.atan2(ends[1].x - ends[0].x, ends[1].z - ends[0].z) + (roll() < 0.5 ? Math.PI : 0), tint)
          return
        }
      }
    }
    const spot = place(roll, cx, cz, 7, 26, 2.4, TRACK + 2.7)
    if (spot) drop(roll, kind, spot, facing(spot.x, spot.z) + (roll() < 0.5 ? Math.PI : 0), tint)
  }

  Object.keys(game.buildings).forEach((vertexId, index) => {
    const roll = seeded(`${land.seed}/street/modern/${vertexId}`)
    const size = sizeAt(game, homes, vertexId)
    const pivot = vertexPoint(board, vertexId)
    const turn = index + offset
    const fleet = (['car', 'ev', 'van'] as const)
    park(roll, fleet[turn % 3], pivot.x, pivot.z)
    if (size !== 'hamlet') park(roll, fleet[(turn + 1) % 3], pivot.x, pivot.z)

    const civic = (['postbox', 'parcel', 'defib'] as const)[turn % 3]
    const stand = place(roll, pivot.x, pivot.z, 3, 14, 0.9, TRACK + 0.85)
    if (stand) drop(roll, civic, stand, facing(stand.x, stand.z), civic === 'parcel' ? pick(roll, TOYS) : PLAIN)
    const bins = place(roll, pivot.x, pivot.z, 4, 16, 0.8, TRACK + 0.9)
    if (bins) drop(roll, 'bins', bins, facing(bins.x, bins.z), pick(roll, WHEELIES))
    if (turn % 2 === 0) {
      const sign = place(roll, pivot.x, pivot.z, 2.5, 9, 0.5, TRACK + 0.5)
      if (sign) drop(roll, 'fingerpost', sign, roll() * Math.PI * 2)
    } else {
      const shelter = place(roll, pivot.x, pivot.z, 4, 18, 1.9, TRACK + 1.9)
      if (shelter) {
        const yaw = facing(shelter.x, shelter.z)
        street.stills.push({ kind: 'shelter', x: shelter.x, y: ground(shelter.x, shelter.z), z: shelter.z, yaw, size: 1, tint: PLAIN })
        soul(roll, shelter.x + Math.cos(yaw) * 0.5 - Math.sin(yaw) * 0.3, shelter.z - Math.sin(yaw) * 0.5 - Math.cos(yaw) * 0.3, yaw, POSE.sit)
        soul(roll, shelter.x - Math.cos(yaw) * 0.6 + Math.sin(yaw) * 0.2, shelter.z + Math.sin(yaw) * 0.6 + Math.cos(yaw) * 0.2, yaw + 1.1, POSE.stand)
      }
    }

    const garden = (['trampoline', 'rotary', 'paddling'] as const)[turn % 3]
    const yard = place(roll, pivot.x, pivot.z, 8, 24, garden === 'paddling' ? 1.0 : 1.5, TRACK + 2.2)
    if (yard) {
      drop(roll, garden, yard, roll() * Math.PI * 2, pick(roll, TOYS))
      const reach = garden === 'paddling' ? 1.3 : 1.7
      const angle = roll() * Math.PI * 2
      const x = yard.x + Math.sin(angle) * reach
      const z = yard.z + Math.cos(angle) * reach
      if (sound(x, z, 0.4)) soul(roll, x, z, angle + Math.PI, garden === 'rotary' ? POSE.work : POSE.stand, garden === 'rotary' ? 0 : WEAR.child)
    }
    const toy = place(roll, pivot.x, pivot.z, 3, 14, 0.4, TRACK + 0.45)
    if (toy) drop(roll, 'scooter', toy, roll() * Math.PI * 2, pick(roll, TOYS))
    for (let row = 0; row < 1 + (turn % 2); row += 1) {
      const lights = place(roll, pivot.x, pivot.z, 5, 20, 1.3, TRACK + 0.6)
      if (lights) drop(roll, 'solar', lights, facing(lights.x, lights.z))
    }
  })

  for (const home of homes) {
    if (home.kind === 'church') continue
    const roll = seeded(`${land.seed}/street/porch/${home.vertexId}/${home.x.toFixed(1)}`)
    if (roll() > 0.3) continue
    const lz = FOOTPRINT[home.kind].width / 2 + 0.8
    const x = home.x + lz * Math.sin(home.yaw)
    const z = home.z + lz * Math.cos(home.yaw)
    if (!sound(x, z, 0.2) || clear(x, z) < TRACK + 0.5 || !room(x, z, 0.8)) continue
    taken.push({ x, z, r: 0.9 })
    soul(roll, x, z, home.yaw + 0.3, POSE.chat)
    if (roll() < 0.7) {
      const bx = x + Math.cos(home.yaw) * 0.8 + Math.sin(home.yaw) * 0.5
      const bz = z - Math.sin(home.yaw) * 0.8 + Math.cos(home.yaw) * 0.5
      if (clear(bx, bz) > TRACK + 0.35) soul(roll, bx, bz, home.yaw - Math.PI + 0.8, POSE.chat)
    }
  }

  for (const edgeId of owned) {
    const lane = lanes.get(edgeId)!
    const roll = seeded(`${land.seed}/street/gate/${edgeId}`)
    const side = pick(roll, lane.sides)
    if (side.verge === 'cliff' || roll() > 0.55) continue
    const centre = lane.at(side.gate, side.side * (TRACK + 0.9))
    if (!sound(centre.x, centre.z, 0.3) || !room(centre.x, centre.z, 1)) continue
    taken.push({ x: centre.x, z: centre.z, r: 1.3 })
    for (const end of [-0.5, 0.55]) {
      const point = lane.at(side.gate + end, side.side * (TRACK + 0.9 + end * 0.3))
      soul(roll, point.x, point.z, point.yaw + (end > 0 ? Math.PI : 0) + end * 0.5, POSE.chat)
    }
    if (roll() < 0.4) { const point = lane.at(side.gate + 1.4, side.side * (TRACK + 0.7)); beast(roll, 'dog', point.x, point.z, point.yaw + Math.PI, POSE.sit) }
  }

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

    const mix = shuffled<Scene>(roll, ['walkies', 'biker', 'gardener', 'bins', 'family', 'bench', 'washing'])
    let next = 0
    for (const spot of [24 + Math.floor(roll() * 2) * 24]) {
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
  const kinds = shuffled<MoverKind>(roll, ['walk', 'dog', 'cycle', 'pram', 'child', 'wheel', 'walk', 'walk', 'dog'])
  owned.forEach((edgeId, index) => {
    const own = seeded(`${land.seed}/street/mover/${edgeId}`)
    if (index % 3 === 2) return
    const route = joined(edgeId)
    const kind = kinds[index % kinds.length]
    const pace = kind === 'cycle' ? 3.6 + own() : kind === 'child' ? 1.7 + own() * 0.4 : 1.05 + own() * 0.35
    let wear: number = WEAR.folk
    if (own() < 0.4) wear |= WEAR.jacket
    else if (kind !== 'child' && kind !== 'cycle' && own() < 0.2) wear |= WEAR.dress
    if (own() < 0.5) wear |= WEAR.hair
    if (kind === 'child') wear |= WEAR.child
    street.movers.push({
      kind, route, start: own() * 144, pace, off: kind === 'cycle' ? 0.55 : 0.78, size: kind === 'child' ? 0.68 : 0.95 + own() * 0.08, wear,
      top: top(own), bottom: pick(own, LEGS), paint: pick(own, PAINT), seed: own(),
    })
  })
  const paths = Object.keys(board.edges).filter((id) => !game.roadOwners[id] && board.edges[id].vertices.some((vertex) => game.buildings[vertex]))
  for (const edgeId of shuffled(roll, paths).slice(0, 4)) {
    const own = seeded(`${land.seed}/street/path/${edgeId}`)
    street.movers.push({ kind: 'dog', route: [edgeId], start: own() * 144, pace: 0.9 + own() * 0.3, off: 0.25, size: 0.95 + own() * 0.08, wear: WEAR.folk | WEAR.jacket | (own() < 0.5 ? WEAR.hair : WEAR.cap), top: top(own), bottom: pick(own, LEGS), paint: PLAIN, seed: own() })
  }
  const longest = owned.map(joined).sort((left, right) => right.length - left.length)
  if (longest.length) street.vans.push({ route: longest[0], start: 14, pace: 4.4 })

  return street
}
