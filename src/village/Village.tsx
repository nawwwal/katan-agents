import { useCallback, useRef } from 'react'
import { createWorld, type VillageProps } from './world'

export type { PlacementMode } from './world'

const LINGER = 400
const standing = new WeakMap<HTMLElement, { world: ReturnType<typeof createWorld>; leaving?: ReturnType<typeof setTimeout> }>()

const moveIn = (host: HTMLElement) => {
  const known = standing.get(host)
  if (known) {
    clearTimeout(known.leaving)
    return known
  }
  const entry: { world: ReturnType<typeof createWorld>; leaving?: ReturnType<typeof setTimeout> } = { world: createWorld(host) }
  standing.set(host, entry)
  return entry
}

export function Village(props: VillageProps) {
  const world = useRef<ReturnType<typeof createWorld>>(undefined)
  const mount = useCallback((host: HTMLDivElement | null) => {
    if (!host) return
    const entry = moveIn(host)
    world.current = entry.world
    return () => {
      world.current = undefined
      entry.leaving = setTimeout(() => {
        standing.delete(host)
        entry.world.dispose()
      }, LINGER)
    }
  }, [])
  return <>
    <div ref={mount} className="village" aria-hidden="true" />
    <i hidden ref={(node) => { if (node) world.current?.sync(props) }} />
  </>
}
