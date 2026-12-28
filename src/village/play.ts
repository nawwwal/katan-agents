import * as THREE from 'three'
import type { GameAction, GameDisplayState, PlayerColor, Resource } from '../game/types'
import { fleece, log, brick, rock, sheaf } from './bed'
import type { Giant } from './ground'
import { WASH } from './homes'
import { edgePoints, lanePoint, METRES, smooth, vertexPoint, type Land } from './land'
import { POOLS, type Air } from './light'
import { BLOSSOM } from './plants'
import { createMarks, type Mark } from './marks'
import { createStrider } from './strider'
import { table } from './table'
import * as models from './things'
import type { Stand, Things } from './things'
import type { VillageProps } from './world'

const dyed = (color: PlayerColor) => BLOSSOM[color].map((part, index) => part * (color === 'ivory' ? 0.92 : index ? 0.55 : 0.74)) as [number, number, number]

type Goal = { id: string; action: GameAction; x: number; y: number; z: number; hex: boolean; yaw?: number }
type Parcel = { resource: Resource; from: THREE.Vector3; to: THREE.Vector3; at: number; long: number }

const idOf = (action: GameAction) => ('vertexId' in action ? action.vertexId : 'edgeId' in action ? action.edgeId : 'hexId' in action ? action.hexId : '')
export const TOSS = 0.95

export const goalsFor = (props: VillageProps) => {
  const { game, placementMode, interactive } = props
  if (!interactive) return []
  return game.legalActions.filter((action) => action.type === 'place-settlement' || action.type === 'place-road' || action.type === 'move-robber'
    || (action.type === 'build-settlement' && placementMode === 'settlement')
    || (action.type === 'build-city' && placementMode === 'city')
    || (action.type === 'build-road' && (placementMode === 'road' || game.phase === 'road-building')))
}

export type Play = ReturnType<typeof createPlay>

