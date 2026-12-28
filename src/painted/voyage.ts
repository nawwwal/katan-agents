import { useSyncExternalStore } from 'react'

export type Phase = 'home' | 'going' | 'there'

const ears = new Set<() => void>()
let phase: Phase = 'home'

export const voyage = {
  get phase() { return phase },
  set phase(next) { if (next === phase) return; phase = next; ears.forEach((tell) => tell()) },
  go: undefined as (() => void) | undefined,
  back: undefined as (() => void) | undefined,
  walk: undefined as ((steps: number) => void) | undefined,
  listen: (tell: () => void) => { ears.add(tell); return () => { ears.delete(tell) } },
}

export const useVoyage = () => useSyncExternalStore(voyage.listen, () => phase)
