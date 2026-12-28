import type { Terrain } from '../game/types'
import { edgePoints, lanePoint, seeded, type Land } from './land'

export type Verge = 'wall' | 'headland' | 'eaves' | 'fence' | 'scree' | 'heather' | 'cliff'

const VERGE: Record<Terrain, Verge> = { wool: 'wall', grain: 'headland', lumber: 'eaves', brick: 'fence', ore: 'scree', desert: 'heather' }

export type LaneSide = { side: 1 | -1; verge: Verge; gate: number; number?: number }
export type Lane = { edgeId: string; length: number; angle: number; sides: LaneSide[]; at: (along: number, off: number) => { x: number; z: number; yaw: number } }

export const layLanes = (land: Land): Lane[] => Object.keys(land.board.edges).map((edgeId) => {
  const random = seeded(`${land.seed}/verge/${edgeId}`)
  const { x, z, angle, length } = edgePoints(land.board, edgeId)
  const nx = -Math.sin(angle)
  const nz = Math.cos(angle)
  const plots = land.board.edges[edgeId].hexes.map((id) => land.byId.get(id)!)
  const sides = ([-1, 1] as const).map((side): LaneSide => {
    const plot = plots.find((item) => Math.sign((item.x - x) * nx + (item.z - z) * nz) === side)
    return { side, verge: plot ? VERGE[plot.terrain] : 'cliff', gate: length * (0.34 + random() * 0.32), number: plot?.tile.number }
  })
  const at = (along: number, off: number) => {
    const here = lanePoint(land.board, edgeId, along / length)
    const next = lanePoint(land.board, edgeId, (along + 1) / length)
    const dx = next.x - here.x
    const dz = next.z - here.z
    const span = Math.hypot(dx, dz) || 1
    return { x: here.x - (dz / span) * off, z: here.z + (dx / span) * off, yaw: Math.atan2(dx, dz) }
  }
  return { edgeId, length, angle, sides, at }
})
