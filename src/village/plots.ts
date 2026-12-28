import type { PlayerColor } from '../game/types'

export type HomeKind = 'long' | 'small' | 'barn' | 'hall' | 'church'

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
  pivot: { x: number; z: number }
  variant?: number
}

export const FOOTPRINT: Record<HomeKind, { length: number; width: number }> = {
  long: { length: 11.6, width: 6 },
  small: { length: 8.6, width: 5.2 },
  barn: { length: 10.5, width: 5.4 },
  hall: { length: 17, width: 7.8 },
  church: { length: 5, width: 5 },
}

export type HeightAt = (x: number, z: number) => number

export const BLOSSOM: Record<PlayerColor, [number, number, number]> = {
  coral: [0.88, 0.085, 0.050],
  blue: [0.130, 0.250, 0.800],
  amber: [0.98, 0.56, 0.03],
  ivory: [0.96, 0.94, 0.88],
}
