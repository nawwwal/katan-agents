import { useCallback, useState } from 'react'
import { fitFrame, HIGH, WIDE } from '../painted/frame'

export function Frame({ className = '', children }: { className?: string; children: React.ReactNode | ((side: number) => React.ReactNode) }) {
  const [size, setSize] = useState(() => ({ width: innerWidth, height: innerHeight }))
  const watch = useCallback((node: HTMLElement | null) => {
    const shell = node?.offsetParent
    if (!shell) return
    const watcher = new ResizeObserver(([entry]) => setSize({ width: Math.round(entry.contentRect.width), height: Math.round(entry.contentRect.height) }))
    watcher.observe(shell)
    return () => watcher.disconnect()
  }, [])
  const { scale, left, top } = fitFrame(size.width, size.height)
  return <div ref={watch} className={`frame ${className}`} style={{ width: WIDE, height: HIGH, transform: `translate(${left}px, ${top}px) scale(${scale})`, '--crop': `${-top / scale}px`, '--side': `${-left / scale}px` } as React.CSSProperties}>{typeof children === 'function' ? children(-left / scale) : children}</div>
}
