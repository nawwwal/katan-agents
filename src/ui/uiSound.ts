import { useRef } from 'react'
import { soundBank, type PlayOptions, type SoundId } from '../audio/soundbank'

export type UiSoundId = Extract<SoundId, 'ui-hover' | 'ui-click' | 'ui-click-soft' | 'ui-click-deep' | 'ui-open' | 'ui-close' | 'ui-error'>

export const uiSound = (id: UiSoundId, options?: PlayOptions) => soundBank().play(id, options)

export const useControlSound = () => {
  const hovered = useRef<Element | null>(null)
  return {
    onPointerOver: (event: React.PointerEvent) => {
      const control = (event.target as HTMLElement).closest('button:not(:disabled), [role="button"]:not([aria-disabled="true"])')
      if (!control || control === hovered.current) return
      hovered.current = control
      uiSound('ui-hover')
    },
    onPointerOut: (event: React.PointerEvent) => {
      if ((event.target as HTMLElement).closest('button, [role="button"]') === hovered.current) hovered.current = null
    },
    onClick: (event: React.MouseEvent) => {
      const control = (event.target as HTMLElement).closest<HTMLButtonElement>('button')
      if (!control || control.disabled) return
      const weight = control.dataset.weight
      if (control.getAttribute('aria-pressed') === 'true' && weight === 'soft') soundBank().play('set-down')
      else uiSound(weight === 'deep' ? 'ui-click-deep' : weight === 'soft' ? 'ui-click-soft' : 'ui-click')
    },
  }
}
