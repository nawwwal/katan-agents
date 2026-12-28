import * as THREE from 'three'
import { DRAWN } from './drawn'
import type { GameAction, GameDisplayState } from '../game/types'
import type { GamePresentation } from '../game/useGame'
import { before, clearance, inView, landing, settle } from './corners'
import { createGiant, createGround } from './ground'
import { createHomes, FOOTPRINT, type Home } from './homes'
import { createInk, INK_SPAN } from './ink'
import type { Prop } from './blocks/kit'
import { createClouds } from './clouds'
import { createLand, lanePoint, seeded, smooth, type Land } from './land'
import { createAir } from './light'
import { createLife, fieldFlags, gateSigns } from './life'
import { createSigns } from './signs'
import { createMeadow } from './meadow'
import { plantOut } from './plant'
import { BLOSSOM, createPlants, type Plant } from './plants'
import { createScans } from './scans'
import * as models from './things'
import type { Stand } from './things'
import { createView, type Pose } from './view'
import { createSea, createSky } from './weather'
import { bedLayout, createBed, type BedNews } from './bed'
import { createHands } from './hands'
import { createPicture, slice, type Finish } from './picture'
import { createFeast } from './feast'
import { gardens } from './gardens'
import { createPlay } from './play'
import { table } from './table'
import { currentActorId } from '../game/engine'
import { visibleScore } from '../game/room'
import { scape } from '../audio/scape'

const REACH: Partial<Record<Prop, [reach: number, slope: number]>> = { washing: [2.6, 0.5], sheep: [0.6, 0.5], stone: [0.7, 9], bale: [0.7, 0.6], bench: [0.8, 0.5], terrace: [2, 1.6] }
const grounded = (kind: Prop, stands: Stand[], heightAt: (x: number, z: number) => number) => {
  const print = REACH[kind]
  if (!print) return stands
  return stands.flatMap((stand) => {
    const reach = print[0] * (stand.size ?? 1)
    const levels = [0, 1, 2, 3].map((turn) => heightAt(stand.x + Math.cos(stand.yaw + (turn * Math.PI) / 2) * reach, stand.z - Math.sin(stand.yaw + (turn * Math.PI) / 2) * reach))
    const low = Math.min(...levels)
    if (Math.max(...levels) - low > print[1]) return []
    return kind === 'terrace' ? stand : { ...stand, y: low }
  })
}
const TALL = new Set<Prop>(['bus', 'terrace', 'lamp', 'signpost', 'washing', 'cabin', 'stack', 'turbine', 'digger', 'dumper'])

export type PlacementMode = 'road' | 'settlement' | 'city' | null

export type VillageProps = {
  game: GameDisplayState
  placementMode: PlacementMode
  pendingAction?: GameAction
  presentation?: GamePresentation
  cinematic?: boolean
  word?: string
  onAction: (action: GameAction) => void
  onConfirm?: () => void
  interactive: boolean
  sending?: boolean
  viewerPlayerId?: string
}

export type Tier = { name: string; step: number; shadow: number; ratio: number; finish: Finish }

const tierFor = (): Tier => {
  const touch = matchMedia('(pointer: coarse)').matches
  return touch
    ? { name: 'phone', step: 3.2, shadow: 1024, ratio: 1.5, finish: { samples: 4, contact: false, levels: 4 } }
    : { name: 'desk', step: 2.05, shadow: DRAWN ? 2048 : 4096, ratio: 2, finish: { samples: 4, contact: !DRAWN, levels: DRAWN ? 0 : 6 } }
}

type Terrain = { land: Land; group: THREE.Group; heightAt: (x: number, z: number) => number; dispose: () => void }

const boardKey = (game: GameDisplayState) => game.board.hexes.map((tile) => `${tile.terrain[0]}${tile.number ?? '-'}`).join('') + game.board.harbors.map((harbor) => harbor.edgeId).join('')

