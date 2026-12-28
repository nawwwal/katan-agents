import * as THREE from 'three'
import type { GameDisplayState } from '../game/types'
import { FOOTPRINT, WASH, type HeightAt, type Home } from './homes'
import { lanePoint, seeded, type Land } from './land'
import { POSE } from './street'
import { BLOSSOM, type Plant } from './plants'
import * as models from './things'
import type { Piece, Things } from './things'

type Rgb = [number, number, number]
type Point = [number, number, number]
type Walk = { path: Float32Array; steps: number; length: number; at: number; pace: number; off: number; size: number; wear: number; seed: number; top: Rgb; bottom: Rgb }
type Flag = { x: number; y: number; z: number; yaw: number; phase: number }

export type Site = { x: number; z: number; yaw: number; d: number; turn: number; green: { x: number; z: number } }

const LINEN: Rgb = [0.90, 0.89, 0.85]
const CHAIR: Rgb = [0.40, 0.25, 0.13]
const CHINA: Rgb = [0.84, 0.84, 0.81]
const LEAF: Rgb = [0.07, 0.15, 0.04]
const SHIRTS: Rgb[] = [[0.70, 0.69, 0.64], [0.06, 0.13, 0.34], [0.05, 0.24, 0.30], [0.74, 0.46, 0.10], [0.28, 0.42, 0.55], [0.10, 0.10, 0.13], [0.16, 0.26, 0.20], [0.86, 0.74, 0.55]]
const TROUSERS: Rgb[] = [[0.07, 0.10, 0.19], [0.36, 0.28, 0.19], [0.16, 0.17, 0.19], [0.60, 0.54, 0.44], [0.17, 0.24, 0.36]]
const SPAN = 2.5
const SEATS = [-0.84, 0, 0.84]
const GROWN = 1.75
const LAWN = { left: -11.5, right: 19.5, near: -13.5, far: 13 }
const ASIDE = 26
const AHEAD = 41

const at = (geometry: THREE.BufferGeometry, x: number, y: number, z: number, yaw = 0) => {
  geometry.rotateY(yaw)
  geometry.translate(x, y, z)
  return geometry
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => at(new THREE.BoxGeometry(w, h, d), x, y, z)

const table = () => {
  const cloth = new THREE.BoxGeometry(SPAN, 0.56, 1.06, 14, 3, 1)
  const position = cloth.getAttribute('position')
  for (let index = 0; index < position.count; index += 1) {
    const low = Math.max(0, 0.14 - position.getY(index)) / 0.42
    const side = Math.sign(position.getZ(index))
    position.setZ(index, position.getZ(index) + side * low * (0.05 + 0.05 * Math.sin(position.getX(index) * 15.08)))
  }
  cloth.computeVertexNormals()
  cloth.translate(0, 0.50, 0)
  const flower = (x: number, z: number, high: number, r: number, slot: Piece['slot'], tone: Rgb): Piece => ({ geometry: at(new THREE.IcosahedronGeometry(r, 0), x, high, z), slot, tone })
  return models.bind([
    { geometry: cloth, tone: LINEN },
    ...[-0.84, 0, 0.84].flatMap((x, index): Piece[] => [
      { geometry: at(new THREE.CylinderGeometry(0.09, 0.07, 0.14, 8), x + 0.2, 0.85, 0), tone: CHINA },
      ...[[0, 0], [0.13, 0.05], [-0.12, 0.06], [0.04, -0.12], [-0.07, -0.09]].map(([dx, dz], one) => flower(x + 0.2 + dx, dz, 1.0 + (one ? 0 : 0.09), 0.095, 'tint', LINEN)),
      flower(x + 0.2, 0, 0.93, 0.15, undefined, LEAF),
      { geometry: at(new THREE.CylinderGeometry(0.15, 0.13, 0.08, 10), x - 0.24, 0.82, 0), tone: index % 2 ? [0.58, 0.31, 0.09] : [0.62, 0.15, 0.06] },
    ]),
    ...SEATS.flatMap((x) => [-1, 1].flatMap((side): Piece[] => [
      { geometry: at(new THREE.CylinderGeometry(0.13, 0.13, 0.02, 10), x, 0.79, side * 0.36), tone: CHINA },
      { geometry: at(new THREE.CylinderGeometry(0.03, 0.025, 0.12, 6), x + 0.19, 0.84, side * 0.30), tone: [0.55, 0.62, 0.66] },
      { geometry: box(0.42, 0.045, 0.42, x, 0.45, side * 0.86), tone: CHAIR },
      { geometry: box(0.42, 0.09, 0.035, x, 0.90, side * 1.08), tone: CHAIR },
      { geometry: box(0.42, 0.06, 0.035, x, 0.72, side * 1.07), tone: CHAIR },
      ...[-0.18, 0.18].flatMap((dx) => [
        { geometry: box(0.035, 0.45, 0.035, x + dx, 0.22, side * 0.68), tone: CHAIR },
        { geometry: box(0.035, 0.93, 0.035, x + dx, 0.46, side * 1.06), tone: CHAIR },
      ]),
    ])),
  ])
}

const pennon = () => {
  const cloth = new THREE.BufferGeometry()
  cloth.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.26, 0, 0, 0, -0.66, 0.05, 0.26, 0, 0]), 3))
  cloth.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0.3, 0.95, 0, 0.3, 0.95, 0, 0.3, 0.95]), 3))
  cloth.setIndex([0, 1, 2])
  return models.bind([{ geometry: cloth, slot: 'tint' }])
}

