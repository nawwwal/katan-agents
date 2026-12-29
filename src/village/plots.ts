import type { PlayerColor } from '../game/types'

export type HomeKind = 'cottage' | 'lodge' | 'church'
export type Root = [number, number, number, number]

export type Home = {
  kind: HomeKind
  vertexId: string
  playerId: string
  color: PlayerColor
  x: number
  y: number
  z: number
  yaw: number
  scale: number
  seed: number
  variant: number
  root: Root
}

export const FOOTPRINT: Record<HomeKind, { length: number; width: number }> = {
  cottage: { length: 12, width: 6.4 },
  lodge: { length: 7.2, width: 6.2 },
  church: { length: 8.8, width: 11.6 },
}

export type HeightAt = (x: number, z: number) => number

export const BLOSSOM: Record<PlayerColor, [number, number, number]> = {
  coral: [0.88, 0.085, 0.050],
  blue: [0.130, 0.250, 0.800],
  amber: [0.98, 0.56, 0.03],
  ivory: [0.96, 0.94, 0.88],
}
