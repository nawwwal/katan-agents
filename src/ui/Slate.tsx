import { useRef } from 'react'
import type { PlayerColor, Resource, Resources } from '../game/types'
import { RESOURCES } from '../game/types'
import { RESOURCE_LABEL } from './gameVisuals'
import { useControlSound } from './uiSound'
import { useOverlay } from './useOverlay'

export type PropTint = PlayerColor | 'plain' | 'bright' | 'berry' | 'dim'

const DARK = new Set<string | undefined>(['berry', 'coral', 'blue'])

export function Tag({ tint, className = '', cords = 1, cord, children, ...rest }: React.ComponentProps<'button'> & { tint?: PropTint; cords?: number; cord?: number }) {
  return <button type="button" data-weight="deep" {...rest} className={`prop hang ${DARK.has(tint) ? 'light' : ''} ${className}`} data-prop="tag" data-tint={tint} data-cords={cords} data-cord={cord}>{children}</button>
}

export function Pennant({ color, children, off = false }: { color: PlayerColor; children: React.ReactNode; off?: boolean }) {
  return <span className={`prop pennant ${DARK.has(color) && !off ? 'light' : ''} ${off ? 'off' : ''}`} data-prop="banner" data-tint={off ? 'dim' : color} data-cords={2} data-cord={14}>{children}</span>
}

export function Rope({ children, ...rest }: React.ComponentProps<'ul'>) {
  return <div className="strung">
    <svg className="line" viewBox="0 0 600 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 5Q300 53 600 29" /><path d="M0 2Q300 50 600 26" /><path d="M0 2Q300 50 600 26" /></svg>
    <ul className="pennants" {...rest}>{children}</ul>
  </div>
}

export function Tailboard({ acts, children, className = '' }: { acts?: React.ReactNode; children?: React.ReactNode; className?: string }) {
  return <div className={`tailboard ${className}`}>
    <div className="standing"><i className="prop deck" data-prop="deck" />{children}</div>
    <div className="prop lip" data-prop="ledge">{acts}</div>
  </div>
}

export function Place({ title, onClose, closeLabel = 'Close', acts, className = '', bare = false, children }: { title: string; bare?: boolean; onClose?: () => void; closeLabel?: string; acts?: React.ReactNode; className?: string; children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  const surface = useRef<HTMLElement>(null)
  useOverlay(root, surface, { locked: !onClose, onClose: () => onClose?.() })
  const sound = useControlSound()
  return <div ref={root} className="place" role="presentation">
    <section ref={surface} tabIndex={-1} className="scene-dialog" role="dialog" aria-modal="false" aria-label={title} {...sound}>
      {bare ? <div className={className}>{children}<div className="tags">{acts}{onClose ? <Tag onClick={onClose}>{closeLabel}</Tag> : null}</div></div> : <Tailboard className={className} acts={<>{acts}{onClose ? <Tag onClick={onClose}>{closeLabel}</Tag> : null}</>}>{children}</Tailboard>}
    </section>
  </div>
}

export function Neighbour({ color }: { color?: PlayerColor }) {
  return color ? <i className="prop neighbour" data-prop="neighbour" data-seat={color} aria-hidden="true" /> : null
}

export function Still({ name }: { name: 'churn' | 'lamp' | 'pail' | 'coil' | 'roof' }) {
  return <i className={`prop still ${name}`} data-prop="still" data-still={name} aria-hidden="true" />
}

export function Slab({ title, className = '', framed = false, children }: { title?: string; className?: string; framed?: boolean; children?: React.ReactNode }) {
  return <div className={`prop slab ${className}`} data-prop="slate" data-frame={framed || undefined} data-shade={className.includes('between') ? 'none' : undefined}>{title ? <h2>{title}</h2> : null}{children}</div>
}

export function Goods({ label, tint = 'bright', values, note, canAdd, onAdd, onTake }: {
  label: string
  tint?: PropTint
  values: Resources
  note?: (resource: Resource) => string | undefined
  canAdd?: (resource: Resource) => boolean
  onAdd?: (resource: Resource) => void
  onTake?: (resource: Resource) => void
}) {
  const shown = onAdd ? RESOURCES : RESOURCES.filter((resource) => values[resource] > 0)
  return <fieldset className={`prop spread ${DARK.has(tint) ? 'light' : ''}`} data-prop="cloth" data-tint={tint}>
    <legend>{label}</legend>
    <div className="spread-goods">
      {shown.map((resource) => {
        const count = values[resource]
        const hint = note?.(resource)
        const name = RESOURCE_LABEL[resource]
        const face = <><i className="prop heap" data-prop="good" data-good={resource} data-count={count} /><span className="good-name">{count ? <b>{count} </b> : null}{name}</span>{hint ? <small>{hint}</small> : null}</>
        return <div className={`good ${count ? 'chosen' : ''}`} key={resource}>
          {onAdd
            ? <button type="button" className="good-face" data-weight="soft" disabled={!(canAdd?.(resource) ?? true)} onClick={() => onAdd(resource)} aria-label={`${label}: add ${name.toLowerCase()}, ${count} so far${hint ? `, ${hint}` : ''}`}>{face}</button>
            : <span className="good-face">{face}</span>}
          {onTake && count ? <button type="button" className="good-less" onClick={() => onTake(resource)} aria-label={`${label}: one less ${name.toLowerCase()}`}><i /></button> : null}
        </div>
      })}
    </div>
  </fieldset>
}