const mast = () => models.bind([
  { geometry: at(new THREE.CylinderGeometry(0.010, 0.014, 1, 8), 0, 0.5, 0), tone: LINEN },
])

const yacht = () => {
  const geometry = models.boat()
  const slot = geometry.getAttribute('aSlot')
  for (let index = 0; index < slot.count; index += 1) if (Math.round(slot.getX(index)) % 16 === models.SLOT.cloth) slot.setX(index, models.SLOT.tint)
  return geometry
}

export const createFeast = (things: Things, light: boolean) => {
  const tables = things.crowd(table(), 30)
  const flags = things.crowd(pennon(), 520, 0, !light)
  const masts = things.crowd(mast(), 10)
  const guests = things.crowd(models.personFar(), light ? 150 : 270)
  const strollers = things.crowd(models.personFar(), light ? 110 : 490)
  const boats = things.crowd(yacht(), 34, 1.7)
  const gulls = things.crowd(models.gull(), 14, 1.2, false)
  const dogs = things.crowd(models.dog(), 4)
  const ropes = things.heap()
  const lawn = things.heap()
  const sets = [tables, flags, masts, guests, strollers, boats, gulls, dogs]

  let site: Site | undefined
  let bunting: Flag[] = []
  let walks: Walk[] = []
  let paint: Rgb = LINEN
  let dye: Rgb = LINEN
  let hedges: Plant[] = []
  let onLawn = (_x: number, _z: number, _more: number) => false
  let drawn = false

  const choose = (land: Land, heightAt: HeightAt, game: GameDisplayState, homes: Home[]): Site | undefined => {
    const own = homes.filter((home) => home.playerId === game.winnerId)
    if (!own.length) return undefined
    const lanes = Object.keys(land.board.edges).flatMap((edgeId) => [0, 0.12, 0.25, 0.38, 0.5, 0.62, 0.75, 0.88, 1].map((t) => lanePoint(land.board, edgeId, t)))
    let best: (Site & { cost: number }) | undefined
    for (const vertexId of new Set(own.map((home) => home.vertexId))) {
      const near = own.filter((home) => home.vertexId === vertexId)
      const cx = near.reduce((sum, home) => sum + home.x, 0) / near.length
      const cz = near.reduce((sum, home) => sum + home.z, 0) / near.length
      for (let ring = 16; ring <= 52; ring += 4) for (let step = 0; step < 24; step += 1) {
        const angle = (step / 24) * Math.PI * 2
        const x = cx + Math.sin(angle) * ring
        const z = cz + Math.cos(angle) * ring
        const { plot, depth } = land.nearest(x, z)
        if (depth > 6 && plot.terrain !== 'wool' && plot.terrain !== 'grain' && plot.terrain !== 'desert') continue
        const room = Math.min(...homes.map((home) => Math.hypot(home.x - x, home.z - z) - FOOTPRINT[home.kind].length * home.scale * 0.5))
        const lane = Math.min(...lanes.map((point) => Math.hypot(point.x - x, point.z - z)))
        if (room < 9 || lane < 11) continue
        const middle = heightAt(x, z)
        if (middle < 26) continue
        let rough = 0
        for (let turn = 0; turn < 8; turn += 1) for (const reach of [8, 16]) rough = Math.max(rough, Math.abs(heightAt(x + Math.sin(turn * 0.785) * reach, z + Math.cos(turn * 0.785) * reach) - middle))
        for (const swing of [-0.5, -0.25, 0, 0.25, 0.5]) {
          const yaw = Math.atan2(x, z) + swing
          const sx = Math.sin(yaw), sz = Math.cos(yaw)
          const behind = (cx - x) * -sx + (cz - z) * -sz
          let bank = 0
          for (const across of [-0.3, 0, 0.3]) for (const reach of [16, 26, 38, 52, 70, 90]) bank = Math.max(bank, heightAt(x + (sx + sz * across) * reach, z + (sz - sx * across) * reach) - middle - reach * 0.42)
          const cost = rough * 3 + bank * 6 + ring * 0.3 - behind * 0.6 - near.length * 1.2 - (x * sx + z * sz) * 0.16 + Math.abs(swing) * 4
          if (!best || cost < best.cost) best = { x: x - sx * AHEAD + sz * ASIDE, z: z - sz * AHEAD - sx * ASIDE, yaw, d: 134, turn: Math.atan2(cx - x, cz - z), cost, green: { x, z } }
        }
      }
    }
    return best
  }

  const rope = (a: Point, b: Point, sag: number, lines: number[][], phase: number) => {
    const span = Math.hypot(b[0] - a[0], b[2] - a[2])
    const point = (t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t]
    const steps = 12
    const yaw = Math.atan2(-(b[2] - a[2]), b[0] - a[0])
    const sx = Math.sin(yaw) * 0.05
    const sz = Math.cos(yaw) * 0.05
    for (let step = 0; step < steps; step += 1) {
      const p = point(step / steps)
      const q = point((step + 1) / steps)
      for (const [side, high, other, up] of [[-1, 0, 1, 0], [1, 0, 0, 0.09], [0, 0.09, -1, 0]]) {
        const one = [p[0] + sx * side, p[1] + high, p[2] + sz * side], two = [q[0] + sx * side, q[1] + high, q[2] + sz * side]
        const three = [p[0] + sx * other, p[1] + up, p[2] + sz * other], four = [q[0] + sx * other, q[1] + up, q[2] + sz * other]
        lines.push(one, two, four, one, four, three)
      }
    }
    const count = Math.floor(span / 1.75)
    for (let index = 1; index < count; index += 1) {
      const [x, y, z] = point(index / count)
      bunting.push({ x, y, z, yaw, phase: phase + index * 0.7 })
    }
  }

  const clear = () => {
    site = undefined
    drawn = false
    for (const set of sets) set.show(0)
    ropes.mesh.visible = false
    lawn.mesh.visible = false
    hedges = []
    onLawn = () => false
  }

  const sync = (land: Land, heightAt: HeightAt, game: GameDisplayState, homes: Home[]) => {
    clear()
    if (!game.winnerId) return undefined
    const winner = game.players.find((player) => player.id === game.winnerId)
    const spot = choose(land, heightAt, game, homes)
    if (!winner || !spot) return undefined
    site = spot
    const { green } = spot
    const roll = seeded(`${land.seed}/feast`)
    const wash = WASH[winner.color]
    const pale = Math.min(...wash)
    const deep = Math.max(...wash) - pale > 0.3 ? pale * 0.65 : 0
    paint = [(wash[0] - deep) * 0.8, (wash[1] - deep) * 0.8, (wash[2] - deep) * 0.8]
    dye = deep ? [Math.max(0.004, wash[0] - pale * 1.02) * 0.5, Math.max(0.004, wash[1] - pale * 1.02) * 0.5, Math.max(0.004, wash[2] - pale * 1.02) * 0.5] : paint
    if (deep) paint = [dye[0] * 1.9, dye[1] * 1.9 + 0.012, dye[2] * 1.9]
    const pick = <T,>(list: T[]) => list[Math.floor(roll() * list.length)]
    const outfit = () => {
      const child = roll() < 0.16
      const dress = roll() < 0.3
      return { size: child ? 0.62 + roll() * 0.12 : 0.96 + roll() * 0.12, wear: models.WEAR.folk + (child ? models.WEAR.child : 0) + (dress ? models.WEAR.dress : 0) + (roll() < 0.5 ? models.WEAR.hair : 0), seed: Math.min(0.98, roll()), top: roll() < 0.2 ? paint : pick(SHIRTS), bottom: pick(TROUSERS) }
    }
    const along = spot.yaw + Math.PI / 2 - 0.32
    const ux = Math.sin(along), uz = Math.cos(along)
    const local = (right: number, back: number) => ({ x: green.x + (ux * right + uz * back) * GROWN, z: green.z + (uz * right - ux * back) * GROWN })
    const lanes = Object.keys(land.board.edges).flatMap((edgeId) => Array.from({ length: 17 }, (_, index) => lanePoint(land.board, edgeId, index / 16))).filter((point) => Math.hypot(point.x - green.x, point.z - green.z) < 70)
    const byLane = (x: number, z: number, room: number) => lanes.some((point) => Math.hypot(point.x - x, point.z - z) < room)
    onLawn = (x, z, more) => {
      const dx = (x - green.x) / GROWN, dz = (z - green.z) / GROWN
      const right = dx * ux + dz * uz, back = dx * uz - dz * ux
      return right > LAWN.left - more && right < LAWN.right + more && back > LAWN.near - more && back < LAWN.far + more
    }
    const yaw = along - Math.PI / 2
    const crowdedBy = (x: number, z: number, room: number) => homes.some((home) => Math.hypot(home.x - x, home.z - z) < FOOTPRINT[home.kind].length * home.scale * 0.5 + room)
    const laid: Array<{ x: number; z: number }> = []
    let served = 0
    let seated = 0
    const seat = (x: number, z: number, facing: number, pose: number) => {
      const wear = outfit()
      guests.put(seated++, x, heightAt(x, z), z, facing, wear.size * GROWN, roll() * 6, 0, pose, wear.wear, wear.seed, wear.top, wear.bottom)
    }
    for (const [row, back] of [-7.6, -2.5, 2.6, 7.7].entries()) {
      const shift = row % 2 ? 1.6 : -1.4
      const places = Array.from({ length: row % 3 ? 4 : 3 }, (_, index) => shift + (index - (row % 3 ? 1.5 : 1)) * SPAN)
      const wing = Array.from({ length: 3 }, (_, index) => shift + 9.6 + index * SPAN)
      for (const right of [...places, ...wing]) {
        const { x, z } = local(right, back)
        const y = heightAt(x, z)
        if (Math.abs(heightAt(x + ux * 2, z + uz * 2) - heightAt(x - ux * 2, z - uz * 2)) > 1.8 || crowdedBy(x, z, 1.5) || byLane(x, z, 6)) continue
        laid.push({ x, z })
        tables.put(served++, x, y, z, yaw, GROWN, 0, 0, 0, 0, 0.5, paint)
        for (const dx of SEATS) for (const side of [-1, 1]) {
          if (roll() < 0.12) continue
          const c = Math.cos(yaw), s = Math.sin(yaw), dz = side * 0.86 * GROWN
          const px = x + dx * GROWN * c + dz * s
          const pz = z - dx * GROWN * s + dz * c
          const wear = outfit()
          guests.put(seated++, px, y, pz, yaw + (side > 0 ? Math.PI : 0), wear.size * GROWN, 0, 0, POSE.sit, wear.wear, wear.seed, wear.top, wear.bottom)
        }
      }
    }
    for (let group = 0; group < (light ? 9 : 40); group += 1) {
      const angle = roll() * Math.PI * 2
      const reach = 4 + roll() * 8.5
      const { x, z } = local(4 + Math.cos(angle) * reach * 1.15, Math.sin(angle) * reach)
      if (crowdedBy(x, z, 1.4) || laid.some((one) => Math.hypot(one.x - x, one.z - z) < 3.6)) continue
      const turn = roll() * Math.PI
      const size = roll() < 0.55 ? 2 : 3
      for (let one = 0; one < size; one += 1) {
        const round = turn + (one / size) * Math.PI * 2
        seat(x + Math.sin(round) * 1, z + Math.cos(round) * 1, round + Math.PI, one ? POSE.chat : roll() < 0.3 ? POSE.wave : POSE.chat)
      }
    }
    tables.show(served)
    guests.show(seated)
    for (let index = 0; index < 3; index += 1) {
      const { x, z } = local(-6 + index * 7, 10.6 - index * 0.8)
      dogs.put(index, x, heightAt(x, z), z, roll() * 6, 1.9, 0, 0, index ? POSE.stand : POSE.sit, 0, roll())
    }
    dogs.show(3)

    bunting = []
    const lines: number[][] = []
    const posts = [[-11, -7], [19, -10], [-11, 8], [19, 7]].map(([right, back], index): Point => {
      const { x, z } = local(right, back)
      const y = heightAt(x, z)
      masts.put(index, x, y, z, 0, 8, 0, 0, 0, 0, 0.5)
      return [x, y + 7.9, z]
    })
    const near = homes.filter((home) => home.playerId === winner.id && Math.hypot(home.x - green.x, home.z - green.z) < 58).toSorted((left, right) => Math.hypot(left.x - green.x, left.z - green.z) - Math.hypot(right.x - green.x, right.z - green.z))
    const church = near.find((home) => home.kind === 'church')
    const roofs = near.filter((home) => home.kind !== 'church').slice(0, 3).map((home): Point => [home.x, home.y + 5.9 * home.scale, home.z])
    let stood = posts.length
    let hub: Point
    if (church) hub = [church.x, church.y + 12.5 * church.scale, church.z]
    else {
      const { x, z } = local(1, 11.4)
      const y = heightAt(x, z)
      masts.put(stood++, x, y, z, 0, 15, 0, 0, 0, 0, 0.5)
      hub = [x, y + 14.8, z]
    }
    masts.show(stood)
    posts.forEach((post, index) => rope(hub, post, 2.2, lines, index * 2))
    roofs.forEach((roof, index) => rope(hub, roof, 1.8, lines, index * 3 + 1))
    const position = new Float32Array(lines.flat())
    const vertices = lines.length
    const normal = new Float32Array(vertices * 3)
    const aTone = new Float32Array(vertices * 3)
    for (let index = 0; index < vertices; index += 1) { normal[index * 3 + 1] = 1; aTone.set([0.42, 0.34, 0.24], index * 3) }
    ropes.reserve(vertices)
    ropes.pour([{ position, normal, aTone, aSlot: new Float32Array(vertices) }], 1)

    const spots: number[][] = []
    const tones: number[][] = []
    const wide = 66, long = 60
    const edge = (right: number, back: number) => {
      const u = (right - (LAWN.left + LAWN.right) / 2) / ((LAWN.right - LAWN.left) / 2)
      const v = (back - (LAWN.near + LAWN.far) / 2) / ((LAWN.far - LAWN.near) / 2)
      return u ** 6 + v ** 6
    }
    const corner = (column: number, row: number) => {
      const right = LAWN.left + (column / wide) * (LAWN.right - LAWN.left)
      const back = LAWN.near + (row / long) * (LAWN.far - LAWN.near)
      const { x, z } = local(right, back)
      return { spot: [x, heightAt(x, z) + 0.16, z], keep: edge(right, back) < 1 && !byLane(x, z, 4.5) && !homes.some((home) => Math.hypot(home.x - x, home.z - z) < FOOTPRINT[home.kind].width * home.scale * 0.5) }
    }
    for (let column = 0; column < wide; column += 1) for (let row = 0; row < long; row += 1) {
      const quad = [corner(column, row), corner(column + 1, row), corner(column + 1, row + 1), corner(column, row + 1)]
      if (quad.some((one) => !one.keep)) continue
      const tone = Math.floor(column / 3) % 2 ? [0.200, 0.330, 0.075] : [0.160, 0.280, 0.058]
      for (const one of [0, 1, 2, 0, 2, 3]) { spots.push(quad[one].spot); tones.push(tone) }
    }
    const flat = new Float32Array(spots.length * 3)
    for (let index = 1; index < flat.length; index += 3) flat[index] = 1
    lawn.reserve(spots.length)
    lawn.pour([{ position: new Float32Array(spots.flat()), normal: flat, aTone: new Float32Array(tones.flat()), aSlot: new Float32Array(spots.length) }], 1)

    const bloom: Rgb = deep ? [dye[0] * 1.35, dye[1] * 1.35, dye[2] * 1.35] : BLOSSOM[winner.color]
    const border = (angle: number, out: number) => {
      const c = Math.cos(angle), n = Math.sin(angle)
      const reach = (c ** 6 + n ** 6) ** (-1 / 6)
      return local((LAWN.left + LAWN.right) / 2 + c * reach * ((LAWN.right - LAWN.left) / 2 + out), (LAWN.near + LAWN.far) / 2 + n * reach * ((LAWN.far - LAWN.near) / 2 + out))
    }
    for (const row of [0, 1]) {
      let last = border(0, 0.2 + row)
      let along = 0
      for (let step = 1; step <= 1400; step += 1) {
        const { x, z } = border((step / 1400) * Math.PI * 2, 0.5 + row * 0.75 + Math.sin(step * 0.031) * 0.35 + Math.sin(step * 0.083) * 0.2)
        if (Math.hypot(x - last.x, z - last.z) < 1.05) continue
        const yaw = Math.atan2(x - last.x, z - last.z)
        last = { x, z }
        along += 1.05
        if (byLane(x, z, 5.5) || crowdedBy(x, z, -1.5)) continue
        hedges.push({ x, y: heightAt(x, z) - 0.06, z, yaw, size: 1.0 + roll() * 0.5, tint: 0.2 + roll() * 0.6, leaf: 1.6 + along, hedge: row ? 30 : 10, bloom: roll() < 0.84 ? bloom : [0, 0, 0] })
      }
    }

    const homeward = (id: string) => { const point = lanePoint(land.board, id, 0.5); return Math.hypot(point.x - spot.x, point.z - spot.z) }
    const roads = Object.keys(land.board.edges).toSorted((left, right) => homeward(left) - homeward(right))
    walks = []
    const crowded = light ? 100 : 480
    roads.forEach((id, order) => {
      const few = order < 5 ? 26 : order < 20 ? 12 : 5
      if (walks.length + few > crowded) return
      const steps = 20
      const path = new Float32Array((steps + 1) * 3)
      let length = 0
      for (let step = 0; step <= steps; step += 1) {
        const point = lanePoint(land.board, id, step / steps)
        path.set([point.x, heightAt(point.x, point.z), point.z], step * 3)
        if (step) length += Math.hypot(point.x - path[step * 3 - 3], point.z - path[step * 3 - 1])
      }
      for (let one = 0; one < few; one += 1) {
        const pair = one % 2 === 1 && roll() < 0.6 ? walks[walks.length - 1] : undefined
        const pace = pair?.pace ?? 0.9 + roll() * 0.4
        walks.push({ path, steps, length, at: pair ? pair.at + 0.2 : roll() * length * 2, pace, off: pair ? pair.off + 1.2 : (roll() - 0.5) * 3.2, ...outfit() })
      }
    })

    let afloat = 0
    const eye = { x: spot.x + Math.sin(spot.yaw) * spot.d * 0.9, z: spot.z + Math.cos(spot.yaw) * spot.d * 0.9 }
    for (let ring = 0; ring < 160 && afloat < 30; ring += 1) {
      const across = (roll() - 0.5) * 1.5
      const reach = 420 + roll() * 620
      const x = eye.x - (Math.sin(spot.yaw) - Math.cos(spot.yaw) * across) * reach
      const z = eye.z - (Math.cos(spot.yaw) + Math.sin(spot.yaw) * across) * reach
      if (heightAt(x, z) > -1.5 || Math.hypot(x, z) < 380) continue
      boats.put(afloat, x, 0, z, spot.yaw + (roll() < 0.5 ? 0 : Math.PI) + Math.PI / 2 + (roll() - 0.5) * 1.4, 3.0 + reach * 0.0014, 0, 0, 4, 0, Math.min(0.98, roll()), afloat % 4 ? paint : LINEN)
      afloat += 1
    }
    boats.show(afloat)
    drawn = false
    return site
  }

  const step = (now: number, calm: boolean) => {
    if (!site || calm && drawn) return
    drawn = true
    const clock = calm ? 0 : now
    let shown = 0
    for (const flag of bunting) {
      const sway = calm ? 0.12 : Math.sin(clock * 2.1 + flag.phase) * 0.34 + Math.sin(clock * 0.7 + flag.phase * 0.31) * 0.2
      flags.put(shown++, flag.x, flag.y, flag.z, flag.yaw + sway, 2.7, 0, 0, 0, 0, 0.5, dye)
    }
    flags.show(shown)
    let out = 0
    for (const walk of walks) {
      const lap = (walk.at + clock * walk.pace * 1.4) % (walk.length * 2)
      const back = lap > walk.length
      const where = ((back ? walk.length * 2 - lap : lap) / walk.length) * walk.steps
      const index = Math.min(walk.steps - 1, Math.floor(where))
      const t = where - index
      const p = walk.path
      const a = index * 3
      const dx = p[a + 3] - p[a]
      const dz = p[a + 5] - p[a + 2]
      const span = (Math.hypot(dx, dz) || 1) * (back ? -1 : 1)
      strollers.put(out++, p[a] + dx * t - (dz / span) * walk.off, p[a + 1] + (p[a + 4] - p[a + 1]) * t, p[a + 2] + dz * t + (dx / span) * walk.off, Math.atan2(dx / span, dz / span), walk.size * GROWN, (walk.at + clock * walk.pace * 1.4) * (Math.PI * 2) / (1.44 * walk.size * GROWN), calm ? 0 : 1, POSE.stand, walk.wear, walk.seed, walk.top, walk.bottom)
    }
    strollers.show(out)
    for (let bird = 0; bird < 11; bird += 1) {
      const angle = bird * 1.7 + clock * (0.10 + (bird % 3) * 0.03)
      const reach = 5 + (bird % 4) * 5
      const ahead = 121 - (46 + (bird % 5) * 24)
      const aside = (bird % 3 ? -0.30 : 0.22) * (121 - ahead)
      const x = site.x + Math.sin(site.yaw) * ahead + Math.cos(site.yaw) * aside + Math.cos(angle) * reach
      const z = site.z + Math.cos(site.yaw) * ahead - Math.sin(site.yaw) * aside + Math.sin(angle) * reach
      gulls.put(bird, x, 86 + (bird % 4) * 3 + Math.sin(clock * 0.5 + bird) * 1.5, z, -angle, 1.5, 0, 0, 0, 0, (bird * 0.31) % 1)
    }
    gulls.show(11)
  }

  const keeps = (tall: boolean) => (item: { x: number; z: number }) => {
    if (!site) return true
    if (onLawn(item.x, item.z, tall ? 5 : 2.4)) return false
    if (!tall) return true
    const dx = item.x - site.green.x
    const dz = item.z - site.green.z
    const ahead = dx * Math.sin(site.yaw) + dz * Math.cos(site.yaw)
    const across = Math.abs(dx * Math.cos(site.yaw) - dz * Math.sin(site.yaw))
    return ahead < 0 || ahead > 110 || across > 44
  }

  return { sync, step, keeps, clear, hedges: () => hedges, site: () => site }
}
