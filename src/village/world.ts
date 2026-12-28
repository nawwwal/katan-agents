import * as THREE from 'three'
import type { GameAction, GameDisplayState } from '../game/types'
import type { GamePresentation } from '../game/useGame'
import { settle } from './corners'
import { createGiant, createGround } from './ground'
import { createHomes, FOOTPRINT, type Home } from './homes'
import { createInk, INK_SPAN } from './ink'
import type { Prop } from './blocks/kit'
import { createClouds } from './clouds'
import { createLand, lanePoint, smooth, vertexPoint, type Land } from './land'
import { createAir } from './light'
import { createLife, gateSigns } from './life'
import { createSigns } from './signs'
import { createMeadow } from './meadow'
import { plantOut } from './plant'
import { createPlants } from './plants'
import * as models from './things'
import { createView } from './view'
import { createSea, createSky } from './weather'

export type PlacementMode = 'road' | 'settlement' | 'city' | null

export type VillageProps = {
  game: GameDisplayState
  placementMode: PlacementMode
  pendingAction?: GameAction
  presentation?: GamePresentation
  cinematic?: boolean
  onAction: (action: GameAction) => void
  interactive: boolean
  sending?: boolean
  viewerPlayerId?: string
}

export type Tier = { name: string; step: number; shadow: number; ratio: number; antialias: boolean }

const tierFor = (): Tier => {
  const touch = matchMedia('(pointer: coarse)').matches
  return touch
    ? { name: 'phone', step: 4, shadow: 1024, ratio: 1.5, antialias: true }
    : { name: 'desk', step: 2.6, shadow: 2048, ratio: 2, antialias: true }
}

type Terrain = { land: Land; group: THREE.Group; heightAt: (x: number, z: number) => number; dispose: () => void }

const boardKey = (game: GameDisplayState) => game.board.hexes.map((tile) => `${tile.terrain[0]}${tile.number ?? '-'}`).join('') + game.board.harbors.map((harbor) => harbor.edgeId).join('')

