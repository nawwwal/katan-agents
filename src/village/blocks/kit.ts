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
  bank?: number
  variants: readonly string[]
  shape: (place: Place, variant: number) => number
  dress: (sow: Sower, variant: number) => void
}

export type Blocks = Record<Terrain, Block>

export const dome = (u: number, v: number, reach = 0.86, cu = 0, cv = -0.16) => smooth(0, 1, 1 - Math.min(1, Math.hypot((u - cu) * 0.92, v - cv) / reach))

export const apron = (u: number, v: number, high = -0.44, low = 0.66) => smooth(low, high, v) * (1 - smooth(0.42, 0.86, Math.abs(u)) * 0.45)

const pick = (a: number, b: number) => { const s = Math.sin(a * 91.17 + b * 47.53) * 43758.5453; return s - Math.floor(s) }

export const crags = (u: number, v: number, sx: number, sz: number, spread: number, middle: number, level: number) => {
  let top = 0
  for (let index = 0; index < 7; index += 1) {
    const along = (index / 6) * 2 - 1
    const pu = middle + along * spread + (pick(sx, index) - 0.5) * 0.14
    const pv = -0.43 + (pick(sz, index + 9) - 0.5) * 0.20
    const tall = (0.52 + 0.48 * pick(sx + 3, index + 20)) * (1 - along * along * 0.46) * (1 - level) + level * (1 - along * along * 0.3)
    let fall = 0
    for (let side = 0; side < 5; side += 1) {
      const angle = (side + pick(sz + side, index + 40) * 0.8) * 1.2566
      fall = Math.max(fall, ((u - pu) * Math.cos(angle) + (v - pv) * Math.sin(angle)) * (2.5 + pick(sx + side, index + 60) * 2.6))
    }
    top = Math.max(top, tall - fall)
  }
  return top
}

export const chance = (text: string) => seeded(text)

export const HEATHER: Tint = [0.46, 0.20, 0.50]
export const MAY: Tint = [0.88, 0.87, 0.82]
