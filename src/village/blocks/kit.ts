import type { Terrain } from '../../game/types'
import { fbm2, ridged, seeded, smooth } from '../noise'

export { fbm2, ridged, smooth }

export type Place = { x: number; z: number; u: number; v: number; depth: number; sx: number; sz: number }

export type Tint = [number, number, number]

export type Prop =
  | 'sheep' | 'tractor' | 'trailer' | 'bale' | 'logs' | 'digger' | 'dumper' | 'turbine' | 'bench' | 'cabin'
  | 'trough' | 'gate' | 'signpost' | 'bus' | 'pallet' | 'stone' | 'beehive' | 'stack' | 'car' | 'pots' | 'terrace' | 'washing' | 'lamp' | 'bicycle' | 'walling' | 'rail'

export type Sower = {
  roll: () => number
  pine: (u: number, v: number, size?: number) => boolean
  tree: (u: number, v: number, size?: number) => boolean
  shrub: (u: number, v: number, size?: number, bloom?: Tint) => boolean
  prop: (kind: Prop, u: number, v: number, yaw?: number, size?: number, tint?: Tint) => boolean
  scatter: (count: number, from: number, to: number, plant: (u: number, v: number, depth: number) => void) => void
}

export type Block = {
  variants: readonly string[]
  shape: (place: Place, variant: number) => number
  dress: (sow: Sower, variant: number) => void
}

export type Blocks = Record<Terrain, Block>

export const dome = (u: number, v: number, reach = 0.86, cu = 0, cv = -0.16) => smooth(0, 1, 1 - Math.min(1, Math.hypot((u - cu) * 0.92, v - cv) / reach))

export const chance = (text: string) => seeded(text)

export const HEATHER: Tint = [0.46, 0.20, 0.50]
export const MAY: Tint = [0.88, 0.87, 0.82]
