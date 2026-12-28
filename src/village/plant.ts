import type { GameDisplayState } from '../game/types'
import { BLOCKS } from './blocks'
import { HEATHER, MAY, type Prop, type Sower, type Tint } from './blocks/kit'
import { clearance } from './corners'
import { FOOTPRINT, type HeightAt, type Home } from './homes'
import type { Ink } from './ink'
import { fbm2, METRES, PLATEAU, RIM, seeded, vertexPoint, type Land } from './land'
import { layLanes } from './lanes'
import { BLOSSOM, type Plant } from './plants'
import type { Stand } from './things'

export type Stock = { pines: Plant[]; trees: Plant[]; shrubs: Plant[]; hedges: Plant[]; climbers: Plant[]; props: Map<Prop, Stand[]>; gates: Array<{ x: number; z: number; yaw: number; number?: number; seed: number }> }

const NONE: Tint = [0, 0, 0]
const HIGHEST = PLATEAU + 26
const GORSE: Tint = [0.86, 0.60, 0.03]

export const plantOut = (land: Land, heightAt: HeightAt, ink: Ink, game: Pick<GameDisplayState, 'roadOwners' | 'players' | 'buildings'>, homes: Home[]): Stock => {
  const stock: Stock = { pines: [], trees: [], shrubs: [], hedges: [], climbers: [], props: new Map(), gates: [] }
  const free = (x: number, z: number, reach: number, ahead = 2) => {
    for (let step = -1; step <= ahead; step += 1) for (const side of [-1, 0, 1]) {
      const here = ink.read(x + side * reach * 0.8, z - step * Math.min(reach, 3))
      if (here.numeral > 0.08 || (step < 1 && here.track > 0.3)) return false
    }
    return clearance(homes, x, z) > reach
  }
  const plant = (x: number, z: number, size: number, tint: number, leaf = 1, bloom = NONE): Plant => ({ x, y: heightAt(x, z) - 0.1, z, yaw: tint * 37, size, tint, leaf, hedge: 0, bloom })
  const prop = (kind: Prop, stand: Omit<Stand, 'y'> & { y?: number }) => {
    const list = stock.props.get(kind) ?? []
    list.push({ ...stand, y: stand.y ?? heightAt(stand.x, stand.z) })
    stock.props.set(kind, list)
  }

  for (const plot of land.plots) {
    const roll = seeded(`${land.seed}/dress/${plot.tile.id}`)
    const spot = (u: number, v: number) => ({ x: plot.x + u * METRES, z: plot.z + v * METRES })
    const allowed = (x: number, z: number, reach: number, ahead = 2) => land.inside(plot, x, z) > RIM - 2 && heightAt(x, z) < HIGHEST && free(x, z, reach, ahead)
    const sow: Sower = {
      roll,
      pine: (u, v, size = 1) => {
        const { x, z } = spot(u, v)
        const tint = roll()
        if (!allowed(x, z, 2.6, 2)) return false
        if (!allowed(x, z, 2.6, 5)) return false
        const small = allowed(x, z, 2.6, 9) ? 1 : 0.62
        stock.pines.push(plant(x, z, size * small, tint, 0))
        return true
      },
      tree: (u, v, size = 0.8) => {
        const { x, z } = spot(u, v)
        const tint = roll()
        if (!allowed(x, z, 1.4 + size * 2.4, 5)) return false
        stock.trees.push(plant(x, z, size, tint))
        return true
      },
      shrub: (u, v, size = 0.7, bloom = NONE) => {
        const { x, z } = spot(u, v)
        const tint = roll()
        if (!allowed(x, z, 1.4, 1)) return false
        stock.shrubs.push(plant(x, z, size, tint, 1, bloom))
        return true
      },
      prop: (kind, u, v, yaw = 0, size = 1, tint) => {
        const { x, z } = spot(u, v)
        const seed = roll()
        const solid = kind !== 'sheep' && kind !== 'stone' && kind !== 'bale'
        if (!allowed(x, z, solid ? 3 : 1.2, 0)) return false
        prop(kind, { x, z, yaw, size, tint, seed, pose: kind === 'sheep' ? 3 : 0 })
        return true
      },
      scatter: (count, from, to, put) => {
        for (let tries = 0, placed = 0; tries < count * 9 && placed < count; tries += 1) {
          const u = (roll() - 0.5) * 1.74
          const v = (roll() - 0.5) * 2
          const { x, z } = spot(u, v)
          const depth = land.inside(plot, x, z)
          if (depth < from || depth > to || fbm2(x * 0.032 + 9, z * 0.032, 2) < 0.45) continue
          placed += 1
          put(u, v, depth)
        }
      },
    }
    BLOCKS[plot.terrain].dress(sow, plot.variant)
    if (plot.terrain !== 'wool' && plot.terrain !== 'ore' && plot.terrain !== 'desert') continue
    const rowed = seeded(`${land.seed}/rows/${plot.tile.id}`)
    const first = rowed() * Math.PI * 2
    for (let clump = 0; clump < 11; clump += 1) {
      const angle = rowed() * Math.PI * 2
      const far = 20 + rowed() * 42
      const cx = plot.x + Math.cos(angle) * far
      const cz = plot.z + Math.sin(angle) * far
      const many = 4 + Math.floor(rowed() * 9)
      for (let index = 0; index < many; index += 1) {
        const spread = Math.sqrt(rowed()) * (2 + many * 0.42)
        const turn = rowed() * Math.PI * 2
        const x = cx + Math.cos(turn) * spread * 1.5
        const z = cz + Math.sin(turn) * spread
        const pick = rowed()
        const size = rowed()
        if (land.inside(plot, x, z) < RIM - 2 || heightAt(x, z) > PLATEAU + 19 || !free(x, z, 1.2, 2)) continue
        if (pick < 0.05) stock.trees.push(plant(x, z, 0.36 + size * 0.42, pick * 17))
        else stock.shrubs.push(plant(x, z, 0.26 + size * size * 0.62, pick, 1, pick > 0.82 ? MAY : NONE))
      }
    }
    for (let row = 0; row < 3; row += 1) {
      const from = first + row * 2.1 + rowed() * 0.5
      const to = from + 1.5 + rowed() * 0.8
      const bow = (rowed() - 0.5) * 14
      const ax = Math.cos(from) * 64, az = Math.sin(from) * 64, bx = Math.cos(to) * 64, bz = Math.sin(to) * 64
      const long = Math.hypot(bx - ax, bz - az)
      for (let along = 0; along < long; along += 1.25) {
        const t = along / long
        const off = Math.sin(t * Math.PI) * bow + (rowed() - 0.5) * 0.7
        const x = plot.x + ax + (bx - ax) * t - ((bz - az) / long) * off
        const z = plot.z + az + (bz - az) * t + ((bx - ax) / long) * off
        const pick = rowed()
        const size = rowed()
        const gappy = fbm2(along * 0.09 + row * 7, first, 2)
        if (land.inside(plot, x, z) < RIM - 1 || gappy < 0.31 || heightAt(x, z) > PLATEAU + 19 || !free(x, z, 1.5, 3)) continue
        if (pick < 0.075) stock.trees.push(plant(x, z, 0.42 + size * 0.40, pick * 13))
        else stock.shrubs.push(plant(x, z, 0.60 + size * 0.42, 0.25 + pick * 0.4, 1, pick > 0.88 ? MAY : NONE))
      }
    }
  }

  for (const lane of layLanes(land)) {
    const roll = seeded(`${land.seed}/lane/${lane.edgeId}/dress`)
    const owner = game.roadOwners[lane.edgeId]
    const color = game.players.find((player) => player.id === owner)?.color
    const ends = land.board.edges[lane.edgeId].vertices.map((id) => (game.buildings[id] ? 9 : 5.5))
    for (const { side, verge, gate, number } of lane.sides) {
      const gated = (along: number, half = 2) => Math.abs(along - gate) < half
      if (color) {
        for (let along = ends[0]; along < lane.length - ends[1]; along += 1.72) {
          if (gated(along) && verge !== 'cliff') continue
          const { x, z, yaw } = lane.at(along, (2.52 + Math.sin(along * 0.31 + side * 2 + lane.angle * 9) * 0.24) * side)
          if (heightAt(x, z) < 8 || clearance(homes, x, z) < 0.7) continue
          stock.hedges.push({ x, y: heightAt(x, z) - 0.06, z, yaw, size: 0.86 + Math.sin(along * 0.52 + side) * 0.10 + roll() * 0.16, tint: 0.35 + roll() * 0.3, leaf: 1 + along, hedge: 10 + Math.min(2, Math.max(-2, (heightAt(x + Math.sin(yaw), z + Math.cos(yaw)) - heightAt(x - Math.sin(yaw), z - Math.cos(yaw))) / 2)), bloom: BLOSSOM[color] })
        }
      }
      if (verge !== 'cliff' && verge !== 'heather') {
        const { x, z, yaw } = lane.at(gate, 2.7 * side)
        if (clearance(homes, x, z) > 2) {
          prop('gate', { x, z, yaw: yaw + Math.PI / 2, seed: roll() })
          stock.gates.push({ x, z, yaw: yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2) , number, seed: roll() })
        }
      }
      if ((verge === 'wall' || verge === 'fence') && !color) {
        for (let along = 8; along < lane.length - 8; along += 2.1) {
          if (gated(along)) continue
          const { x, z, yaw } = lane.at(along, 2.9 * side)
          if (clearance(homes, x, z) < 1.4) continue
          prop(verge === 'wall' ? 'walling' : 'rail', { x, z, yaw, seed: roll() })
        }
      }
      if (!color) {
        for (let along = 5; along < lane.length - 5; along += 1.9) {
          const { x, z } = lane.at(along, (3.5 + roll() * 0.5) * side)
          const pick = roll()
          const size = roll()
          const lush = fbm2(x * 0.03 + 17, z * 0.03 + 51, 2)
          const bloom = fbm2(x * 0.05 + 3, z * 0.05 + 77, 2)
          if ((gated(along, 2.4) && verge !== 'cliff') || lush < 0.33 || heightAt(x, z) < 12 || !free(x, z, 1.1, 1)) continue
          stock.shrubs.push(plant(x, z, 0.66 + size * 0.34, pick, 1, bloom > 0.56 && pick < 0.5 ? GORSE : bloom < 0.40 && pick < 0.36 ? MAY : NONE))
          if (pick > 0.955) { const tree = lane.at(along, 5.6 * side); if (free(tree.x, tree.z, 1.8)) stock.trees.push(plant(tree.x, tree.z, 0.55 + size * 0.4, pick)) }
        }
      }
      const gap = verge === 'headland' ? 1.5 : 2.2
      for (let along = 7; along < lane.length - 7; along += gap + roll() * gap) {
        const off = (color ? 5.6 : verge === 'wall' || verge === 'fence' ? 5.2 : 4) + roll() * 3
        const { x, z } = lane.at(along, off * side)
        const thick = fbm2(x * 0.045 + 31, z * 0.045 + 7, 2)
        const pick = roll()
        const size = roll()
        if (gated(along, 3.4) || heightAt(x, z) < 11 || !free(x, z, 1.6)) continue
        if (verge === 'headland') { if (pick < 0.6) stock.shrubs.push(plant(x, z, 0.22 + size * 0.28, pick, 1, MAY)); else if (pick > 0.9) stock.trees.push(plant(x, z, 0.36 + size * 0.4, pick)) }
        else if (verge === 'eaves') { if (pick < 0.5) stock.trees.push(plant(x, z, 0.5 + size * 0.5, pick)); else stock.shrubs.push(plant(x, z, 0.4 + size * 0.5, pick)) }
        else if (verge === 'scree') { if (pick < 0.4) prop('stone', { x, z, yaw: pick * 20, size: 0.8 + size * 1.4 }); else if (pick < 0.6) stock.pines.push(plant(x, z, 0.36 + size * 0.4, pick, 0)); else stock.shrubs.push(plant(x, z, 0.4 + size * 0.4, pick)) }
        else if (verge === 'heather') stock.shrubs.push(plant(x, z, 0.4 + size * 0.5, pick, 1, pick < 0.7 ? HEATHER : NONE))
        else if (thick > 0.46) {
          if (thick > 0.54 && pick < 0.4) stock.trees.push(plant(x, z, 0.36 + size * 0.5, pick))
          else stock.shrubs.push(plant(x, z, 0.5 + size * 0.7, pick, 1, pick > 0.86 ? MAY : NONE))
        }
      }
    }
  }

  const wild = seeded(`${land.seed}/coast/dress`)
  const reach = Math.max(...land.plots.map((plot) => Math.hypot(plot.x, plot.z))) + METRES * 1.7
  for (let gx = -reach; gx < reach; gx += 6.4) for (let gz = -reach; gz < reach; gz += 6.4) {
    const x = gx + (wild() - 0.5) * 6
    const z = gz + (wild() - 0.5) * 6
    const pick = wild()
    const size = wild()
    if (Math.hypot(x, z) > reach || land.plots.some((plot) => land.inside(plot, x, z) > -5)) continue
    const height = heightAt(x, z)
    if (height < 13 || Math.abs(heightAt(x + 3, z) - height) + Math.abs(heightAt(x, z + 3) - height) > 2.6) continue
    const thick = fbm2(x * 0.03 + 71, z * 0.03 + 13, 2)
    const brink = heightAt(x * 1.035, z * 1.035) < height - 12
    if ((thick < 0.47 && !brink) || !free(x, z, 2.2, 0)) continue
    if (thick > 0.53 && pick < 0.36 && !brink) stock.trees.push(plant(x, z, 0.55 + size * 0.5, pick))
    else for (let bush = 0; bush < (brink ? 4 : 1); bush += 1) {
      const px = x + (wild() - 0.5) * 6 * Math.min(1, bush)
      const pz = z + (wild() - 0.5) * 6 * Math.min(1, bush)
      if (heightAt(px, pz) > 20) stock.shrubs.push(plant(px, pz, 0.6 + size * 0.7, pick, 1, pick > 0.46 ? GORSE : NONE))
    }
  }

  for (const vertexId of Object.keys(land.board.vertices)) {
    const roll = seeded(`${land.seed}/corner/${vertexId}/dress`)
    const { x, z } = vertexPoint(land.board, vertexId)
    const pick = roll()
    if (game.buildings[vertexId]) {
      const city = game.buildings[vertexId].type === 'city'
      const stands: Array<[Prop, number]> = city ? [['bus', 9], ['terrace', 8], ['terrace', 11], ['bench', 7], ['lamp', 8], ['lamp', 9]] : [['bench', 7.5], ['lamp', 6]]
      for (const [kind, far] of stands) for (let tries = 0; tries < 14; tries += 1) {
        const angle = roll() * Math.PI * 2
        const px = x + Math.cos(angle) * far
        const pz = z + Math.sin(angle) * far
        if (ink.read(px, pz).track > 0.12 || clearance(homes, px, pz) < 1.6 || heightAt(px, pz) < 11) continue
        prop(kind, { x: px, z: pz, yaw: Math.atan2(-Math.cos(angle), -Math.sin(angle)), seed: roll(), tint: kind === 'terrace' ? BLOSSOM[game.players.find((player) => player.id === game.buildings[vertexId].playerId)?.color ?? 'ivory'] : undefined })
        break
      }
      continue
    }
    const angle = roll() * Math.PI * 2
    const px = x + Math.cos(angle) * 5
    const pz = z + Math.sin(angle) * 5
    if (heightAt(px, pz) < 12 || !free(px, pz, 1.6, 0)) continue
    if (pick < 0.36) prop('signpost', { x: px, z: pz, yaw: angle, seed: roll() })
    else if (pick < 0.7) stock.trees.push(plant(px, pz, 0.6 + roll() * 0.4, pick))
    else if (pick < 0.8) prop('bench', { x: px, z: pz, yaw: Math.atan2(-Math.cos(angle), -Math.sin(angle)), seed: roll() })
  }

  for (const home of homes) {
    const roll = seeded(`${land.seed}/garden/${home.vertexId}/${home.x.toFixed(1)}`)
    const print = FOOTPRINT[home.kind]
    const c = Math.cos(home.yaw)
    const s = Math.sin(home.yaw)
    const place = (lx: number, lz: number) => ({ x: home.x + lx * c + lz * s, z: home.z - lx * s + lz * c })
    if (home.kind === 'church') continue
    for (let index = 0; index < 64; index += 1) {
      const along = (roll() - 0.5) * (print.length + 1.4)
      const front = roll() < 0.45
      const pick = roll()
      const size = roll()
      if (front && Math.abs(along) < print.length * 0.30) continue
      const { x, z } = place(along, front ? print.width / 2 + 0.7 : -print.width / 2 - 0.7 - roll() * 8)
      if (ink.read(x, z).track > 0.35) continue
      stock.shrubs.push({ ...plant(x, z, 0.40 + size * size * 0.62, pick, 1, pick < 0.42 ? BLOSSOM[home.color] : pick < 0.78 ? MAY : NONE), y: Math.max(heightAt(x, z), home.y - 0.5) - 0.1 })
    }
    const outside = (kind: Prop, lx: number, lz: number, turn = 0, tint?: Tint) => {
      const { x, z } = place(lx, lz)
      if (ink.read(x, z).track > 0.25 || clearance(homes, x, z) < 0.35 || heightAt(x, z) < 11) return
      prop(kind, { x, z, y: Math.max(heightAt(x, z), home.y - 0.6), yaw: home.yaw + turn, seed: roll(), tint })
    }
    if (roll() < 0.6) { const { x, z } = place(0, print.width / 2 + 0.02); stock.climbers.push({ x, y: home.y, z, yaw: home.yaw, size: 1, tint: roll(), leaf: 1, hedge: 0, bloom: BLOSSOM[home.color] }) }
    outside('pots', 1.4, print.width / 2 + 0.6, 0, BLOSSOM[home.color])
    if (roll() < 0.5) outside('washing', 0, -print.width / 2 - 4.4, 0.1)
    if (roll() < 0.45) outside('terrace', -print.length / 2 - 3, 0.4, 0, BLOSSOM[home.color])
    if (roll() < 0.5) outside('bicycle', print.length * 0.38, print.width / 2 + 0.45, Math.PI / 2, [[0.08, 0.2, 0.42], [0.5, 0.09, 0.06], [0.09, 0.26, 0.18]][Math.floor(roll() * 3)] as Tint)
    const deep = print.width / 2 + 9.5
    for (let step = 0; step < 44; step += 1) {
      const t = step / 43
      const half = print.length / 2 + 4.6
      const run = t * (deep * 2 + half * 2)
      const [lx, lz] = run < deep ? [-half, 1.5 - run] : run < deep + half * 2 ? [run - deep - half, 1.5 - deep] : [half, 1.5 - deep + (run - deep - half * 2)]
      const { x, z } = place(lx + (roll() - 0.5) * 0.5, lz + (roll() - 0.5) * 0.5)
      const size = roll()
      const pick = roll()
      if (ink.read(x, z).track > 0.12 || clearance(homes, x, z) < 1.3 || heightAt(x, z) < 12 || !free(x, z, 1, 0)) continue
      stock.shrubs.push(plant(x, z, 0.52 + size * 0.34, 0.3 + pick * 0.3, 1, pick > 0.72 ? BLOSSOM[home.color] : NONE))
    }
    for (const [side, back] of [[-1, 2], [1, 3.5], [0.2, 6.5], [-0.5, 8]]) {
      const { x, z } = place(side * (print.length / 2 + 2.8 + roll() * 1.6), -print.width / 2 - back - roll() * 2)
      if (free(x, z, 1.8, 0) && heightAt(x, z) > 11) stock.trees.push(plant(x, z, 0.42 + roll() * 0.34, roll()))
    }
  }
  return stock
}
