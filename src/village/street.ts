import type { GameDisplayState } from '../game/types'
import { clearance, inView, landing } from './corners'
import { FOOTPRINT, type HeightAt, type Home } from './homes'
import { lanePoint, seeded, vertexPoint, type Land } from './land'
import { layLanes, type Lane } from './lanes'
import { WEAR } from './things'

type Rgb = [number, number, number]

export const STILLS = ['van', 'car', 'ev', 'bins', 'postbox', 'parcel', 'defib', 'shelter', 'fingerpost', 'scooter', 'trampoline', 'paddling', 'rotary', 'solar', 'board', 'pole', 'bench', 'tubs', 'stall', 'crates', 'bike', 'picnic', 'cone', 'trestle', 'pram', 'barrow', 'olive', 'can'] as const
export type StillKind = (typeof STILLS)[number]
export const POSE = { stand: 0, work: 1, wave: 2, cycle: 5, push: 6, sit: 7, chat: 8, lean: 9 } as const

export type Still = { kind: StillKind; x: number; y: number; z: number; yaw: number; size: number; tint: Rgb }
export type Soul = { x: number; y: number; z: number; yaw: number; size: number; pose: number; wear: number; top: Rgb; bottom: Rgb; seed: number }
export type Beast = { kind: 'dog' | 'cat'; x: number; y: number; z: number; yaw: number; size: number; pose: number; seed: number; tint: Rgb }
export type Line = { x: number; y: number; z: number; yaw: number; seed: number; tint: Rgb; cloth: Rgb }
export type MoverKind = 'walk' | 'dog' | 'child' | 'cycle' | 'pram' | 'barrow' | 'wheel'
export type Mover = { kind: MoverKind; route: string[]; start: number; pace: number; off: number; size: number; wear: number; top: Rgb; bottom: Rgb; paint: Rgb; seed: number; span?: [number, number] }
export type Wire = [number, number, number, number, number, number]
export type Street = { stills: Still[]; souls: Soul[]; beasts: Beast[]; lines: Line[]; movers: Mover[]; wires: Wire[]; vans: Array<{ route: string[]; start: number; pace: number }> }
export type Size = 'hamlet' | 'street' | 'town'

const TOPS: Rgb[] = [[0.80, 0.76, 0.66], [0.060, 0.115, 0.26], [0.27, 0.36, 0.22], [0.56, 0.20, 0.10], [0.82, 0.81, 0.77], [0.20, 0.36, 0.56], [0.84, 0.83, 0.79], [0.70, 0.47, 0.13], [0.62, 0.30, 0.24], [0.50, 0.58, 0.60]]
const BRIGHT: Rgb[] = [[0.72, 0.42, 0.02], [0.62, 0.06, 0.04], [0.04, 0.17, 0.55], [0.72, 0.28, 0.34]]
const LEGS: Rgb[] = [[0.070, 0.140, 0.31], [0.15, 0.27, 0.45], [0.54, 0.44, 0.28], [0.30, 0.27, 0.15], [0.10, 0.18, 0.34], [0.60, 0.55, 0.44]]
const PAINT: Rgb[] = [[0.03, 0.20, 0.16], [0.46, 0.05, 0.035], [0.05, 0.14, 0.36], [0.60, 0.62, 0.64]]
const CARS: Rgb[] = [[0.42, 0.44, 0.46], [0.74, 0.75, 0.74], [0.020, 0.085, 0.055], [0.085, 0.14, 0.21], [0.22, 0.018, 0.022], [0.055, 0.060, 0.068]]
const WHEELIES: Rgb[] = [[0.035, 0.13, 0.06], [0.04, 0.09, 0.30], [0.14, 0.075, 0.035], [0.10, 0.04, 0.16], [0.20, 0.22, 0.23]]
const TOYS: Rgb[] = [[0.07, 0.16, 0.26], [0.42, 0.07, 0.10], [0.14, 0.27, 0.11], [0.58, 0.30, 0.06]]
const VAN: Rgb = [0.72, 0.73, 0.74]
const INSIDE = 1.9
const BEYOND = 3.4
const SIZES: Record<StillKind, [number, number]> = {
  car: [0.98, 2.12], ev: [0.98, 2.12], van: [1.08, 2.46], shelter: [1.65, 0.75], bench: [0.86, 0.35], stall: [1.1, 0.5], picnic: [0.8, 0.8], board: [0.75, 0.15], tubs: [0.6, 0.3],
  bins: [0.7, 0.4], trestle: [0.8, 0.28], cone: [0.17, 0.17], barrow: [0.34, 0.6], bike: [0.25, 0.85], crates: [0.55, 0.25], postbox: [0.3, 0.3], parcel: [0.9, 0.33], defib: [0.23, 0.12],
  fingerpost: [0.1, 0.1], scooter: [0.18, 0.33], trampoline: [1.33, 1.33], paddling: [0.82, 0.82], rotary: [1.1, 1.1], solar: [1.26, 0.08], pole: [0.14, 0.14], pram: [0.3, 0.5], olive: [0.4, 0.4], can: [0.1, 0.1],
}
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