export const createWorld = (host: HTMLElement) => {
  const canvas = document.createElement('canvas')
  host.appendChild(canvas)
  const tier = tierFor()
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: tier.antialias, alpha: false, powerPreference: 'high-performance', stencil: false })
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace
  renderer.toneMapping = THREE.NoToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.info.autoReset = false
  const scene = new THREE.Scene()
  const only = import.meta.env.DEV ? new URLSearchParams(location.search).get('only') : null
  scene.matrixAutoUpdate = false
  const air = createAir()
  const giant = createGiant()
  const sky = createSky(air)
  if (!only || only.includes('k')) scene.add(sky.mesh)
  const homes = createHomes(air)
  if (!only || only.includes('h')) scene.add(homes.group)
  const plants = createPlants(air)
  if (!only || only.includes('p')) scene.add(plants.group)
  const things = models.createThings(air)
  if (!only || only.includes('t')) scene.add(things.group)
  const props: Record<Prop, ReturnType<typeof things.crowd>> = {
    sheep: things.crowd(models.sheep(), 260, 1.7), tractor: things.crowd(models.tractor(), 12, 1.3), trailer: things.crowd(models.trailer(), 12, 1.3),
    bale: things.crowd(models.bale(), 60, 0.9), logs: things.crowd(models.logs(), 24, 0.6), digger: things.crowd(models.digger(), 10, 1.0), dumper: things.crowd(models.dumper(), 10, 1.0),
    turbine: things.crowd(models.turbine(), 8, 0), bench: things.crowd(models.bench(), 60), cabin: things.crowd(models.cabin(), 12, 0.7), trough: things.crowd(models.trough(), 12, 0.5),
    gate: things.crowd(models.gate(), 160, 0.3), signpost: things.crowd(models.signpost(), 40, 0.4), bus: things.crowd(models.stop(), 8, 0.6), pallet: things.crowd(models.pallet(), 40, 0.6),
    stone: things.crowd(models.stone(), 420, 0.3), beehive: things.crowd(models.beehive(), 16, 0.6), stack: things.crowd(models.stack(), 4), car: things.crowd(models.van(), 6, 1.3),
    pots: things.crowd(models.pots(), 90), terrace: things.crowd(models.terrace(), 60, 0.4), washing: things.crowd(models.washing(), 50, 0.4), lamp: things.crowd(models.lamp(), 60), bicycle: things.crowd(models.bicycle(), 50),
    walling: things.crowd(models.walling(), 2600, 0.3), rail: things.crowd(models.rail(), 900, 0.3),
  }
  const life = createLife(things)
  const signs = createSigns(air)
  if (!only || only.includes('t')) scene.add(signs.mesh)
  const ink = createInk(2048)
  const meadow = createMeadow(air, ink.texture, tier.name === 'phone' ? 0.6 : 1)
  if (!only || only.includes('m')) scene.add(meadow.group)
  const clouds = createClouds(renderer, air, tier.name === 'phone' ? 1024 : 2048)

  const sun = new THREE.DirectionalLight(0xffffff, 1)
  sun.castShadow = true
  sun.shadow.mapSize.set(tier.shadow, tier.shadow)
  sun.shadow.bias = 0
  sun.shadow.autoUpdate = true
  scene.add(sun, sun.target)
  air.uShadowTexel.value = 1 / tier.shadow

  let terrain: Terrain | undefined
  let ground = (x: number, z: number) => terrain?.heightAt(x, z) ?? 20
  let village: Home[] = []
  let walls: Array<{ x: number; z: number; yaw: number; length: number; width: number }> = []
  const view = createView((x, z) => ground(x, z), () => walls)
  let told: VillageProps | undefined
  let landKey = ''
  let townKey = ''
  let width = 1
  let height = 1
  let ratio = 1
  let alive = true
  let frame = 0
  let last = performance.now()
  let shadowFit = { x: 1e9, z: 0, reach: 0 }
  const times: number[] = []

  const raise = (game: GameDisplayState) => {
    const t0 = performance.now()
    terrain?.dispose()
    const land = createLand(game.board)
    ink.draw(land, game)
    const mesh = createGround(land, air, ink.texture, giant, tier.step)
    const sea = createSea(land, air)
    const group = new THREE.Group()
    if (!only || only.includes('g')) group.add(mesh)
    if (!only || only.includes('s')) group.add(sea.mesh)
    scene.add(group)
    const heightAt = mesh.userData.heightAt as (x: number, z: number) => number
    terrain = { land, group, heightAt, dispose: () => { scene.remove(group); mesh.geometry.dispose(); mesh.userData.field.dispose(); (mesh.material as THREE.Material).dispose(); sea.dispose() } }
    ground = heightAt
    meadow.lay(mesh.userData.field, mesh.userData.half)
    if (import.meta.env.DEV) console.info('raise', Math.round(performance.now() - t0))
  }

  const populate = (game: GameDisplayState) => {
    if (!terrain) return
    const t0 = performance.now()
    ink.draw(terrain.land, game)
    village = settle(terrain.land, terrain.heightAt, game)
    walls = village.map((home) => ({ x: home.x, z: home.z, yaw: home.yaw, length: FOOTPRINT[home.kind].length * home.scale, width: FOOTPRINT[home.kind].width * home.scale }))
    homes.sync(village, air.uTime.value)
    const stock = plantOut(terrain.land, terrain.heightAt, ink, game, village)
    plants.sync(stock)
    for (const kind of Object.keys(props) as Prop[]) props[kind].fill(stock.props.get(kind) ?? [])
    signs.fill([...life.sync(terrain.land, terrain.heightAt, ink, game, village), ...gateSigns(terrain.land, terrain.heightAt, stock.gates)])
    renderer.shadowMap.needsUpdate = true
    if (import.meta.env.DEV) console.info('populate', Math.round(performance.now() - t0))
  }

  const doorstep = (vertexId: string) => {
    if (!terrain || !told) return undefined
    const board = terrain.land.board
    const pivot = vertexPoint(board, vertexId)
    const lanes = board.vertices[vertexId].edges.map((edgeId) => {
      const start = vertexPoint(board, board.edges[edgeId].vertices[0])
      const forward = Math.hypot(start.x - pivot.x, start.z - pivot.z) < 1
      const at = (metres: number) => lanePoint(board, edgeId, forward ? metres / 72 : 1 - metres / 72)
      const near = at(7)
      const far = at(23)
      const yaw = Math.atan2(far.x - near.x, far.z - near.z)
      return { near, yaw, score: (told!.game.roadOwners[edgeId] ? 2 : 0) + Math.cos(yaw) }
    }).sort((left, right) => right.score - left.score)
    return { x: lanes[0].near.x, z: lanes[0].near.z, yaw: lanes[0].yaw, d: 16, look: 0 }
  }

  const resize = () => {
    const box = host.getBoundingClientRect()
    width = Math.max(1, Math.round(box.width))
    height = Math.max(1, Math.round(box.height))
    ratio = Math.min(devicePixelRatio, tier.ratio, Math.sqrt((tier.name === 'phone' ? 1_500_000 : 5_200_000) / (width * height)))
    renderer.setPixelRatio(ratio)
    renderer.setSize(width, height, false)
    view.fit(width, height, height * (height > width ? 0.2 : 0.19))
  }
  const watcher = new ResizeObserver(resize)
  watcher.observe(host)

  const shade = () => {
    const reach = Math.min(440, Math.max(42, view.now.d * 0.62))
    const forward = Math.min(reach * 0.55, view.now.d * 0.2 + 16)
    const x = view.now.x - Math.sin(view.now.yaw) * forward
    const z = view.now.z - Math.cos(view.now.yaw) * forward
    const wide = reach >= 400
    const cx = wide ? 0 : x
    const cz = wide ? 0 : z
    if (Math.hypot(cx - shadowFit.x, cz - shadowFit.z) > shadowFit.reach * 0.10 || Math.abs(reach / shadowFit.reach - 1) > 0.10) {
      const camera = sun.shadow.camera
      const y = ground(cx, cz)
      const texel = (reach * 2) / tier.shadow
      const snapped = new THREE.Vector3(Math.round(cx / texel) * texel, y, Math.round(cz / texel) * texel)
      sun.target.position.copy(snapped)
      sun.position.copy(snapped).addScaledVector(air.uSun.value, 700)
      sun.target.updateMatrixWorld()
      sun.updateMatrixWorld()
      camera.left = camera.bottom = -reach
      camera.right = camera.top = reach
      camera.near = 200
      camera.far = 1250
      camera.updateProjectionMatrix()
      shadowFit = { x: cx, z: cz, reach }
      renderer.shadowMap.needsUpdate = true
    }
  }

  const paint = () => {
    air.uRise.value = smooth(90, 460, view.now.d)
    air.uFog.value.w = 20 + view.now.d * 0.86
    air.uFocus.value.set(view.camera.position.x, 0, view.camera.position.z)
    const reachOut = Math.hypot(view.camera.position.x, view.camera.position.z) + 460
    const rim = Math.sqrt(Math.max(1, view.camera.position.y) / air.uGlobe.value + reachOut * reachOut)
    air.uDip.value = Math.sin(Math.atan(2 * air.uGlobe.value * (rim - reachOut)))
    shade()
    meadow.follow(view.camera.position, view.now.yaw, view.now.d)
    plants.focus(view.camera.position, view.now.d)
    renderer.info.reset()
    renderer.render(scene, view.camera)
    if (sun.shadow.map) {
      air.uShadowMap.value = sun.shadow.map.texture
      air.uShadowMatrix.value.copy(sun.shadow.matrix)
    }
  }

  const step = (dt: number) => {
    air.uTime.value += dt
    if (terrain && clouds.bake()) sky.cloudy.value = Math.min(1, sky.cloudy.value + dt * 0.8)
    view.step(dt)
    life.step(air.uTime.value, view.now.d < 240)
    if (view.now.d < 240) renderer.shadowMap.needsUpdate = true
  }

  const tick = (at: number) => {
    if (!alive) return
    frame = requestAnimationFrame(tick)
    const dt = Math.min(0.05, (at - last) / 1000)
    last = at
    step(dt)
    if (!renderer.getContext().isContextLost()) paint()
    times.push(at)
    if (times.length > 240) times.shift()
  }

  const sync = (next: VillageProps) => {
    told = next
    const key = boardKey(next.game)
    if (key !== landKey) {
      landKey = key
      townKey = ''
      homes.reset()
      raise(next.game)
    }
    const town = JSON.stringify([next.game.roadOwners, next.game.buildings])
    if (town !== townKey) {
      townKey = town
      populate(next.game)
    }
  }

  resize()
  frame = requestAnimationFrame(tick)

  if (import.meta.env.DEV) {
    Object.assign(window, {
      village: {
        doorstep, air, view, renderer, scene, tier, homes: () => village, ground: (x: number, z: number) => ground(x, z), land: () => terrain?.land,
        look: (pose: Parameters<typeof view.fly>[0]) => { view.fly(pose); view.settle() },
        shoot: (seconds = 0) => { for (let index = 0; index < seconds * 30; index += 1) step(1 / 30); shadowFit.x = 1e9; paint(); paint(); return canvas.toDataURL('image/jpeg', 0.9) },
        size: (w: number, h: number, dpr = 1) => { renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); view.fit(w, h, h * (h > w ? 0.2 : 0.19)); view.settle() },
        snap: async (name: string, pose: Parameters<typeof view.fly>[0], clay = 0, w = 1440, h = 900, seconds = 0.5) => {
          air.uClay.value = clay
          renderer.setPixelRatio(1)
          renderer.setSize(w, h, false)
          view.fit(w, h, h * (h > w ? 0.2 : 0.19))
          clouds.bake(99)
          sky.cloudy.value = 1
          view.fly(pose)
          view.settle()
          for (let index = 0; index < seconds * 30; index += 1) step(1 / 30)
          shadowFit.x = 1e9
          paint()
          paint()
          await fetch(`http://127.0.0.1:8799/${name}.jpg`, { method: 'POST', body: canvas.toDataURL('image/jpeg', 0.92) })
          return `${renderer.info.render.calls} calls ${renderer.info.render.triangles} tris`
        },
        cost: () => ({ ...renderer.info.render }),
        pace: () => times.slice(1).map((value, index) => value - times[index]),
      },
    })
  }

  return {
    sync,
    dispose: () => {
      alive = false
      cancelAnimationFrame(frame)
      watcher.disconnect()
      terrain?.dispose()
      homes.dispose()
      plants.dispose()
      things.dispose()
      signs.dispose()
      sky.dispose()
      clouds.dispose()
      meadow.dispose()
      ink.dispose()
      renderer.dispose()
      canvas.remove()
    },
  }
}

export { INK_SPAN }
