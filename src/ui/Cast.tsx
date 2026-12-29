import { createContext, useContext } from 'react'
import { CAST, type CharacterId } from '../game/cast'
import type { PlayerColor } from '../game/types'
import type { RoomSeat } from '../game/room'
import { leanAt, rimAt } from '../painted/stall'
import { Pennant } from './Slate'

export const Faces = createContext<Record<string, CharacterId>>({})
export const useFaces = () => useContext(Faces)
const labelOf = (id: CharacterId) => CAST.find((one) => one.id === id)!.label
const phase = (id: CharacterId) => ({ '--phase': `${-CAST.findIndex((one) => one.id === id) * 1.37}s` }) as React.CSSProperties

export function Person({ who, color, className = '', style }: { who: CharacterId; color: PlayerColor; className?: string; style?: React.CSSProperties }) {
  return <img className={`person ${className}`} src={`/paint/cast/${who}-${color}.webp`} alt="" draggable={false} style={{ ...phase(who), ...style }} />
}

export type Leaner = { id: string; color: PlayerColor; mood?: 'bright' | 'dusk' | 'no'; won?: boolean; onPick?: () => void; onFace?: () => void }

export function Neighbours({ people }: { people: Leaner[] }) {
  const faces = useFaces()
  return <div className="neighbours" aria-hidden="true">{people.map(({ id, color, mood = 'bright', won, onPick, onFace }, index) => faces[id]
    ? <button key={id} type="button" tabIndex={-1} className="leaner" data-mood={mood} data-won={won || undefined} disabled={!onPick && !onFace} onClick={onPick ?? onFace} onPointerEnter={onFace} style={{ left: leanAt(index, people.length), bottom: 1012 - rimAt(leanAt(index, people.length)) }}><Person who={faces[id]} color={color} /></button>
    : null)}</div>
}

export function Lineup({ side, seats, viewerPlayerId, onPick }: { side: number; seats: RoomSeat[]; viewerPlayerId: string; onPick: (who: CharacterId) => void }) {
  const faces = useFaces()
  const mine = seats.find((seat) => seat.id === viewerPlayerId)
  return <div className="lineup" role="group" aria-label="Pick who you are">{CAST.map(({ id }, index) => {
    const seat = seats.find((one) => faces[one.id] === id)
    const own = seat?.id === viewerPlayerId
    const from = Math.max(48, side)
    const x = from + 78 + (index * (Math.min(1326, 1536 - side) - from)) / 8
    return <div key={id} className="stood" style={{ left: x, '--rim': `${rimAt(x)}px` } as React.CSSProperties}>
      <button type="button" data-weight="soft" aria-pressed={own} aria-label={seat && !own ? `${labelOf(id)}, taken by ${seat.name}` : labelOf(id)} aria-disabled={Boolean(seat) || undefined} data-mood={seat ? 'bright' : 'dusk'} onClick={() => { if (!seat) onPick(id) }}>
        <Person who={id} color={seat?.color ?? mine?.color ?? 'coral'} />
      </button>
      {seat ? <Pennant color={seat.color ?? 'coral'}>{seat.name}<small>{[own ? 'you' : seat.controller === 'agent' ? 'agent' : '', seat.isHost ? 'host' : ''].filter(Boolean).join(', ')}</small></Pennant> : null}
    </div>
  })}</div>
}
