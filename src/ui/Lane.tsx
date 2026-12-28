import { useVoyage, voyage } from '../painted/voyage'
import { Tag } from './Slate'

const takeFocus = (node: HTMLButtonElement | null) => {
  if (!node || !document.activeElement?.matches('[data-walk]:focus-visible')) return
  node.focus({ preventScroll: true })
  return () => { requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-walk]')?.focus({ preventScroll: true })) }
}

export function Lane({ yourMove }: { yourMove: boolean }) {
  const there = useVoyage() === 'there'
  return <nav className="lane-ways" aria-label="In the village">
    <Tag ref={takeFocus} onClick={() => voyage.back?.()}>{yourMove ? 'Your turn. Back to the island' : 'Back to the island'}</Tag>
    {there ? <Tag onClick={() => voyage.walk?.(1)}>Walk on</Tag> : null}
    <p className="sr-only" aria-live="polite">{there ? 'You are in the lane. Up arrow walks on, down arrow walks back, Escape returns to the island.' : ''}</p>
  </nav>
}
