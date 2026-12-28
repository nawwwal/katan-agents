import type { Resource } from '../game/types'

type Note = { spend?: Partial<Record<Resource, number>>; hint?: string; laid?: boolean }

const ears = new Set<() => void>()
const note: Note = {}

export const table = {
  get spend() { return note.spend },
  get hint() { return note.hint },
  get laid() { return note.laid },
  set laid(laid) { note.laid = laid; ears.forEach((tell) => tell()) },
  set spend(spend) { note.spend = spend; ears.forEach((tell) => tell()) },
  set hint(hint) { note.hint = hint; ears.forEach((tell) => tell()) },
  listen: (tell: () => void) => { ears.add(tell); return () => { ears.delete(tell) } },
}