export const createWorld = (host: HTMLElement) => {
  const canvas = document.createElement('canvas')
  host.appendChild(canvas)
  const tier = tierFor()
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false })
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
  const scans = createScans(renderer, tier.name === 'phone')
  const plants = createPlants(air, scans, tier.name === 'phone')
  if (!only || only.includes('p')) scene.add(plants.group)
  const things = models.createThings(air)
  if (!only || only.includes('t')) scene.add(things.group)
  const props: Record<Prop, ReturnType<typeof things.crowd>> = {
    sheep: things.crowd(models.sheep(), 260, 3.2), tractor: things.crowd(models.tractor(), 12, 1.3), trailer: things.crowd(models.trailer(), 12, 1.3),
    bale: things.crowd(models.bale(), 60, 0.9), logs: things.crowd(models.logs(), 24, 0.6), digger: things.crowd(models.digger(), 10, 1.0), dumper: things.crowd(models.dumper(), 10, 1.0),
    turbine: things.crowd(models.turbine(), 8, 0), bench: things.crowd(models.bench(), 60), cabin: things.crowd(models.cabin(), 12, 0.7), trough: things.crowd(models.trough(), 12, 0.5),
    gate: things.crowd(models.gate(), 160, 0.3), signpost: things.crowd(models.signpost(), 40, 0.4), bus: things.crowd(models.stop(), 8, 0.6), pallet: things.crowd(models.pallet(), 40, 0.6),
    stone: things.crowd(models.stone(), 420, 0.3), beehive: things.crowd(models.beehive(), 16, 0.6), stack: things.crowd(models.stack(), 4), car: things.crowd(models.van(), 6, 1.3),
    pots: things.crowd(models.pots(), 90), terrace: things.crowd(models.terrace(), 60, 0.4), washing: things.crowd(models.washing(), 50, 0.4), lamp: things.crowd(models.lamp(), 60), bicycle: things.crowd(models.bicycle(), 50),
    walling: things.crowd(models.walling(), 2600, 0.3), rail: things.crowd(models.rail(), 900, 0.3),
  }
  const life = createLife(things)
  const feast = createFeast(things, tier.name === 'phone')
  const signs = createSigns(air)
  if (!only || only.includes('t')) scene.add(signs.mesh)
  const ink = createInk(2048)
  const meadow = createMeadow(air, ink.texture, tier.name === 'phone' ? 0.6 : 1)
  if (!only || only.includes('m')) scene.add(meadow.group)
  const picture = createPicture(renderer, air, tier.finish)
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
  const play = createPlay(air, things, giant, view.camera)
  const bed = createBed(air, host.closest('.game-shell'))
  const reducing = matchMedia('(prefers-reduced-motion: reduce)')
  let shown = 0
  let stirred = 0
  let resting = false
  let folded = 0
  let settled = false
  let holdUntil = 0
  let bedKey = ''
  let roads = new Set<string>()
  let strain = 0
  let easing = 1
  let calm = 0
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
  const born = performance.now()

  const raise = (game: GameDisplayState) => {
    const t0 = performance.now()
    terrain?.dispose()
    const land = createLand(game.board)
    ink.draw(land, game, told?.word)
    const mesh = createGround(land, air, ink.texture, giant, tier.step, scans)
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

  const won = (game: GameDisplayState) => game.phase === 'game-over' && Boolean(game.winnerId) && !told?.word

  const populate = (game: GameDisplayState) => {
    if (!terrain) return
    const t0 = performance.now()
    ink.draw(terrain.land, game, told?.word)
    village = settle(terrain.land, terrain.heightAt, game)
    walls = village.map((home) => ({ x: home.x, z: home.z, yaw: home.yaw, length: FOOTPRINT[home.kind].length * home.scale, width: FOOTPRINT[home.kind].width * home.scale }))
    homes.sync(village, air.uTime.value)
    if (won(game)) feast.sync(terrain.land, terrain.heightAt, game, village)
    else feast.clear()
    const stock = plantOut(terrain.land, terrain.heightAt, ink, game, village)
    const views = told?.word ? [] : Object.keys(game.buildings).map((vertexId) => landing(terrain!.land, terrain!.heightAt, game, vertexId))
    gardens(terrain.land, terrain.heightAt, ink, game, village, views, stock, told?.viewerPlayerId)
    const eyes = views.map((view) => view.eye)
    const clear = (open: number, far: number) => (item: { x: number; z: number }) => views.every((view) => !inView(view, item.x, item.z, open, far, 1.6))
    const apart = (reach: number) => (item: { x: number; z: number }) => eyes.every((eye) => Math.hypot(eye.x - item.x, eye.z - item.z) > reach)
    const aloft = (item: { x: number; z: number }) => views.every((view) => { const { ahead, across } = before(view, item.x, item.z); return ahead > -5 || ahead < -48 || Math.abs(across) > 15 })
    const lowered = (tall: number) => (plant: Plant) => {
      let room = 1e9
      for (const home of village) {
        const front = plant.z - home.z
        if (front < 1 || front > 46 || Math.abs(plant.x - home.x) > 10) continue
        room = Math.min(room, home.y + 3.2 + front * 0.46 - plant.y)
      }
      const size = Math.min(plant.size, room / tall)
      return size === plant.size ? plant : size < 0.3 ? [] : { ...plant, size }
    }
    stock.trees = stock.trees.filter(feast.keeps(true)).filter(aloft).filter(apart(12)).filter(clear(0.24, 110)).flatMap(lowered(8.5))
    stock.pines = stock.pines.filter(feast.keeps(true)).filter(aloft).filter(apart(6)).filter(clear(0.24, 110)).flatMap(lowered(14))
    stock.shrubs = stock.shrubs.filter(feast.keeps(false)).filter(apart(3))
    stock.hedges = stock.hedges.filter((item) => views.every((view) => { const { ahead, across } = before(view, item.x, item.z); return ahead < 2.4 || ahead > 7.4 || across < 1.2 || across > 5 }))
    for (const view of views) {
      if (!view.plot || view.plot.terrain === 'brick') continue
      const roll = seeded(`${terrain.land.seed}/stand/${view.vertexId}`)
      const side = Math.cos(view.yaw) > 0.9 ? 1 : Math.sin(view.yaw) < 0 ? 1 : -1
      for (let tries = 0, stood = 0; tries < 90 && stood < 22; tries += 1) {
        const ahead = 46 + roll() * 44
        const across = side * ahead * (0.27 + roll() * 0.26)
        const x = view.eye.x - Math.sin(view.yaw) * ahead + Math.cos(view.yaw) * across
        const z = view.eye.z - Math.cos(view.yaw) * ahead - Math.sin(view.yaw) * across
        const { track, numeral } = ink.read(x, z)
        if (track > 0.1 || numeral > 0.05 || [5, 10, 15, 20, 25].some((step) => ink.read(x, z - step).numeral > 0.08) || terrain.land.nearest(x, z).depth < 3 || terrain.land.nearest(x, z).plot.tile.id === game.board.robberHexId || clearance(village, x, z) < 4) continue
        stock.pines.push({ x, y: terrain.heightAt(x, z) - 0.1, z, yaw: roll() * 6, size: 0.8 + roll() * 0.5, tint: roll(), leaf: 0, hedge: 0, bloom: [0, 0, 0] })
        stood += 1
      }
    }
    for (const view of views) {
      const lives = game.buildings[view.vertexId].playerId
      const bloom = BLOSSOM[game.players.find((player) => player.id === lives)?.color ?? 'ivory']
      stock.hedges = stock.hedges.map((item) => { const { ahead, across } = before(view, item.x, item.z); return ahead > -36 && ahead < 22 && Math.abs(across) < 4.5 + Math.max(0, -ahead) * 0.3 ? { ...item, bloom } : item })
    }
    stock.hedges = [...feast.hedges(), ...stock.hedges.filter(feast.keeps(false))]
    plants.sync(stock)
    for (const kind of Object.keys(props) as Prop[]) props[kind].fill(grounded(kind, stock.props.get(kind) ?? [], terrain.heightAt).filter(feast.keeps(false)).filter(apart(kind === 'terrace' || kind === 'bus' ? 6.5 : 3.2)).filter(TALL.has(kind) ? clear(0.3, 60) : () => true))
    signs.fill([...life.sync(terrain.land, terrain.heightAt, ink, game, village, stock.trees), ...(told?.word ? [] : [...gateSigns(terrain.land, terrain.heightAt, stock.gates), ...fieldFlags(terrain.land, terrain.heightAt).filter(feast.keeps(false)).filter(clear(0.3, 110))])])
    renderer.shadowMap.needsUpdate = true
    if (import.meta.env.DEV) console.info('populate', Math.round(performance.now() - t0))
  }

  const doorstep = (vertexId: string) => {
    if (!terrain || !told) return undefined
    const { near, yaw } = landing(terrain.land, terrain.heightAt, told.game, vertexId)
    return { x: near.x, z: near.z, yaw, d: 14, look: 0 }
  }

  const rest = (x: number, z: number, yaw: number) => {
    if (!terrain) return undefined
    const { board } = terrain.land
    const home = village.map((item) => ({ item, away: Math.hypot(item.x - x, item.z - z) })).sort((left, right) => left.away - right.away)[0]
    if (home && home.away < 26) return doorstep(home.item.vertexId)
    let best: { x: number; z: number; yaw: number; away: number } | undefined
    for (const edgeId of Object.keys(board.edges)) for (const t of [0.25, 0.4, 0.5, 0.6, 0.75]) {
      const spot = lanePoint(board, edgeId, t)
      const away = Math.hypot(spot.x - x, spot.z - z)
      if (best && best.away <= away) continue
      const on = lanePoint(board, edgeId, t + 0.15)
      const along = Math.atan2(on.x - spot.x, on.z - spot.z)
      best = { ...spot, away, yaw: Math.cos(along - yaw) >= 0 ? along : along + Math.PI }
    }
    return best && { x: best.x, z: best.z, yaw: best.yaw }
  }

  const lookouts = (playerId?: string) => {
    if (!terrain || !told) return []
    const { land, heightAt } = terrain
    const { game } = told
    return Object.keys(game.buildings).filter((id) => game.buildings[id].playerId === playerId).map((id) => landing(land, heightAt, game, id)).sort((left, right) => right.score - left.score).map((spot) => spot.vertexId)
  }

  const newest = new Map<string, string>()
  const visit = (playerId: string, inside: boolean) => {
    const latest = newest.get(playerId)
    newest.delete(playerId)
    const latestStep = inside && latest ? doorstep(latest) : undefined
    if (latestStep) return view.fly(latestStep, 2.6)
    const steps = lookouts(playerId).map(doorstep).filter((step) => step !== undefined)
    if (!steps.length) return
    const away = (step: { x: number; z: number }) => Math.hypot(step.x - view.goal.x, step.z - view.goal.z)
    const nearest = steps.reduce((best, step) => away(step) < away(best) ? step : best)
    const near = view.goal.d < 170 && away(nearest) < 70
    const step = near ? nearest : steps[0]
    const there = near && away(step) < 1.5 && view.goal.d < 20
    const chosen = there ? steps[(steps.indexOf(step) + 1) % steps.length] : step
    view.fly(inside || near ? chosen : view.clear({ ...chosen, d: 80 }), 2.6)
  }

  let lifted: { from: Pose; to: Pose } | undefined
  const overlook = (had: number, moved: boolean) => {
    const goals = play.goals()
    if (!goals.length) {
      if (told?.sending) return
      if (lifted && !moved && Math.hypot(view.goal.x - lifted.to.x, view.goal.z - lifted.to.z, view.goal.d - lifted.to.d) < 1) view.fly(lifted.from, 2.4)
      lifted = undefined
      return
    }
    if (had || view.goal.d > 170) return
    const seen = goals.filter((goal) => play.shows(goal, width, height)).length
    if (view.goal.d > 60 && seen > goals.length / 2) return
    const xs = goals.map((goal) => goal.x)
    const zs = goals.map((goal) => goal.z)
    const [west, east, north, south] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
    const d = Math.min(view.home(), Math.max(190, 130 + Math.max((east - west) / Math.min(1.2, width / height), south - north) * 1.15))
    const all = d > view.home() * 0.8
    const from = { ...view.goal }
    view.fly(all ? { x: 0, z: 0, d: view.home(), yaw: 0, look: 0 } : { x: (west + east) / 2, z: (north + south) / 2, d, yaw: 0, look: 0 }, 2.6)
    lifted = { from, to: { ...view.goal } }
  }

  let leaned: { from: Pose; to: Pose } | undefined
  const lean = () => {
    const spot = play.pending()
    if (!spot || spot.hex) {
      if (leaned && play.goals().length && Math.hypot(view.goal.x - leaned.to.x, view.goal.z - leaned.to.z, view.goal.d - leaned.to.d) < 1) view.fly(leaned.from, 2.4)
      leaned = undefined
      return
    }
    if (!leaned && view.goal.d < 210) return
    const from = leaned?.from ?? { ...view.goal }
    view.fly(view.clear({ x: spot.x, z: spot.z, d: 104, yaw: Math.max(-0.5, Math.min(0.5, spot.x / 700)), look: 0 }), 2.4)
    leaned = { from, to: { ...view.goal } }
  }

  let standing = 0
  const far = new THREE.Vector3()
  let posed = 0
  const frameParty = (dt: number) => {
    const party = feast.site()
    const at = party && Math.hypot(view.goal.x - party.x, view.goal.z - party.z) < 4 && Math.abs(view.goal.d - party.d) < 4
    posed += ((at ? 1 : 0) - posed) * (1 - Math.exp(-dt * (reducing.matches ? 40 : 1.8)))
    if (posed < 0.002) return
    const { camera } = view
    far.set(camera.position.x - Math.sin(view.now.yaw) * 9000, camera.position.y, camera.position.z - Math.cos(view.now.yaw) * 9000).project(camera)
    camera.projectionMatrix.elements[9] += (far.y - 0.87) * posed
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  }
  const frameUp = () => {
    if (!told?.cinematic) return view.fit(width, height, bedLayout(width, height).high)
    view.fit(width, height, Math.max(214, standing), width < height ? 60 : standing > 230 ? 120 : 0)
  }
  const measure = () => {
    if (!told?.cinematic) return
    let tallest = 0
    for (const el of shell?.querySelectorAll('.standing > .slab, .standing > .pennants, .standing > .spread') ?? []) tallest = Math.max(tallest, height - el.getBoundingClientRect().top + 14)
    if (Math.abs(tallest - standing) < 12) return
    standing = Math.min(height * 0.62, tallest)
    frameUp()
  }
  const resize = () => {
    const box = host.getBoundingClientRect()
    width = Math.max(1, Math.round(box.width))
    height = Math.max(1, Math.round(box.height))
    ratio = Math.min(devicePixelRatio, tier.ratio, Math.sqrt((tier.name === 'phone' ? 1_500_000 : 5_200_000) / (width * height))) * easing
    air.uDot.value = Math.max(4, 5.2 * ratio)
    renderer.setPixelRatio(ratio)
    renderer.setSize(width, height, false)
    picture.fit(width * ratio, height * ratio)
    frameUp()
    bed.fit(width, height)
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
    air.uClear.value = 24 + smooth(30, 300, view.now.d) * (Math.hypot(view.camera.position.x, view.camera.position.z) + 300)
    air.uFocus.value.set(view.camera.position.x, 0, view.camera.position.z)
    air.uDip.value = Math.sin(view.dip())
    shade()
    meadow.follow(view.camera.position, view.now.yaw, view.now.d)
    plants.focus(view.camera.position, view.now.d)
    renderer.info.reset()
    renderer.setRenderTarget(picture.target)
    const stale = renderer.shadowMap.needsUpdate
    renderer.autoClear = true
    bed.render(renderer, shown)
    renderer.autoClear = false
    renderer.shadowMap.needsUpdate = stale
    slice(view.camera, false)
    renderer.render(scene, view.camera)
    if (sun.shadow.map) {
      air.uShadowMap.value = sun.shadow.map.texture
      air.uShadowMatrix.value.copy(sun.shadow.matrix)
    }
    picture.develop(view.camera, { inverse: bed.camera.projectionMatrixInverse, reach: 1.5, side: bed.camera.projectionMatrix.elements[5] * 0.5 })
  }

  const step = (dt: number) => {
    air.uTime.value += dt
    if (terrain && air.uTime.value > 0.15) scans.start()
    scans.step(dt)
    if (terrain && (DRAWN || clouds.bake())) sky.cloudy.value = Math.min(1, sky.cloudy.value + dt * (open ? 0.8 : 6))
    hands.step(dt)
    const party = feast.site()
    if (told?.cinematic && !reducing.matches) view.steer({ yaw: party ? party.yaw + Math.sin(air.uTime.value * 0.07) * 0.03 : Math.sin(air.uTime.value * 0.07) * 0.10 }, 2)
    feast.step(air.uTime.value, reducing.matches)
    view.calm(reducing.matches)
    air.uWind.value.z = reducing.matches ? 0.12 : 1
    view.step(dt)
    frameParty(dt)
    play.step(dt, reducing.matches)
    serve(dt)
    life.step(air.uTime.value, view.now.d < 240, view.now, reducing.matches, view.goal)
    if (view.now.d < 240) renderer.shadowMap.needsUpdate = true
    listen(dt)
  }

  const heard = { x: 0, z: 0, d: 0, at: 0 }
  const listen = (dt: number) => {
    const moved = (Math.hypot(view.now.x - heard.x, view.now.z - heard.z) + Math.abs(view.now.d - heard.d)) / Math.max(dt, 0.001) / Math.max(20, view.now.d)
    Object.assign(heard, { x: view.now.x, z: view.now.z, d: view.now.d })
    scape.moving += (Math.min(1, moved) - scape.moving) * Math.min(1, dt * 5)
    scape.distance = view.now.d
    scape.awake = !told?.cinematic
    if (air.uTime.value < heard.at || !terrain) return
    heard.at = air.uTime.value + 0.4
    const { plot, depth } = terrain.land.nearest(view.now.x, view.now.z)
    scape.sea = smooth(110, -20, depth) * 0.6 + smooth(210, 330, Math.hypot(view.now.x, view.now.z)) * 0.4
    scape.forest = plot.terrain === 'lumber' ? 1 : 0.25
    scape.pasture = plot.terrain === 'wool' ? 1 : 0.2
    const nearest = village.reduce((least, home) => Math.min(least, Math.hypot(home.x - view.now.x, home.z - view.now.z)), 400)
    scape.village = 1 - smooth(15, 120, nearest)
  }

  const govern = (dt: number) => {
    if (document.hidden || air.uTime.value < 4) return
    strain = strain * 0.985 + dt * 0.015
    const least = tier.name === 'phone' ? 0.5 : 0.85
    calm = strain < 0.0135 ? calm + dt : 0
    if (strain > 0.027 && easing > least) { easing = Math.max(least, easing * 0.92); strain = 0.018; calm = -8; resize() }
    else if (calm > 3 && easing < 1) { easing = Math.min(1, easing * 1.09); calm = 0; resize() }
  }

  let open = false
  let steady = 0
  const unveil = (dt: number) => {
    if (open) return
    const { trees, surfaces, sprays } = scans.ready
    const done = Boolean(terrain && told) && trees && ((surfaces && sprays) || performance.now() - born > 6000) && sky.cloudy.value > 0.98
    scans.surfaces.uReal.value = surfaces && !DRAWN ? 1 : 0
    steady = done && dt < 0.12 ? steady + 1 : 0
    if (steady < 6 && performance.now() - born < 14000) return
    open = true
    if (import.meta.env.DEV) stand(new URLSearchParams(location.search).get('look'))
    const veil = document.getElementById('veil')
    veil?.classList.add('lifted')
    shell?.setAttribute('data-open', '')
    setTimeout(() => veil?.remove(), 1400)
  }

  const stand = (name: string | null) => {
    const [best] = lookouts(told?.viewerPlayerId)
    if (!name || !best) return
    const door = doorstep(best)
    if (name === 'lane' && door) view.fly(door)
    if ((name === 'rooftops' || name === 'build') && door) view.fly(view.clear({ ...door, d: name === 'build' ? 190 : 52 }))
    if (name === 'town' && door) view.fly(view.clear({ ...door, d: 110 }))
    view.settle()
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
    govern(dt)
    unveil(dt)
  }

  const say = (name: string, value: string) => { if (shell?.style.getPropertyValue(name) !== value) shell?.style.setProperty(name, value) }

  const serve = (dt: number) => {
    if (!told) return
    measure()
    if (table.visit) { visit(table.visit, false); table.visit = undefined }
    if (table.enter) { visit(table.enter, true); table.enter = undefined }
    if (table.home) { table.home = false; view.fly({ x: 0, z: 0, d: view.home(), yaw: 0, look: 0 }, 2.8) }
    shown += ((told.cinematic ? 0 : 1) - shown) * (1 - Math.exp(-dt * 4))
    const mine = currentActorId(told.game) === told.viewerPlayerId
    const low = view.now.d < 60
    if (low && !settled) stirred = air.uTime.value
    settled = low
    const asked = mine && told.game.phase !== 'action'
    const leaving = low && !asked && !table.open && !told.pendingAction && bed.clear() < 0.05 && !resting && air.uTime.value - stirred > 5 && !document.activeElement?.matches('.hud button:focus-visible')
    bed.sink(leaving || feast.site() ? 1.9 : 0)
    if (air.uTime.value >= holdUntil) lay()
    bed.step(dt)
    folded += ((leaving ? 1 : 0) - folded) * (1 - Math.exp(-dt * (leaving ? 2.4 : 7)))
    if (folded < 0.002) folded = 0
    bed.fold(folded)
    signs.between(2 * (bed.depth() + 58) * shown / height - 1, 1 - 2 * (108 * (1 - folded)) * shown / height)
    bed.follow(dt, shown, reducing.matches)
    if (shell && shell.dataset.low !== String(low)) shell.dataset.low = String(low)
    say('--fold', `${(folded * -170).toFixed(1)}px`)
    say('--clear', (1 - bed.clear()).toFixed(2))
    say('--bed', `${(bed.depth() + (1 - shown) * 340).toFixed(1)}px`)
    say('--lane', (1 - smooth(18, 70, view.now.d)).toFixed(3))
  }

  const lay = () => {
    if (!told) return
    const { game, viewerPlayerId, interactive } = told
    const viewer = game.players.find((player) => player.id === viewerPlayerId) ?? game.players[0]
    const actor = currentActorId(game)
    const held = viewer.resources
    const news: BedNews = {
      counts: { brick: held?.brick ?? 0, lumber: held?.lumber ?? 0, ore: held?.ore ?? 0, grain: held?.grain ?? 0, wool: held?.wool ?? 0 },
      spend: table.spend,
      color: viewer.color,
      flags: game.players.map((player) => ({
        id: player.id, name: player.id === viewerPlayerId ? 'You' : player.name, color: player.color, score: visibleScore(game, player.id, viewerPlayerId), cards: player.resourceCount ?? 0, secrets: player.developmentCount ?? 0,
        note: [game.longestRoad?.playerId === player.id ? 'longest road' : '', game.largestArmy?.playerId === player.id ? 'largest army' : ''].filter(Boolean).join(', ') || undefined,
        active: player.id === actor,
      })),
      ring: interactive && game.legalActions.some((action) => action.type === 'end-turn' || action.type === 'finish-road-building'),
      roll: interactive && game.legalActions.some((action) => action.type === 'roll-dice'),
      faces: game.lastRoll,
      reduced: reducing.matches,
    }
    const key = JSON.stringify(news)
    if (key === bedKey) return
    bedKey = key
    bed.sync(news)
  }

  const sync = (next: VillageProps) => {
    const before = told
    told = next
    const key = boardKey(next.game)
    if (key !== landKey) {
      landKey = key
      townKey = ''
      homes.reset()
      raise(next.game)
    }
    const town = JSON.stringify([next.word, next.game.roadOwners, next.game.buildings, won(next.game)])
    if (town !== townKey) {
      townKey = town
      populate(next.game)
      const fresh = Object.keys(next.game.roadOwners).filter((id) => !roads.has(id))
      roads = new Set(Object.keys(next.game.roadOwners))
      laid = fresh.length === 1 ? fresh[0] : undefined
      if (before && boardKey(before.game) === key) {
        const raised = Object.entries(next.game.buildings).filter(([id, building]) => before.game.buildings[id]?.type !== building.type)
        if (raised.length === 1) newest.set(raised[0][1].playerId, raised[0][0])
      } else newest.clear()
    }
    if (key !== playKey && terrain) { playKey = key; play.ground(terrain.land, terrain.heightAt, next.game) }
    const had = play.goals().length
    play.sync(next)
    if (!next.cinematic) overlook(had, next.presentation?.revision !== before?.presentation?.revision)
    if (next.pendingAction !== before?.pendingAction) lean()
    if (before && (next.presentation?.revision !== before.presentation?.revision || currentActorId(next.game) !== currentActorId(before.game))) stirred = air.uTime.value
    const wait = play.listen(next, [laid])
    if (next.presentation && next.presentation.revision !== before?.presentation?.revision) {
      if (next.presentation.actionType === 'roll-dice' && next.game.lastRoll) {
        lay()
        bed.toss(next.game.lastRoll, wait)
        holdUntil = air.uTime.value + wait
      }
      if (next.presentation.actionType === 'end-turn') bed.ring()
    }
    const party = feast.site()
    if (party && (!before || !won(before.game) || next.cinematic !== before.cinematic)) {
      resize()
      view.fly({ x: party.x, z: party.z, d: party.d, yaw: party.yaw, look: 0 }, 1.5)
    } else if (next.cinematic !== before?.cinematic) {
      resize()
      if (next.cinematic) view.fly({ x: 0, z: 0, d: view.home(), look: 0 }, 1.6)
      else view.fly({ x: 0, z: 0, d: view.home(), yaw: 0, look: 0 }, 1.9)
    }
  }
  let playKey = ''
  let laid: string | undefined
  const shell = host.closest<HTMLElement>('.game-shell')

  const edge = (y: number) => y < 130 || y > height - 90
  const stir = (event: Event) => {
    if (event instanceof PointerEvent) {
      const near = edge(event.clientY - host.getBoundingClientRect().top)
      resting = near && event.pointerType === 'mouse'
      if (!near) return
      if (event.type === 'pointerdown' && folded > 0.02 && folded < 0.8) catchPress(event)
    }
    stirred = air.uTime.value
  }
  const catchPress = (event: PointerEvent) => {
    if ((event.target as Element).closest('button')) return
    const slid = bed.depth()
    const under = [...shell?.querySelectorAll<HTMLButtonElement>('.bed button:not(:disabled)') ?? []].find((button) => {
      const box = button.getBoundingClientRect()
      return event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top - slid && event.clientY <= box.bottom - slid
    })
    if (!under) return
    event.preventDefault()
    event.stopPropagation()
    under.click()
  }
  const away = () => { resting = false }
  let press = { x: 0, y: 0 }
  const pressed = (event: PointerEvent) => { press = { x: event.clientX, y: event.clientY } }
  const tapped = (event: PointerEvent) => { if (Math.hypot(event.clientX - press.x, event.clientY - press.y) < 10) stirred = air.uTime.value }
  for (const name of ['pointermove', 'pointerdown', 'focusin']) shell?.addEventListener(name, stir, true)
  shell?.addEventListener('pointerleave', away)
  shell?.addEventListener('pointerdown', pressed, true)
  shell?.addEventListener('pointerup', tapped, true)

  const hands = createHands(host, view, {
    heightAt: (x, z) => ground(x, z),
    awake: () => !told?.cinematic,
    rest,
    hover: (x, y, touch) => {
      const spot = hands.under(x, y)
      const goal = play.nearest(x, y, width, height, touch ? 46 : 34) ?? play.hexAt(spot)
      play.hover(goal)
      if (grabbed && spot) play.carry(spot)
      return Boolean(goal)
    },
    grab: (x, y) => { grabbed = play.robberNear(hands.under(x, y)); return grabbed },
    drop: (x, y) => {
      grabbed = false
      play.carry(undefined)
      const goal = play.hexAt(hands.under(x, y))
      if (goal) told?.onAction(goal.action)
    },
    tap: (x, y, touch) => {
      grabbed = false
      play.carry(undefined)
      const goal = play.nearest(x, y, width, height, touch ? 46 : 34) ?? play.hexAt(hands.under(x, y))
      if (!goal) return false
      if (play.pending()?.id === goal.id) told?.onConfirm?.()
      else told?.onAction(goal.action)
      return true
    },
  })
  let grabbed = false

  resize()
  frame = requestAnimationFrame(tick)

  if (import.meta.env.DEV) {
    Object.assign(window, {
      village: {
        picture, feast, doorstep, air, view, play, bed, table, props: () => told, renderer, scene, tier, homes: () => village, ground: (x: number, z: number) => ground(x, z), land: () => terrain?.land,
        look: (pose: Parameters<typeof view.fly>[0]) => { view.fly(pose); view.settle() },
        shoot: (seconds = 0) => { for (let index = 0; index < seconds * 30; index += 1) step(1 / 30); shadowFit.x = 1e9; paint(); paint(); return canvas.toDataURL('image/jpeg', 0.9) },
        size: (w: number, h: number, dpr = 1) => { renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); picture.fit(w * dpr, h * dpr); view.fit(w, h, bedLayout(w, h).high); view.settle() },
        snap: async (name: string, pose: Parameters<typeof view.fly>[0], clay = 0, w = 1440, h = 900, seconds = 0.5) => {
          air.uClay.value = clay
          renderer.setPixelRatio(1)
          renderer.setSize(w, h, false)
          picture.fit(w, h)
          view.fit(w, h, bedLayout(w, h).high)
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
      hands.dispose()
      for (const name of ['pointermove', 'pointerdown', 'focusin']) shell?.removeEventListener(name, stir, true)
      shell?.removeEventListener('pointerleave', away)
      shell?.removeEventListener('pointerdown', pressed, true)
      shell?.removeEventListener('pointerup', tapped, true)
      bed.dispose()
      terrain?.dispose()
      homes.dispose()
      plants.dispose()
      scans.dispose()
      play.dispose()
      things.dispose()
      signs.dispose()
      sky.dispose()
      clouds.dispose()
      picture.dispose()
      meadow.dispose()
      ink.dispose()
      renderer.dispose()
      canvas.remove()
    },
  }
}

export { INK_SPAN }