export const createPlay = (air: Air, things: Things, giant: Giant, camera: THREE.PerspectiveCamera) => {
  const stakes = things.crowd(models.stake(), 80, 0, false)
  const marks = createMarks(air)
  things.group.add(marks.mesh)
  const roller = things.crowd(models.roller(), 2, 1.4)
  const framed = things.crowd(models.framing(), 1)
  const strider = createStrider(air, giant)
  things.group.add(strider.mesh)
  const parcels: Record<Resource, ReturnType<Things['crowd']>> = { grain: things.crowd(sheaf(), 24), wool: things.crowd(fleece(), 24), lumber: things.crowd(log(), 24), brick: things.crowd(brick(), 24), ore: things.crowd(rock(), 24) }
  let land: Land | undefined
  let heightAt: (x: number, z: number) => number = () => 20
  let goals: Goal[] = []
  let props: VillageProps | undefined
  let tint: PlayerColor = 'coral'
  let hovered: string | undefined
  let carried: THREE.Vector3 | undefined
  let heard = -1
  let clock = 0
  let sunny: { spots: Array<{ x: number; z: number }>; at: number; long: number } | undefined
  let laying: { edgeId: string; from: THREE.Vector2; to: THREE.Vector2; flip: boolean; at: number; long: number } | undefined
  let flying: Parcel[] = []
  let walk: { from: THREE.Vector2; to: THREE.Vector2; at: number; long: number } | undefined
  let robberHex = ''
  const robberAt = new THREE.Vector2()
  let gloom = 0
  let risen = 0
  let pace = 0
  let storm = 0
  let hush = 0
  let party = 0
  const grown = new Map<string, number>()
  const probe = new THREE.Vector3()

  const project = (x: number, y: number, z: number, width: number, height: number) => {
    probe.set(x, y, z).project(camera)
    return { x: (probe.x * 0.5 + 0.5) * width, y: (0.5 - probe.y * 0.5) * height, front: probe.z < 1 }
  }
  const stand = (tile: { x: number; z: number; number?: number }) => new THREE.Vector2(tile.x * METRES, tile.z * METRES + 10)
  const centre = (hexId: string) => {
    const plot = land?.plots.find((item) => item.tile.id === hexId)
    return plot ? new THREE.Vector3(plot.x, heightAt(plot.x, plot.z), plot.z) : undefined
  }

  const ground = (next: Land, height: (x: number, z: number) => number, game: GameDisplayState) => {
    land = next
    heightAt = height
    const tile = game.board.hexes.find((item) => item.id === game.board.robberHexId)
    robberHex = game.board.robberHexId
    if (tile) robberAt.copy(stand(tile))
    walk = undefined
    heard = props?.presentation?.revision ?? -1
  }

  const place = (action: GameAction, buildings: GameDisplayState['buildings']): Goal | undefined => {
    if (!land) return undefined
    const id = idOf(action)
    if ('vertexId' in action) {
      const at = vertexPoint(land.board, action.vertexId)
      return { id, action, x: at.x, y: heightAt(at.x, at.z), z: at.z, hex: false }
    }
    if ('edgeId' in action) {
      const [first, second] = land.board.edges[action.edgeId].vertices
      const middle = 0.5 + (buildings[first] ? 0.07 : 0) - (buildings[second] ? 0.07 : 0)
      const at = lanePoint(land.board, action.edgeId, middle)
      const a = lanePoint(land.board, action.edgeId, 0.35)
      const b = lanePoint(land.board, action.edgeId, 0.65)
      return { id, action, x: at.x, y: heightAt(at.x, at.z), z: at.z, hex: false, yaw: Math.atan2(b.x - a.x, b.z - a.z) }
    }
    const at = centre(id)
    return at ? { id, action, x: at.x, y: at.y, z: at.z, hex: true } : undefined
  }

  const porch = (game: GameDisplayState, playerId: string) => {
    const home = Object.entries(game.buildings).filter(([, building]) => building.playerId === playerId).map(([vertexId]) => vertexPoint(land!.board, vertexId))
    const nearest = home.sort((left, right) => Math.hypot(left.x - robberAt.x, left.z - robberAt.y) - Math.hypot(right.x - robberAt.x, right.z - robberAt.y))[0]
    return nearest ? new THREE.Vector3(nearest.x, heightAt(nearest.x, nearest.z) + 6, nearest.z) : undefined
  }

  const hand = (next: VillageProps) => {
    const deltas = Object.entries(next.presentation?.resourceDeltas ?? {})
    const gave = deltas.flatMap(([id, change]) => Object.entries(change).filter(([, count]) => (count ?? 0) < 0).map(([resource, count]) => ({ id, resource: resource as Resource, count: -(count ?? 0) })))
    for (const gift of gave) {
      const taker = deltas.find(([id, change]) => id !== gift.id && (change[gift.resource] ?? 0) > 0)?.[0]
      const from = porch(next.game, gift.id)
      const to = taker ? porch(next.game, taker) : undefined
      if (!from || !to) continue
      for (let count = 0; count < Math.min(4, gift.count); count += 1) flying.push({ resource: gift.resource, from, to, at: clock + 0.1 + flying.length * 0.12, long: 1.7 })
    }
  }

  const listen = (next: VillageProps, delta: Array<string | undefined>) => {
    const news = next.presentation
    if (!land || !news || news.revision === heard) return 0
    heard = news.revision
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (news.actionType === 'roll-dice' && next.game.lastRoll) {
      const sum = next.game.lastRoll[0] + next.game.lastRoll[1]
      const wait = calm ? 0 : TOSS
      const paid = land.plots.filter((plot) => plot.tile.number === sum && plot.tile.id !== next.game.board.robberHexId).slice(0, POOLS)
      if (paid.length) sunny = { spots: paid.map((plot) => ({ x: plot.x, z: plot.z })), at: clock + wait, long: 4.4 }
      if (!calm) for (const plot of paid) {
        const resource = plot.terrain as Resource
        const corners = Object.entries(next.game.buildings).filter(([vertexId]) => land!.board.vertices[vertexId].hexes.includes(plot.tile.id))
        for (const [vertexId, building] of corners) {
          if (!news.resourceDeltas[building.playerId]?.[resource]) continue
          const at = vertexPoint(land.board, vertexId)
          for (let count = 0; count < (building.type === 'city' ? 2 : 1); count += 1) flying.push({
            resource, from: new THREE.Vector3(plot.x + (at.x - plot.x) * 0.52 + count * 6, heightAt(plot.x + (at.x - plot.x) * 0.52, plot.z + (at.z - plot.z) * 0.52), plot.z + (at.z - plot.z) * 0.52), to: new THREE.Vector3(at.x, heightAt(at.x, at.z) + 6, at.z), at: clock + wait + 0.35 + count * 0.22, long: 1.25,
          })
        }
      }
      return wait
    }
    if (!calm) hand(next)
    const edgeId = delta[0]
    if (edgeId && !calm) {
      const owner = next.game.roadOwners[edgeId]
      const [a, b] = land.board.edges[edgeId].vertices
      const linked = (vertexId: string) => next.game.buildings[vertexId]?.playerId === owner || land!.board.vertices[vertexId].edges.some((id) => id !== edgeId && next.game.roadOwners[id] === owner)
      const flip = !linked(a) && linked(b)
      const p = vertexPoint(land.board, flip ? b : a)
      const q = vertexPoint(land.board, flip ? a : b)
      laying = { edgeId, from: new THREE.Vector2(p.x, p.z), to: new THREE.Vector2(q.x, q.z), flip, at: clock, long: 2.3 }
    }
    return 0
  }

  const sync = (next: VillageProps) => {
    props = next
    const actor = next.game.players.find((player) => player.id === next.viewerPlayerId) ?? next.game.players[0]
    tint = actor?.color ?? 'coral'
    goals = goalsFor(next).flatMap((action) => place(action, next.game.buildings) ?? [])
    const asked = next.pendingAction && !goals.some((goal) => goal.id === idOf(next.pendingAction!)) ? place(next.pendingAction, next.game.buildings) : undefined
    if (asked) goals.push(asked)
    if (hovered && !goals.some((goal) => goal.id === hovered)) hovered = undefined
    if (next.game.board.robberHexId !== robberHex) {
      robberHex = next.game.board.robberHexId
      const tile = next.game.board.hexes.find((item) => item.id === robberHex)
      if (tile) {
        const to = stand(tile)
        const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
        walk = { from: robberAt.clone(), to, at: clock, long: calm ? 0.01 : Math.min(3.2, 1.2 + robberAt.distanceTo(to) / 130) }
      }
    }
  }

  const nearest = (px: number, py: number, width: number, height: number, reach: number) => {
    let best: Goal | undefined
    let least = reach
    for (const goal of goals) {
      if (goal.hex) continue
      const away = camera.position.distanceTo(probe.set(goal.x, goal.y, goal.z))
      for (const lift of [0, 3.6, 7]) {
        const at = project(goal.x, goal.y + lift * Math.max(0.35, away * 0.0082), goal.z, width, height)
        if (!at.front) continue
        const gap = Math.hypot(at.x - px, at.y - py)
        if (gap < least) { least = gap; best = goal }
      }
    }
    return best
  }
  const shows = (goal: Goal, width: number, height: number) => {
    const at = project(goal.x, goal.y + 2, goal.z, width, height)
    return at.front && at.x > 20 && at.x < width - 20 && at.y > 150 && at.y < height - 150
  }
  const hexAt = (spot: THREE.Vector3 | undefined) => {
    if (!spot) return undefined
    let best: Goal | undefined
    let least = METRES * 0.95
    for (const goal of goals) if (goal.hex) {
      const gap = Math.hypot(goal.x - spot.x, goal.z - spot.z)
      if (gap < least) { least = gap; best = goal }
    }
    return best
  }

  const pose = (stride: number, lean: number) => {
    const reach = 1 - 0.34 * risen
    const s = Math.sin(stride)
    const c = Math.cos(stride)
    const joints: Array<[number, number]> = [
      [lean * 0.05, -0.42], [lean * 0.04, -0.24], [0, 0.02],
      [(-0.24 - s * 0.03) * reach, -0.17 + 0.03 * risen], [(-0.40 - s * 0.06) * reach, -0.24 + c * 0.03],
      [(0.24 - s * 0.03) * reach, -0.17 + 0.03 * risen], [(0.40 - s * 0.06) * reach, -0.24 - c * 0.03],
      [-0.12 + s * 0.09, 0.20 - Math.max(0, c) * 0.03], [-0.15 + s * 0.17, 0.44 - Math.max(0, c) * 0.06],
      [0.12 - s * 0.09, 0.20 - Math.max(0, -c) * 0.03], [0.15 - s * 0.17, 0.44 - Math.max(0, -c) * 0.06],
    ]
    joints.forEach(([x, y], index) => giant.uGiantJoint.value[index].set(x, y))
  }

  const step = (dt: number, reduced: boolean) => {
    clock += dt
    if (!props || !land) return
    const robbing = goals.some((goal) => goal.hex)
    const pending = props.pendingAction ? idOf(props.pendingAction) : undefined
    const focus = pending ?? table.hint ?? hovered
    const flags: Stand[] = []
    const rings: Mark[] = []
    const crowd = goals.length > 24 ? 0.62 : 1
    const site: Stand[] = []
    const eye = Math.atan2(camera.position.x, camera.position.z)
    for (const goal of goals) {
      if (goal.hex) continue
      const away = camera.position.distanceTo(probe.set(goal.x, goal.y, goal.z))
      if (goal.id === pending && goal.yaw === undefined) site.push({ x: goal.x, y: goal.y, z: goal.z, yaw: eye - 0.42, size: Math.max(1.7, away * 0.0066) * smooth(0, 1, grown.get(goal.id) ?? 0), tint: WASH[tint], seed: 0.3 })
      const wish = goal.id === pending ? 1.3 : pending ? 0.62 * crowd : goal.id === focus ? 1.3 : crowd
      const was = grown.get(goal.id) ?? 0
      const now = was + (wish - was) * (1 - Math.exp(-dt * 13))
      grown.set(goal.id, now)
      const size = Math.max(0.35, away * 0.0082) * now
      if (!(goal.id === pending && goal.yaw === undefined)) flags.push({ x: goal.x, y: goal.y - 0.1, z: goal.z, yaw: eye, size, tint: dyed(tint), seed: (goal.x * 0.013 + goal.z * 0.017) % 1 < 0 ? 0.4 : (goal.x * 0.013 + goal.z * 0.017) % 1 })
    }
    for (const goal of goals) {
      if (goal.hex) continue
      if (goal.id === pending && goal.yaw === undefined) continue
      const now = grown.get(goal.id) ?? 0
      const strength = goal.id === focus ? 1 : pending ? 0.35 : 0.86
      const away = camera.position.distanceTo(probe.set(goal.x, goal.y, goal.z))
      const wide = goal.yaw === undefined ? Math.max(5, Math.min(24, away * 0.04)) * now : Math.max(4.4, Math.min(12, away * 0.021)) * now
      rings.push({ x: goal.x, y: goal.y + 0.35, z: goal.z, yaw: goal.yaw ?? 0, wide, long: goal.yaw === undefined ? wide : 38, solid: 1, strength: strength * Math.min(1, now * 1.5), tint: BLOSSOM[tint] })
    }
    for (const goal of goals) {
      if (!goal.hex) continue
      const wish = goal.id === focus ? 1.5 : focus ? 0.8 : 1
      const was = grown.get(goal.id) ?? 0
      const now = was + (wish - was) * (1 - Math.exp(-dt * 10))
      grown.set(goal.id, now)
      const x = goal.x + METRES * 0.42
      const z = goal.z - METRES * 0.16
      const ground = heightAt(x, z)
      flags.push({ x, y: ground - 0.1, z, yaw: eye, size: camera.position.distanceTo(probe.set(x, ground, z)) * 0.0052 * now, tint: dyed(tint), seed: Math.abs(goal.x * 0.013 + goal.z * 0.017) % 1 })
    }
    if (!goals.length) grown.clear()
    const winner = props.game.phase === 'game-over' ? props.game.winnerId : undefined
    if (winner) {
      party = Math.min(1, party + dt * (reduced ? 9 : 0.45))
      const color = props.game.players.find((player) => player.id === winner)?.color ?? 'coral'
      const yards = Object.entries(props.game.buildings).filter(([, building]) => building.playerId === winner).map(([vertexId]) => vertexPoint(land!.board, vertexId))
      yards.forEach((yard, index) => {
        for (let pole = 0; pole < 6; pole += 1) {
          const turn = (pole / 6) * Math.PI * 2 + index
          const x = yard.x + Math.cos(turn) * 13
          const z = yard.z + Math.sin(turn) * 13
          const up = smooth(0, 0.35, party * 1.6 - index * 0.07 - pole * 0.02)
          if (up > 0) flags.push({ x, y: heightAt(x, z) - 0.1, z, yaw: 0, size: Math.max(0.8, camera.position.distanceTo(probe.set(x, 20, z)) * 0.0068) * up, tint: dyed(color), seed: (pole * 0.17 + index * 0.31) % 1 })
        }
        if (index < POOLS) air.uPool.value[index].set(yard.x, yard.z, 74, smooth(0, 0.8, party))
      })
    } else party = 0
    framed.fill(site)
    stakes.fill(flags)
    marks.fill(rings)

    if (sunny) {
      const age = clock - sunny.at
      const strength = age < 0 ? 0 : smooth(0, 0.45, age) * (1 - smooth(sunny.long - 1.5, sunny.long, age))
      sunny.spots.forEach((spot, index) => air.uPool.value[index].set(spot.x, spot.z, 72, strength * 1.55))
      for (let index = sunny.spots.length; index < POOLS; index += 1) air.uPool.value[index].w = 0
      storm += ((age < 0 ? 0.6 : strength) - storm) * (1 - Math.exp(-dt * 5))
      if (age > sunny.long) { sunny = undefined; for (const pool of air.uPool.value) pool.w = 0 }
    } else storm += ((props.game.phase === 'move-robber' ? 0.7 : 0) - storm) * (1 - Math.exp(-dt * 3))
    hush += ((sunny && clock > sunny.at ? 1 - smooth(sunny.long - 1.3, sunny.long, clock - sunny.at) : 0) - hush) * (1 - Math.exp(-dt * 6))
    air.uHush.value = hush * 1.28
    air.uCloud.value = (0.56 + 0.40 * storm) * (1 - 0.8 * party)

    const lists: Record<Resource, Stand[]> = { grain: [], wool: [], lumber: [], brick: [], ore: [] }
    flying = flying.filter((item) => clock < item.at + item.long)
    for (const item of flying) {
      const t = (clock - item.at) / item.long
      if (t < 0) continue
      const ease = t * t * (3 - 2 * t)
      const x = item.from.x + (item.to.x - item.from.x) * ease
      const z = item.from.z + (item.to.z - item.from.z) * ease
      const away = camera.position.distanceTo(item.to)
      const size = Math.max(0.6, away * 0.0125) * smooth(0, 0.16, t) * (1 - smooth(0.88, 1, t))
      lists[item.resource].push({ x, y: item.from.y + (item.to.y - item.from.y) * ease + Math.sin(t * Math.PI) * (12 + away * 0.05), z, yaw: t * 5, size, seed: 0.5 })
    }
    for (const resource of Object.keys(lists) as Resource[]) parcels[resource].fill(lists[resource])

    if (laying) {
      const t = (clock - laying.at) / laying.long
      if (t >= 1) { laying = undefined; air.uLaid.value = 1; roller.fill([]) }
      else {
        const along = 0.04 + smooth(0, 1, t) * 0.92 
        air.uLay.value.set(laying.from.x, laying.from.y, laying.to.x, laying.to.y)
        air.uLaid.value = along
        const at = lanePoint(land.board, laying.edgeId, laying.flip ? 1 - along : along)
        const ahead = lanePoint(land.board, laying.edgeId, laying.flip ? 1 - along - 0.01 : along + 0.01)
        roller.fill([{ x: at.x, y: heightAt(at.x, at.z), z: at.z, yaw: Math.atan2(ahead.x - at.x, ahead.z - at.z), size: 1.2, tint: WASH[tint] }])
      }
    }

    const candidate = robbing ? carried && hovered ? hovered : focus : undefined
    let lean = 0
    let moving = 0
    if (walk) {
      const t = Math.min(1, (clock - walk.at) / walk.long)
      const ease = t * t * (3 - 2 * t)
      const before = robberAt.x
      robberAt.lerpVectors(walk.from, walk.to, ease)
      moving = t < 1 ? 1 : 0
      lean = Math.sign(robberAt.x - before)
      pace += dt * 5.6 * moving
      if (t >= 1) walk = undefined
    }
    pose(moving ? pace : robbing ? -1.35 + (reduced ? 0 : Math.sin(clock * 0.9) * 0.16) : reduced ? 0.6 : 0.6 + Math.sin(clock * 0.5) * 0.06, lean)
    const spot = carried ?? undefined
    const upright = robbing || moving || spot ? 1 : 0
    risen += (upright - risen) * (1 - Math.exp(-dt * (reduced ? 30 : upright ? 7 : 3)))
    const sx = spot ? spot.x : robberAt.x
    const sz = spot ? spot.z : robberAt.y
    giant.uGiant.value.set(sx, sz, 66, 1 - smooth(0, 0.7, risen))
    const near = camera.position.distanceTo(probe.set(sx, 30, sz))
    const hop = moving && !reduced ? Math.abs(Math.sin(pace)) * 3 : robbing && !reduced ? Math.sin(clock * 2) * 0.8 : 0
    strider.put(sx, heightAt(sx, sz) + hop, sz, Math.max(46, Math.min(112, near * 0.132)) * (0.55 + 0.45 * smooth(0, 1, risen)) * (spot ? 1.1 : 1), Math.atan2(camera.position.x - sx, camera.position.z - sz), smooth(0.05, 0.8, risen))
    const dark = candidate ? centre(candidate) : centre(robberHex)
    if (dark) {
      const same = Math.hypot(air.uGloom.value.x - dark.x, air.uGloom.value.y - dark.z) < 2
      const wish = same && !moving ? (candidate && candidate !== robberHex ? 0.64 : 0.8) : 0
      gloom += (wish - gloom) * (1 - Math.exp(-dt * (candidate ? 12 : 5)))
      if (!same && gloom < 0.06) air.uGloom.value.set(dark.x, dark.z, METRES * 0.866, 0)
      air.uGloom.value.w = gloom
    }
  }

  return {
    ground, sync, listen, step,
    goals: () => goals,
    shows,
    hover: (goal: Goal | undefined) => { hovered = goal?.id },
    nearest, hexAt, project,
    carry: (spot: THREE.Vector3 | undefined) => { carried = spot },
    robberNear: (spot: THREE.Vector3 | undefined) => Boolean(spot && goals.some((goal) => goal.hex) && Math.hypot(spot.x - robberAt.x, spot.z - robberAt.y) < 34),
    pending: () => { const id = props?.pendingAction && idOf(props.pendingAction); return id ? goals.find((goal) => goal.id === id) : undefined },
    settle: () => { if (laying) laying.at = -99 },
    dispose: strider.dispose,
    span: (edgeId: string) => (land ? edgePoints(land.board, edgeId).length : 0),
  }
}
