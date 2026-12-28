import type { Resource } from '../game/types'

export type Table = {
  spend?: Partial<Record<Resource, number>>
  hint?: string
  open: boolean
  visit?: string
  enter?: string
  home?: boolean
}

export const table: Table = { open: false }