export const sizeAt = (game: Pick<GameDisplayState, 'buildings'>, homes: Home[], vertexId: string): Size => game.buildings[vertexId].type === 'city'
  ? 'town'
  : homes.filter((home) => home.vertexId === vertexId).length >= 3 ? 'street' : 'hamlet'

type Scene = 'chat' | 'walkies' | 'gardener' | 'biker' | 'family' | 'builders'

const DOORSTEP: Scene[] = ['walkies', 'gardener', 'chat', 'biker', 'family']

export const layStreet = (land: Land, heightAt: HeightAt, game: Pick<GameDisplayState, 'roadOwners' | 'buildings' | 'players'>, homes: Home[], trees: Array<{ x: number; z: number; size: number }> = []): Street => {
  const street: Street = { stills: [], souls: [], beasts: [], lines: [], movers: [], wires: [], vans: [] }
  const board = land.board
  const lanes = new Map(layLanes(land).map((lane) => [lane.edgeId, lane]))
  const taken: Array<{ x: number; z: number; r: number }> = trees.map((tree) => ({ x: tree.x, z: tree.z, r: 0.5 + tree.size * 1.5 }))
  const room = (x: number, z: number, r: number) => taken.every((spot) => Math.hypot(spot.x - x, spot.z - z) > spot.r + r)

  const ground = (x: number, z: number) => heightAt(x, z)
  const distances = (ids: string[]) => {
    const cells = new Map<string, Array<{ x: number; z: number }>>()
    for (const edgeId of ids) {
      const lane = lanes.get(edgeId)!
      for (let at = 0; at <= lane.length; at += 0.4) {
        const point = lane.at(at, 0)
        const key = `${Math.floor(point.x / 8)}/${Math.floor(point.z / 8)}`
        const cell = cells.get(key)
        if (cell) cell.push(point)
        else cells.set(key, [point])
      }
    }
    return (x: number, z: number) => {
      let least = 8
      const cx = Math.floor(x / 8)
      const cz = Math.floor(z / 8)
      for (let i = -1; i <= 1; i += 1) for (let j = -1; j <= 1; j += 1) for (const point of cells.get(`${cx + i}/${cz + j}`) ?? []) least = Math.min(least, Math.hypot(point.x - x, point.z - z))
      return least
    }
  }
  const owned = distances(Object.keys(game.roadOwners))
  const clear = distances(Object.keys(board.edges))

  const fits = (x: number, z: number, yaw: number, half: [number, number], beyond: boolean) => {
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    let near = 8
    let far = 0
    for (let i = -2; i <= 2; i += 1) for (let j = -4; j <= 4; j += 1) {
      const u = (i / 2) * half[0]
      const v = (j / 4) * half[1]
      const px = x + u * c + v * s
      const pz = z - u * s + v * c
      if (clearance(homes, px, pz) < 0.08) return false
      const d = owned(px, pz)
      near = Math.min(near, d)
      far = Math.max(far, d)
    }
    return near >= BEYOND || (!beyond && far <= INSIDE)
  }

  const counts = () => [street.stills.length, street.souls.length, street.beasts.length, street.lines.length, taken.length] as const
  const legal = (before: ReturnType<typeof counts>) =>
    street.stills.slice(before[0]).every((item) => fits(item.x, item.z, item.yaw, SIZES[item.kind], item.kind === 'car' || item.kind === 'ev' || item.kind === 'van'))
    && street.souls.slice(before[1]).every((item) => fits(item.x, item.z, item.yaw, [0.1, 0.1], false))
    && street.beasts.slice(before[2]).every((item) => item.y - ground(item.x, item.z) > 1.3 || fits(item.x, item.z, item.yaw, [0.1, 0.25], false))
    && street.lines.slice(before[3]).every((item) => fits(item.x, item.z, item.yaw, [2.7, 0.2], false))
  const keep = (make: () => void) => {
    const before = counts()
    make()
    if (legal(before)) return true
    street.stills.length = before[0]
    street.souls.length = before[1]
    street.beasts.length = before[2]
    street.lines.length = before[3]
    taken.length = before[4]
    return false
  }
  const sound = (x: number, z: number, pad: number) => ground(x, z) > 11 && clearance(homes, x, z) > pad

  const soul = (roll: Roll, x: number, z: number, yaw: number, pose: number, extra = 0, size = 0.95 + roll() * 0.09, shirt = top(roll), lift = 0) => {
    const style = roll()
    const child = (extra & WEAR.child) !== 0
    let wear = WEAR.folk | extra
    if (!(extra & (WEAR.work | WEAR.apron))) {
      if (style < 0.22) wear |= WEAR.jacket
      else if (style < 0.50 && !child) wear |= WEAR.dress
    }
    if (roll() < 0.46) wear |= WEAR.hair
    else if (!(wear & WEAR.work) && roll() < 0.12) wear |= WEAR.cap
    street.souls.push({ x, y: ground(x, z) + lift, z, yaw, size: child ? 0.64 + roll() * 0.08 : size, pose, wear, top: shirt, bottom: pick(roll, LEGS), seed: roll() })
  }
  const beast = (roll: Roll, kind: Beast['kind'], x: number, z: number, yaw: number, pose = 0, lift = 0) =>
    street.beasts.push({ kind, x, y: ground(x, z) + lift, z, yaw, size: 0.94 + roll() * 0.14, pose, seed: roll(), tint: pick(roll, CATS) })

  const tangent = (lane: Lane, along: number) => lane.at(Math.min(lane.length - 1, Math.max(0, along)), 0).yaw

  const gated = (lane: Lane, side: 1 | -1, along: number, half: number) => {
    const info = lane.sides.find((item) => item.side === side)!
    return Math.abs(along - info.gate) < 2.3 + half
  }

  const hedged = (lane: Lane, along: number) => {
    const [near, far] = board.edges[lane.edgeId].vertices.map((id) => (game.buildings[id] ? 9 : 5.5))
    return Boolean(game.roadOwners[lane.edgeId]) && along > near && along < lane.length - far
  }

  const stage = (roll: Roll, lane: Lane, forward: boolean, along0: number, side: 1 | -1) => {
    const dir = forward ? 1 : -1
    const along = forward ? along0 : lane.length - along0
    const frame = (da: number, dd: number) => {
      const s = Math.min(lane.length - 1.2, Math.max(0.2, along + dir * da))
      const point = lane.at(s, side * Math.max(1.45, Math.min(1.75, 1.6 + dd * 0.3)))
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
    const long = scene === 'builders' ? 2.6 : 1.3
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
    } else if (scene === 'gardener') {
      const a = frame(0, 0.35)
      soul(roll, a.x, a.z, a.outward, hedged(lane, along) ? POSE.work : POSE.stand)
    } else if (scene === 'biker') {
      put('bike', 0.2, 0.5, 'along', pick(roll, PAINT), 0.06)
      const a = frame(-0.9, 0.2)
      soul(roll, a.x, a.z, a.camera + side * (roll() - 0.5), roll() < 0.4 ? POSE.wave : POSE.stand)
    } else if (scene === 'family') {
      const a = frame(-0.3, 0.35)
      soul(roll, a.x, a.z, a.inward + side * 0.4, POSE.stand)
      const c = frame(0.4, 0.1)
      soul(roll, c.x, c.z, c.camera, roll() < 0.7 ? POSE.wave : POSE.stand, WEAR.child)
      const d = frame(1.2, 0.0)
      beast(roll, 'dog', d.x, d.z, d.away, POSE.stand)
    } else if (scene === 'builders') {
      put('trestle', 1.6, 0.2, 'inward', PLAIN, 0.1)
      for (const [da, dd] of [[2.6, -0.45], [0.6, -0.5], [-0.8, -0.4]]) put('cone', da, dd, 'along', PLAIN, 3)
      const a = frame(0.2, 0.25)
      soul(roll, a.x, a.z, a.camera, POSE.stand, WEAR.work)
      const b = frame(-1.3, 0.4)
      soul(roll, b.x, b.z, b.outward, POSE.work, WEAR.work)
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
    for (const shift of [0, 1.6, -1.6, 3.2]) for (const hand of [side, -side as 1 | -1]) {
      let placed = false
      if (keep(() => { placed = act(scene, roll, lane, forward, along + shift, hand) }) && placed) return true
    }
    return false
  }

  const views = Object.keys(game.buildings).map((vertexId) => landing(land, heightAt, game, vertexId))
  const seen = (x: number, z: number, open = 0.32, far = 70) => views.some((view) => inView(view, x, z, open, far, 1.2))

  const route: Array<{ x: number; z: number }> = []
  for (const lane of lanes.values()) for (let along = 0; along <= lane.length; along += 1.2) route.push(lane.at(along, 0))

  const free = (x: number, z: number, r: number, verge: number) => sound(x, z, r * 0.7) && clear(x, z) > verge && room(x, z, r) && Math.abs(ground(x + r, z) - ground(x - r, z)) < r * 0.45 && Math.abs(ground(x, z + r) - ground(x, z - r)) < r * 0.45

  const facing = (x: number, z: number) => {
    let best = route[0]
    for (const point of route) if (Math.hypot(point.x - x, point.z - z) < Math.hypot(best.x - x, best.z - z)) best = point
    return Math.atan2(best.x - x, best.z - z)
  }

  const place = (roll: Roll, cx: number, cz: number, near: number, far: number, r: number, verge: number, half: [number, number] = [r * 0.7, r * 0.7]) => {
    for (let tries = 0; tries < 60; tries += 1) {
      const angle = roll() * Math.PI * 2
      const reach = near + roll() * (far - near)
      const x = cx + Math.sin(angle) * reach
      const z = cz + Math.cos(angle) * reach
      if (!free(x, z, r, verge) || seen(x, z)) continue
      const yaw = facing(x, z)
      if (!fits(x, z, yaw, half, false)) continue
      taken.push({ x, z, r })
      return { x, z, angle, yaw }
    }
  }

  const walled = (roll: Roll, cx: number, cz: number, half: [number, number]) => {
    for (const home of shuffled(roll, homes.filter((item) => item.kind !== 'church' && Math.hypot(item.x - cx, item.z - cz) < 30))) {
      const size = FOOTPRINT[home.kind]
      for (const face of shuffled(roll, [0, 1, 2, 3])) {
        const turn = home.yaw + (face * Math.PI) / 2
        const out = (face % 2 ? size.length : size.width) / 2 + half[1] + 0.14
        const run = Math.max(0, (face % 2 ? size.width : size.length) / 2 - half[0])
        const slide = (roll() - 0.5) * 2 * run
        const x = home.x + Math.sin(turn) * out + Math.cos(turn) * slide
        const z = home.z + Math.cos(turn) * out - Math.sin(turn) * slide
        if (ground(x, z) <= 11 || !room(x, z, half[0]) || clear(x, z) < INSIDE || !fits(x, z, turn, half, false)) continue
        taken.push({ x, z, r: half[0] })
        return { x, z, yaw: turn }
      }
    }
  }

  const drop = (roll: Roll, kind: StillKind, spot: { x: number; z: number } | undefined, yaw: number, tint: Rgb = PLAIN) => {
    if (spot) street.stills.push({ kind, x: spot.x, y: ground(spot.x, spot.z), z: spot.z, yaw: yaw + (roll() - 0.5) * 0.3, size: 1, tint })
    return spot
  }

  for (const vertexId of Object.keys(game.buildings)) {
    const door = landing(land, heightAt, game, vertexId)
    const eye = lanePoint(board, door.edgeId, door.forward ? 22 / 72 : 1 - 22 / 72)
    taken.push({ x: eye.x, z: eye.z, r: 3.6 })
  }

  for (const vertexId of Object.keys(game.buildings)) {
    const roll = seeded(`${land.seed}/street/door/${vertexId}`)
    const size = sizeAt(game, homes, vertexId)
    const door = landing(land, heightAt, game, vertexId)
    const lane = lanes.get(door.edgeId)!
    const scenes = shuffled(roll, DOORSTEP)
    const first: 1 | -1 = roll() < 0.5 ? 1 : -1
    const second = -first as 1 | -1
    const slots: Array<[number, 1 | -1]> = size === 'town' ? [[15, first], [11.5, second], [8, first], [4.5, second], [31, second]] : size === 'street' ? [[15, first], [9, second], [3.5, first], [31, second]] : [[15, first], [5, second]]
    let next = 0
    for (const [along, side] of slots) {
      for (let tries = 0; tries < scenes.length; tries += 1) {
        const scene = scenes[(next + tries) % scenes.length]
        if (attempt(scene, roll, lane, door.forward, along + (roll() - 0.5) * 1.2, side)) { next += tries + 1; break }
      }
    }
    keep(() => gatepost(roll, lane, first))

    const pivot = vertexPoint(board, vertexId)
    const dx = lanePoint(board, door.edgeId, door.forward ? 10 / 72 : 1 - 10 / 72).x - pivot.x
    const dz = lanePoint(board, door.edgeId, door.forward ? 10 / 72 : 1 - 10 / 72).z - pivot.z
    const outward = Math.atan2(dx, dz)
    const square = size === 'town' ? 4 : size === 'street' ? 1 : roll() < 0.4 ? 1 : 0
    for (let group = 0; group < square; group += 1) for (let tries = 0; tries < 12; tries += 1) {
      const angle = group === 0 ? outward + Math.PI + (roll() - 0.5) * 1.6 : roll() * Math.PI * 2
      const far = 3.4 + roll() * (size === 'town' ? 6 : 3.5)
      const x = pivot.x + Math.sin(angle) * far
      const z = pivot.z + Math.cos(angle) * far
      if (!sound(x, z, 1.8) || !room(x, z, 1.5)) continue
      if (!keep(() => {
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
      })) continue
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
    keep(() => soul(roll, x, z, roll() * Math.PI * 2, roll() < 0.6 ? POSE.work : POSE.stand, 0))
  }

  const roads = Object.keys(game.roadOwners)
  const offset = Math.floor(seeded(`${land.seed}/street/deck`)() * 6)

  const park = (roll: Roll, kind: 'car' | 'van' | 'ev', cx: number, cz: number) => {
    const tint = kind === 'van' ? VAN : pick(roll, CARS)
    const half = SIZES[kind]
    const put = (x: number, z: number, yaw: number) => {
      const c = Math.cos(yaw)
      const s = Math.sin(yaw)
      const spine = [-1.4, 0, 1.4].map((v) => ({ x: x + s * v, z: z + c * v }))
      if (seen(x, z, 0.2, 40) || seen(x, z, 1, 20) || !fits(x, z, yaw, half, true) || !spine.every((point) => sound(point.x, point.z, 0.3) && room(point.x, point.z, 1.1) && clear(point.x, point.z) > TRACK + 1.1)) return false
      if (Math.abs(ground(spine[0].x, spine[0].z) - ground(spine[2].x, spine[2].z)) > 0.7) return false
      for (const point of spine) taken.push({ ...point, r: 1.1 })
      street.stills.push({ kind, x, y: ground(x, z), z, yaw, size: 1, tint })
      return true
    }
    for (const home of shuffled(roll, homes.filter((item) => item.kind !== 'church' && Math.hypot(item.x - cx, item.z - cz) < 30))) {
      const size = FOOTPRINT[home.kind]
      for (const end of shuffled(roll, [-1, 1])) for (const slide of [0, 1.5, -1.5]) {
        const lx = end * (size.length / 2 + half[0] + 0.3)
        const x = home.x + lx * Math.cos(home.yaw) + slide * Math.sin(home.yaw)
        const z = home.z - lx * Math.sin(home.yaw) + slide * Math.cos(home.yaw)
        if (put(x, z, home.yaw + (roll() < 0.5 ? Math.PI : 0))) return
      }
    }
    for (const edgeId of shuffled(roll, roads)) {
      const lane = lanes.get(edgeId)!
      for (const side of shuffled(roll, [-1, 1])) for (let along = 9; along < lane.length - 9; along += 3) {
        const point = lane.at(along, side * (BEYOND + half[0] + 0.12))
        if (Math.hypot(point.x - cx, point.z - cz) > 45) continue
        if (put(point.x, point.z, point.yaw + (roll() < 0.5 ? Math.PI : 0))) return
      }
    }
  }

  Object.keys(game.buildings).forEach((vertexId, index) => {
    const roll = seeded(`${land.seed}/street/modern/${vertexId}`)
    const size = sizeAt(game, homes, vertexId)
    const pivot = vertexPoint(board, vertexId)
    const turn = index + offset
    const fleet = (['car', 'ev', 'van'] as const)
    park(roll, fleet[turn % 3], pivot.x, pivot.z)
    if (size === 'town') park(roll, fleet[(turn + 1) % 3], pivot.x, pivot.z)

    const civic = (['postbox', 'parcel', 'defib'] as const)[turn % 3]
    const stand = walled(roll, pivot.x, pivot.z, SIZES[civic])
    if (stand) street.stills.push({ kind: civic, x: stand.x, y: ground(stand.x, stand.z), z: stand.z, yaw: stand.yaw, size: 1, tint: civic === 'parcel' ? pick(roll, TOYS) : PLAIN })
    const bins = walled(roll, pivot.x, pivot.z, SIZES.bins)
    if (bins) street.stills.push({ kind: 'bins', x: bins.x, y: ground(bins.x, bins.z), z: bins.z, yaw: bins.yaw, size: 1, tint: pick(roll, WHEELIES) })
    for (let row = 0; row < (size === 'town' ? 4 : 2); row += 1) {
      const spot = walled(roll, pivot.x, pivot.z, SIZES.tubs)
      if (spot) street.stills.push({ kind: 'tubs', x: spot.x, y: ground(spot.x, spot.z), z: spot.z, yaw: spot.yaw, size: 1, tint: pick(roll, BLOOMS) })
    }
    const seatAt = place(roll, pivot.x, pivot.z, 4, 20, 1.2, BEYOND, SIZES.bench)
    if (seatAt) keep(() => {
      drop(roll, 'bench', seatAt, seatAt.yaw)
      const item = street.stills[street.stills.length - 1]
      soul(roll, item.x + Math.cos(item.yaw) * 0.4, item.z - Math.sin(item.yaw) * 0.4, item.yaw, POSE.sit)
    })
    if (size === 'town') {
      const market = place(roll, pivot.x, pivot.z, 4, 20, 1.6, BEYOND, SIZES.board)
      if (market) drop(roll, turn % 3 === 0 ? 'stall' : 'board', market, market.yaw, pick(roll, AWNINGS))
    }
    if (turn % 2 === 0) {
      const sign = place(roll, pivot.x, pivot.z, 2.5, 12, 0.5, 1.9)
      if (sign) drop(roll, 'fingerpost', sign, roll() * Math.PI * 2)
    } else {
      const shelter = place(roll, pivot.x, pivot.z, 4, 22, 1.9, BEYOND, SIZES.shelter)
      if (shelter) keep(() => {
        const yaw = shelter.yaw
        street.stills.push({ kind: 'shelter', x: shelter.x, y: ground(shelter.x, shelter.z), z: shelter.z, yaw, size: 1, tint: PLAIN })
        soul(roll, shelter.x + Math.cos(yaw) * 0.5 - Math.sin(yaw) * 0.3, shelter.z - Math.sin(yaw) * 0.5 - Math.cos(yaw) * 0.3, yaw, POSE.sit)
        soul(roll, shelter.x - Math.cos(yaw) * 0.6 + Math.sin(yaw) * 0.2, shelter.z + Math.sin(yaw) * 0.6 + Math.cos(yaw) * 0.2, yaw + 1.1, POSE.stand)
      })
    }

    const garden = (['trampoline', 'rotary', 'paddling'] as const)[turn % 3]
    const yard = place(roll, pivot.x, pivot.z, 8, 24, garden === 'paddling' ? 1.0 : 1.5, BEYOND, SIZES[garden])
    if (yard) {
      drop(roll, garden, yard, roll() * Math.PI * 2, pick(roll, TOYS))
      const reach = garden === 'paddling' ? 1.3 : 1.7
      const angle = roll() * Math.PI * 2
      const x = yard.x + Math.sin(angle) * reach
      const z = yard.z + Math.cos(angle) * reach
      if (sound(x, z, 0.4)) keep(() => soul(roll, x, z, angle + Math.PI, garden === 'rotary' ? POSE.work : POSE.stand, garden === 'rotary' ? 0 : WEAR.child))
    }
    if (turn % 3 !== 1) {
      const hung = place(roll, pivot.x, pivot.z, 7, 26, 1.8, BEYOND, [2.7, 0.3])
      const ends = hung ? [-2.6, 0, 2.6].map((along) => ground(hung.x + Math.cos(hung.yaw) * along, hung.z - Math.sin(hung.yaw) * along)) : []
      if (hung && Math.max(...ends) - Math.min(...ends) < 0.5) keep(() => {
        street.lines.push({ x: hung.x, y: Math.min(...ends), z: hung.z, yaw: hung.yaw, seed: roll(), tint: top(roll), cloth: [0.84, 0.83, 0.78] })
        soul(roll, hung.x + Math.sin(hung.yaw) * 0.7, hung.z + Math.cos(hung.yaw) * 0.7, hung.yaw + Math.PI, POSE.work)
      })
    }
    const toy = walled(roll, pivot.x, pivot.z, SIZES.scooter)
    if (toy) street.stills.push({ kind: 'scooter', x: toy.x, y: ground(toy.x, toy.z), z: toy.z, yaw: toy.yaw + 1.4, size: 1, tint: pick(roll, TOYS) })
    const lit = walled(roll, pivot.x, pivot.z, SIZES.solar)
    if (lit) street.stills.push({ kind: 'solar', x: lit.x, y: ground(lit.x, lit.z), z: lit.z, yaw: lit.yaw, size: 1, tint: PLAIN })
  })

  for (const home of homes) {
    if (home.kind === 'church') continue
    const roll = seeded(`${land.seed}/street/porch/${home.vertexId}/${home.x.toFixed(1)}`)
    if (roll() > 0.3) continue
    const lz = FOOTPRINT[home.kind].width / 2 + 0.8
    const x = home.x + lz * Math.sin(home.yaw)
    const z = home.z + lz * Math.cos(home.yaw)
    if (!sound(x, z, 0.2) || clear(x, z) < TRACK + 0.5 || !room(x, z, 0.8)) continue
    if (!keep(() => soul(roll, x, z, home.yaw + (roll() < 0.6 ? Math.PI * 0.7 : 0.3), roll() < 0.6 ? POSE.work : POSE.chat))) continue
    taken.push({ x, z, r: 0.9 })
    if (roll() < 0.7) {
      const bx = x + Math.cos(home.yaw) * 0.8 + Math.sin(home.yaw) * 0.5
      const bz = z - Math.sin(home.yaw) * 0.8 + Math.cos(home.yaw) * 0.5
      if (clear(bx, bz) > TRACK + 0.35) keep(() => soul(roll, bx, bz, home.yaw - Math.PI + 0.8, POSE.chat))
    }
  }

  for (const edgeId of roads) {
    const lane = lanes.get(edgeId)!
    const roll = seeded(`${land.seed}/street/gate/${edgeId}`)
    const side = pick(roll, lane.sides)
    if (side.verge === 'cliff' || roll() > 0.55) continue
    const centre = lane.at(side.gate, side.side * 1.5)
    if (!sound(centre.x, centre.z, 0.3) || !room(centre.x, centre.z, 1)) continue
    keep(() => {
      taken.push({ x: centre.x, z: centre.z, r: 1.3 })
      for (const end of [-0.5, 0.55]) {
        const point = lane.at(side.gate + end, side.side * (1.5 + end * 0.2))
        soul(roll, point.x, point.z, point.yaw + (end > 0 ? Math.PI : 0) + end * 0.5, POSE.chat)
      }
      if (roll() < 0.4) { const point = lane.at(side.gate + 1.4, side.side * 1.45); beast(roll, 'dog', point.x, point.z, point.yaw + Math.PI, POSE.sit) }
    })
  }

  const touching = (vertexId: string) => board.vertices[vertexId].edges.filter((id) => game.roadOwners[id])
  const joined = (from: string) => {
    const route = [from]
    for (let guard = 0; guard < 4; guard += 1) {
      const tail = board.edges[route[route.length - 1]]
      const used = new Set(route.slice(0, -1).flatMap((id) => board.edges[id].vertices))
      const step = roads.find((id) => !route.includes(id) && board.edges[id].vertices.some((vertex) => tail.vertices.includes(vertex) && !used.has(vertex)) && !board.edges[id].vertices.some((vertex) => used.has(vertex)))
      if (!step) break
      route.push(step)
    }
    return route
  }

  roads.forEach((edgeId) => {
    const lane = lanes.get(edgeId)!
    const roll = seeded(`${land.seed}/street/lane/${edgeId}`)
    const [from, to] = board.edges[edgeId].vertices
    const open = (vertexId: string) => !game.buildings[vertexId] && touching(vertexId).length === 1
    if (open(to)) attempt('builders', roll, lane, false, 6, roll() < 0.5 ? 1 : -1)
    else if (open(from)) attempt('builders', roll, lane, true, 6, roll() < 0.5 ? 1 : -1)

    const mix = shuffled<Scene>(roll, ['walkies', 'biker', 'gardener', 'family', 'chat'])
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
    if (roll() < 0.6) keep(() => gatepost(roll, lane, roll() < 0.5 ? 1 : -1))

    const line: 1 | -1 = roll() < 0.5 ? 1 : -1
    let last: { x: number; y: number; z: number; yaw: number } | undefined
    for (let along = 10 + roll() * 6; along < lane.length - 6; along += 21) {
      const point = lane.at(along, 4.3 * line)
      if (seen(point.x, point.z, 0.45, 90) || views.some((view) => Math.hypot(view.eye.x - point.x, view.eye.z - point.z) < 15) || gated(lane, line, along, 0) || !sound(point.x, point.z, 1.2) || !room(point.x, point.z, 0.4) || owned(point.x, point.z) < BEYOND) { last = undefined; continue }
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
  roads.forEach((edgeId, index) => {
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
  const chance = (own: Roll) => own() < 0.6 ? WEAR.folk | WEAR.hair : WEAR.folk
  for (const vertexId of Object.keys(game.buildings)) {
    const own = seeded(`${land.seed}/street/hero/${vertexId}`)
    const door = landing(land, heightAt, game, vertexId)
    street.movers.push({
      kind: 'child', route: [door.edgeId], span: door.forward ? [1, 12] : [60, 71], start: own() * 8, pace: 1.9, off: -0.55, size: 0.66, wear: chance(own) | WEAR.child,
      top: LEGS[0], bottom: LEGS[2], paint: PLAIN, seed: own(),
    })
  }
  const paths = Object.keys(board.edges).filter((id) => !game.roadOwners[id] && board.edges[id].vertices.some((vertex) => game.buildings[vertex]))
  for (const edgeId of shuffled(roll, paths).slice(0, 4)) {
    const own = seeded(`${land.seed}/street/path/${edgeId}`)
    street.movers.push({ kind: 'dog', route: [edgeId], start: own() * 144, pace: 0.9 + own() * 0.3, off: 0.25, size: 0.95 + own() * 0.08, wear: WEAR.folk | WEAR.jacket | (own() < 0.5 ? WEAR.hair : WEAR.cap), top: top(own), bottom: pick(own, LEGS), paint: PLAIN, seed: own() })
  }
  const longest = roads.map(joined).sort((left, right) => right.length - left.length)
  if (longest.length) street.vans.push({ route: longest[0], start: 14, pace: 4.4 })

  const cameras = views.map((view) => view.eye)
  const reach = (x: number, z: number) => cameras.reduce((least, eye) => Math.min(least, Math.hypot(eye.x - x, eye.z - z)), 1e9)
  street.souls = street.souls.filter((item) => reach(item.x, item.z) >= 7.5)
  street.beasts = street.beasts.filter((item) => reach(item.x, item.z) >= 7)
  street.souls = street.souls.filter((item) => !views.some((view) => inView(view, item.x, item.z, 0.7, 13) || inView(view, item.x, item.z, 0.24, 24) || (item.seed < 0.6 && inView(view, item.x, item.z, 0.3, 50))))
  street.beasts = street.beasts.filter((item) => !views.some((view) => inView(view, item.x, item.z, 0.24, 24)))
  for (const item of street.souls) {
    if (item.pose === POSE.sit || item.pose === POSE.work) continue
    const eye = cameras.find((spot) => Math.hypot(spot.x - item.x, spot.z - item.z) < 12)
    if (!eye) continue
    item.yaw = Math.atan2(item.x - eye.x, item.z - eye.z) + (item.seed - 0.5) * 0.7
    item.pose = item.seed < 0.4 ? POSE.chat : POSE.stand
  }
  Object.keys(game.buildings).forEach((vertexId, index) => {
    const view = views[index]
    const own = seeded(`${land.seed}/street/cast/${vertexId}`)
    const color = BLOOMS[({ coral: 0, blue: 1, amber: 4, ivory: 4 } as Record<string, number>)[game.players.find((player) => player.id === game.buildings[vertexId].playerId)?.color ?? 'ivory']]
    const away = view.yaw + Math.PI
    const spot = (ahead: number, across: number) => {
      const point = lanePoint(board, view.edgeId, view.forward ? (21 - ahead) / 72 : 1 - (21 - ahead) / 72)
      const x = point.x + Math.cos(view.yaw) * across
      const z = point.z - Math.sin(view.yaw) * across
      return { x, y: ground(x, z), z }
    }
    const still = (kind: StillKind, ahead: number, across: number, yaw: number, tint: Rgb = PLAIN, lift = 0, scale = 1) => {
      const at = spot(ahead, across)
      if (clearance(homes, at.x, at.z) < 0.1) return
      street.stills.push({ kind, ...at, y: at.y + lift, yaw, size: scale, tint })
    }
    still('bike', 5.75, -0.82, away - 0.1, [0.030, 0.135, 0.095])
    street.souls.push({ ...spot(5.6, -1.30), yaw: away - 0.12, size: 0.98, pose: POSE.push, wear: WEAR.folk | WEAR.hair, top: [0.84, 0.83, 0.79], bottom: [0.075, 0.150, 0.33], seed: own() })
    still('olive', 5.6, 2.75, own() * 6, PLAIN, 0, 1.05)
    for (const [ahead, across, scale] of [[7.1, 3.1, 1.15], [7.9, 3.7, 1.0], [9.0, 3.6, 1.25]]) still('tubs', ahead, across, view.yaw + own() - 0.5, color, 0.05, scale)
    const watering = spot(7.9, 2.95)
    if (clearance(homes, watering.x, watering.z) > 0.2) {
      const turn = away + 0.55
      street.souls.push({ ...watering, y: watering.y + 0.05, yaw: turn, size: 0.98, pose: POSE.push, wear: WEAR.folk | WEAR.hair | WEAR.cap, top: [0.20, 0.24, 0.30], bottom: [0.075, 0.150, 0.33], seed: own() })
      street.stills.push({ kind: 'can', x: watering.x + Math.sin(turn) * 0.44, y: watering.y + 0.92, z: watering.z + Math.cos(turn) * 0.44, yaw: turn, size: 1.15, tint: PLAIN })
    }
  })

  for (const cove of land.coves) {
    if (cove.oz < 0.3) continue
    const roll = seeded(`${land.seed}/beach/${cove.edgeId}`)
    for (let person = 0; person < 6; person += 1) {
      const side = (roll() - 0.5) * 30
      const along = 15 + (side * side) / 60 + roll() * 2
      soul(roll, cove.x + cove.ox * along - cove.oz * side, cove.z + cove.oz * along + cove.ox * side, roll() * 6.28, POSE.stand)
    }
  }
  return street
}
