import { useCallback, useRef } from 'react'
import { createStage, type StageProps } from './stage'

export function Painted(props: StageProps) {
  const stage = useRef<ReturnType<typeof createStage>>(undefined)
  const mount = useCallback((host: HTMLDivElement | null) => {
    if (!host) return
    stage.current = createStage(host)
    return () => { stage.current?.dispose(); stage.current = undefined }
  }, [])
  return <>
    <div ref={mount} className="painted-stage" aria-hidden="true" />
    <i hidden ref={(node) => { if (node) stage.current?.sync(props) }} />
  </>
}
