import type { GameDisplayState } from '../game/types'
import { MAY } from './blocks/kit'
import { before, clearance, inView, type Landing } from './corners'
import { FOOTPRINT, type HeightAt, type Home } from './homes'
import type { Ink } from './ink'
import { seeded, type Land } from './land'
import type { Stock } from './plant'
import { BLOSSOM, type Plant } from './plants'

const LEAFY: Plant['bloom'] = [0, 0, 0]

export const gardens = (land: Land, heightAt: HeightAt, ink: Ink, game: Pick<GameDisplayState, 'buildings' | 'players'>, homes: Home[], views: Landing[], stock: Stock, viewer?: string) => {
  const decks = homes.filter((home) => home.kind === 'hall')
  const decked = (x: number, z: number) => decks.some((home) => {
    const dx = x - home.x
    const dz = z - home.z
    const out = dx * Math.sin(home.yaw) + dz * Math.cos(home.yaw)
    return out > 0 && out < FOOTPRINT.hall.width / 2 + 4.4 && Math.abs(dx * Math.cos(home.yaw) - dz * Math.sin(home.yaw)) < FOOTPRINT.hall.length / 2 + 1
  })
  for (const view of views) {
    const roll = seeded(`${land.seed}/plots/${view.vertexId}`)
    const color = game.players.find((player) => player.id === game.buildings[view.vertexId]?.playerId)?.color ?? 'ivory'
    const petals = BLOSSOM[color]
    const full = game.buildings[view.vertexId]?.playerId === viewer ? 0.92 : 0.34
    const spot = (ahead: number, across: number) => ({ x: view.eye.x - Math.sin(view.yaw) * ahead + Math.cos(view.yaw) * across, z: view.eye.z - Math.cos(view.yaw) * ahead - Math.sin(view.yaw) * across })
    const open = (x: number, z: number, reach: number, edge = 0.16) => {
      const here = ink.read(x, z)
      if (here.track > edge || here.numeral > 0.04) return false
      const y = heightAt(x, z)
      if (y < 11 || Math.abs(heightAt(x + 1.4, z) - heightAt(x - 1.4, z)) + Math.abs(heightAt(x, z + 1.4) - heightAt(x, z - 1.4)) > 3) return false
      const { plot, depth } = land.nearest(x, z)
      return depth < (plot.terrain === 'grain' ? 6 : plot.terrain === 'brick' ? 17 : 24) && clearance(homes, x, z) > reach && !decked(x, z)
    }
    const bush = (x: number, z: number, size: number, bloom: Plant['bloom']) => stock.shrubs.push({ x, y: heightAt(x, z) - 0.12, z, yaw: roll() * 6.3, size, tint: roll(), leaf: 1, hedge: bloom === LEAFY ? 0 : 10, bloom })
    const row = (from: [number, number], to: [number, number]) => {
      const start = spot(...from)
      const end = spot(...to)
      const length = Math.hypot(end.x - start.x, end.z - start.z)
      const yaw = Math.atan2(end.x - start.x, end.z - start.z)
      for (let along = 0; along < length; along += 1.72) {
        const x = start.x + ((end.x - start.x) * along) / length
        const z = start.z + ((end.z - start.z) * along) / length
        if (!open(x, z, 0.9, 0.05)) continue
        const slant = (heightAt(x + Math.sin(yaw), z + Math.cos(yaw)) - heightAt(x - Math.sin(yaw), z - Math.cos(yaw))) / 2
        if (Math.abs(slant) > 0.8) continue
        stock.hedges.push({ x, y: heightAt(x, z) - 0.06, z, yaw, size: 0.92 + roll() * 0.22, tint: 0.35 + roll() * 0.3, leaf: 1.6 + along, hedge: 10 + slant, bloom: petals })
      }
    }
    for (const side of [-1, 1]) {
      const inner = 4.6
      for (const ahead of [-19, -8, 2, 11, 24, 38, 53]) row([ahead + roll() * 2, side * (inner + Math.max(0, ahead) * 0.12)], [ahead + 2 + roll() * 3, side * (30 + Math.max(0, ahead) * 0.3)])
      row([-26, side * 15], [58, side * 21])
      row([10, side * 31], [60, side * 36])
    }
    for (let ahead = -28; ahead < 64; ahead += 2.7) for (let across = -44; across <= 44; across += 2.7) {
      const { x, z } = spot(ahead + (roll() - 0.5) * 2.7, across + (roll() - 0.5) * 2.7)
      const pick = roll() / full
      const size = roll()
      if (pick > 1 || Math.abs(across) > 22 + Math.max(0, ahead) * 0.5) continue
      if (!open(x, z, pick > 0.92 ? 2.6 : 1.1)) continue
      if (pick < 0.56) {
        bush(x, z, 0.6 + size * 0.55, petals)
        const turn = roll() * 6.3
        for (let near = 0; near < 1 + Math.floor(size * 2.9); near += 1) {
          const nx = x + Math.cos(turn + near * 1.3) * (0.8 + size * 0.5)
          const nz = z + Math.sin(turn + near * 1.3) * (0.8 + size * 0.5)
          if (open(nx, nz, 0.9)) bush(nx, nz, 0.35 + roll() * 0.5, near === 2 ? MAY : petals)
        }
      }
      else if (pick < 0.64) bush(x, z, 0.45 + size * 0.45, MAY)
      else if (pick < 0.92) bush(x, z, 0.6 + size * 0.6, LEAFY)
      else if (!inView(view, x, z, 0.2, 70, 1)) stock.trees.push({ x, y: heightAt(x, z) - 0.1, z, yaw: roll() * 6.3, size: 0.40 + size * 0.24, tint: roll(), leaf: 1, hedge: 0, bloom: LEAFY })
    }
  }
  stock.shrubs = stock.shrubs.filter((plant) => views.every((view) => { const { ahead, across } = before(view, plant.x, plant.z); return ahead < -3 || ahead > 9 || Math.abs(across) > 3.4 }))
}
