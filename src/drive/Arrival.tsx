import { useCallback, useRef, useState } from 'react'
import { Scene } from '../ui/Scene'
import { Tag } from '../ui/Slate'
import { useControlSound } from '../ui/uiSound'
import { createHost, type Host } from './host'
import plan from './road.json'
import { useDrivePresent } from './store'

const OUTLINE = {
  upper: '1129,336 1189,265 1490,136 1516,143 1523,318 1190,383',
  lower: '1135,476 1188,417 1500,373 1519,380 1512,526 1190,524',
}

function Sign({ name, label, onPick, hold, idle }: { name: keyof typeof OUTLINE; label: string; onPick: () => void; hold: React.RefObject<HTMLButtonElement | null>; idle: boolean }) {
  const [x, y, , , wide, high] = plan.pieces[name]
  return <button ref={hold} type="button" className="sign" data-weight="deep" aria-label={label} onClick={onPick} tabIndex={idle ? -1 : undefined} aria-hidden={idle || undefined}>
    <svg viewBox={`${x} ${y} ${wide} ${high}`} preserveAspectRatio="none" aria-hidden="true"><polygon className="under" points={OUTLINE[name]} /><polygon points={OUTLINE[name]} /></svg>
  </button>
}

type ArrivalProps = {
  stage: 'title' | 'join' | 'away'
  busy: boolean
  error?: string
  initialRoomCode: string
  onChoose: (stage: 'create' | 'join') => void
  onJoin: (code: string, name: string) => Promise<boolean>
  onBack: () => void
}

function CodeBoard({ busy, error, initialRoomCode, onJoin, onBack }: Pick<ArrivalProps, 'busy' | 'error' | 'initialRoomCode' | 'onJoin' | 'onBack'>) {
  const [code, setCode] = useState(initialRoomCode)
  const [name, setName] = useState('')
  const valid = Boolean(name.trim()) && code.trim().length === 6
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (valid && !busy) await onJoin(code, name)
  }
  return <form onSubmit={submit}>
    <label><span>Room code</span><input className="code" data-bwignore data-1p-ignore data-lpignore="true" autoFocus={!initialRoomCode} value={code} maxLength={6} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="ABC234" onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z2-9]/g, ''))} /></label>
    <label><span>Your name</span><input data-bwignore data-1p-ignore data-lpignore="true" autoFocus={Boolean(initialRoomCode)} value={name} maxLength={22} autoComplete="nickname" spellCheck={false} onChange={(event) => setName(event.target.value)} /></label>
    {error ? <p role="alert">{error}</p> : <p>Six letters and numbers. Never O, I, 0 or 1.</p>}
    <div className="ways"><Tag type="submit" aria-disabled={!valid || busy}>{busy ? 'One moment' : 'Join the room'}</Tag><Tag onClick={onBack}>Back</Tag></div>
  </form>
}

export function Arrival({ stage, onChoose, ...rest }: ArrivalProps) {
  const present = useDrivePresent()
  const host = useRef<Host>(undefined)
  const [upper, lower, hook, hung] = [useRef<HTMLButtonElement>(null), useRef<HTMLButtonElement>(null), useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)]
  const sound = useControlSound()
  const mount = useCallback((shell: HTMLDivElement | null) => {
    if (!shell) return
    const made = createHost({ shell, upper: upper.current!, lower: lower.current!, hook: hook.current!, hung: hung.current! })
    host.current = made
    return () => { made.dispose(); host.current = undefined }
  }, [upper, lower, hook, hung])
  if (stage === 'away' && !present) return null
  const away = stage === 'away'
  return <Scene name={away ? 'leaving' : 'arrival'} title={stage === 'join' ? 'Join a game' : 'Katan'} quiet={away}><div ref={mount} className="drive" inert={away} {...sound}>
    <Sign name="upper" label="New game" hold={upper} onPick={() => onChoose('create')} idle={stage !== 'title'} />
    <Sign name="lower" label="Join a game" hold={lower} onPick={() => onChoose('join')} idle={stage !== 'title'} />
    <div ref={hook} className="hook"><div ref={hung} className="hung">{stage === 'join' ? <CodeBoard {...rest} /> : null}</div></div>
  </div><i hidden ref={(node) => { if (node) host.current?.aim(away ? 'away' : stage === 'join' ? 'code' : 'signs') }} /></Scene>
}
