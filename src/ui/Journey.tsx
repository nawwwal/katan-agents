import { useState } from 'react'
import { buildAgentUniversalInvite, resolveRoomServerOrigin } from '../agent/invite'
import { visibleScore } from '../game/room'
import type { BoardConstraint, BoardOptions, DesertPlacement, GameDisplayState, HarborLayout } from '../game/types'
import type { RoomView } from '../game/room'
import type { CharacterId } from '../game/cast'
import type { RoomConnectionState } from '../game/useGame'
import { Lineup, Neighbours } from './Cast'
import { Frame } from './Frame'
import { Scene } from './Scene'
import { leanAt, rimAt } from '../painted/stall'
import { Pennant, Slab, Tag, Tailboard } from './Slate'

export type JourneyStage = 'title' | 'create' | 'join' | 'reconnecting' | 'lobby' | 'introduction' | 'match' | 'summary'

const CONNECTION: Record<RoomConnectionState, string> = { idle: 'Offline', connecting: 'Connecting', connected: 'Live', reconnecting: 'Reconnecting' }

type JourneyProps = {
  stage: JourneyStage
  room?: RoomView
  game?: GameDisplayState
  viewerPlayerId?: string
  busy: boolean
  connectionState: RoomConnectionState
  error?: string
  initialRoomCode?: string
  boardSeed: number
  boardOptions: BoardOptions
  boardRelaxed: BoardConstraint[]
  onShuffleBoard: () => void
  onBoardSeed: (seed: number) => void
  onBoardOptions: (options: BoardOptions) => void
  onCreate: (name: string, seatsTotal: 3 | 4) => Promise<boolean>
  onBack: () => void
  onStart: () => void
  onCharacter: (who: CharacterId) => void
  onEnter: () => void
  onRematch: () => void
}

const copyText = async (value: string) => {
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(value)
      return true
    }
  } catch { void 0 }
  const input = document.createElement('textarea')
  try {
    input.value = value
    input.style.position = 'fixed'
    input.style.opacity = '0'
    document.body.append(input)
    input.select()
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    input.remove()
  }
}

const DESERTS: Array<[DesertPlacement, string]> = [['random', 'Anywhere'], ['center', 'Middle'], ['edge', 'Coast']]
const HARBOURS: Array<[HarborLayout, string]> = [['shuffled', 'Shuffled'], ['fixed', 'Classic']]
const EVENNESS: Array<[boolean, string]> = [[true, 'Even'], [false, 'Wild']]

function Choice<T extends string | number | boolean>({ label, options, value, onPick }: { label: string; options: Array<[T, string]>; value: T; onPick: (value: T) => void }) {
  return <div className="choice" role="group" aria-label={label}><span>{label}</span>
    {options.map(([option, name]) => <button key={name} type="button" data-weight="soft" aria-pressed={option === value} aria-label={`${label}: ${name}`} onClick={() => onPick(option)}>{name}</button>)}
  </div>
}

export function Journey(props: JourneyProps) {
  const { stage, room, game, viewerPlayerId, busy, connectionState, error, initialRoomCode = '', boardSeed, boardOptions, boardRelaxed, onShuffleBoard, onBoardSeed, onBoardOptions, onCreate, onBack, onStart, onCharacter, onEnter, onRematch } = props
  const [name, setName] = useState('')
  const [seatsTotal, setSeatsTotal] = useState<3 | 4>(3)
  const [copied, setCopied] = useState<'code' | 'link' | 'agent'>()
  const [seedDraft, setSeedDraft] = useState<string>()
  if (stage === 'match' || stage === 'title' || stage === 'join') return null
  const trouble = error ? <p className="trouble" role="alert">{error}</p> : null

  if (stage === 'summary' && game) {
    const winner = game.players.find((player) => player.id === game.winnerId)
    const mine = winner?.id === viewerPlayerId
    const score = (id: string) => visibleScore(game, id, viewerPlayerId)
    const standings = game.players.toSorted((left, right) => Number(right.id === game.winnerId) - Number(left.id === game.winnerId) || score(right.id) - score(left.id))
    const [first, second, ...rest] = standings
    const along = [second, first, ...rest]
    const nameOf = (id: string) => id === viewerPlayerId ? 'You' : game.players.find((player) => player.id === id)?.name
    const has = (id?: string) => id === viewerPlayerId ? 'You have' : `${id ? nameOf(id) : 'Nobody'} has`
    const title = mine ? 'You win the island' : `${winner?.name ?? 'Someone'} wins the island`
    return <Scene name="summary" title={title}>
      <Frame className="bench won">
        <Slab className="told" framed title={title}>
          <p>{has(game.longestRoad?.playerId)} the longest road. {has(game.largestArmy?.playerId)} the largest army.{room && !room.isHost ? ' The host can start another.' : ''}</p>
        </Slab>
        <Neighbours people={along.map((player) => ({ id: player.id, color: player.color, won: player.id === game.winnerId }))} />
        <ol className="names" aria-label="Final points">{standings.map((player) => { const x = leanAt(along.indexOf(player), along.length); return <li key={player.id} style={{ left: x, '--rim': `${rimAt(x)}px` } as React.CSSProperties}><Pennant color={player.color}><b>{score(player.id)}</b><span className="sr-only"> points, </span> {nameOf(player.id)}</Pennant></li> })}</ol>
        <div className="acts">{room?.isHost ? <Tag cords={2} className="big" onClick={onRematch}>Play again</Tag> : null}<Tag cords={2} className="big" onClick={onBack}>Leave</Tag></div>
      </Frame>
    </Scene>
  }

  if (stage === 'reconnecting') {
    const code = room?.code ?? initialRoomCode
    return <Scene name="reconnecting" title="Getting you back to the table">
      <Tailboard acts={<Tag onClick={onBack}>Leave the room</Tag>}>
        <Slab title="Getting you back">
          <p>Your seat{code ? ` in ${code}` : ''} is still yours, and nothing is lost. Leaving gives it up.</p>
          <p role="status">{CONNECTION[connectionState]}</p>{trouble}
        </Slab>
      </Tailboard>
    </Scene>
  }

  if (stage === 'create') {
    const valid = Boolean(name.trim())
    const submit = async (event: React.FormEvent) => {
      event.preventDefault()
      if (!valid || busy) return
      await onCreate(name, seatsTotal)
    }
    const commitSeed = (value: string) => {
      const digits = value.replace(/\D/g, '').slice(0, 10)
      setSeedDraft(digits)
      const parsed = Number(digits)
      if (digits && Number.isSafeInteger(parsed) && parsed <= 0xff_ff_ff_ff) onBoardSeed(parsed)
    }
    const option = <K extends keyof BoardOptions>(key: K) => (value: BoardOptions[K]) => onBoardOptions({ ...boardOptions, [key]: value })
    return <Scene name="create" title="New game">
      <form onSubmit={submit}>
        <Tailboard acts={<>
          <Tag type="submit" aria-disabled={!valid || busy}>{busy ? 'One moment' : 'Open the room'}</Tag>
          <Tag onClick={onShuffleBoard}>Shuffle the island</Tag>
          <Tag onClick={onBack}>Back</Tag>
        </>}>
          <Slab framed>
            <div className="chalk-form">
              <div>
                <label className="write"><span>Your name</span><input data-bwignore data-1p-ignore data-lpignore="true" autoFocus={matchMedia('(pointer: fine)').matches} value={name} maxLength={22} autoComplete="nickname" spellCheck={false} onChange={(event) => setName(event.target.value)} /></label>
                <Choice label="Players" options={[[3, '3'], [4, '4']]} value={seatsTotal} onPick={(value) => setSeatsTotal(value as 3 | 4)} />
              </div>
              <div>
                <label className="write small"><span>Island</span><input data-bwignore data-1p-ignore data-lpignore="true" inputMode="numeric" autoComplete="off" spellCheck={false} aria-label="Island number" value={seedDraft ?? String(boardSeed)} onChange={(event) => commitSeed(event.target.value)} onBlur={() => setSeedDraft(undefined)} /></label>
                <Choice label="Desert" options={DESERTS} value={boardOptions.desert} onPick={option('desert')} />
              </div>
              <div>
                <Choice label="Harbours" options={HARBOURS} value={boardOptions.harbors} onPick={option('harbors')} />
                <Choice label="Numbers" options={EVENNESS} value={boardOptions.balancedPips} onPick={option('balancedPips')} />
              </div>
            </div>
            {boardRelaxed.includes('balancedPips') ? <p role="status">This island can’t be made even. Shuffle for another.</p> : null}
            {trouble}
          </Slab>
        </Tailboard>
      </form>
    </Scene>
  }

  if (stage === 'lobby' && room) {
    const open = room.seatsTotal - room.seats.length
    const shareUrl = `${window.location.origin}${window.location.pathname}?room=${room.code}`
    const invite = buildAgentUniversalInvite(room.code, resolveRoomServerOrigin(window.location.origin))
    const copy = async (kind: 'code' | 'link' | 'agent', value: string) => {
      if (!await copyText(value)) return
      setCopied(kind)
      setTimeout(() => setCopied((now) => now === kind ? undefined : now), 1800)
    }
    const status = copied === 'code' ? 'Code copied.' : connectionState !== 'connected' ? `${CONNECTION[connectionState]}.` : open ? `${open} seat${open === 1 ? '' : 's'} open. Send the link.` : room.isHost ? 'Everyone is here.' : 'Everyone is here. The host starts the game.'
    return <Scene name="lobby" title="Waiting for the table">
      <Frame>{(side) => <>
        <div className="prop turn coded" data-prop="slate">
          <button type="button" className="code" onClick={() => copy('code', room.code)} aria-label={`Room code ${room.code}. Copy it`}><strong data-testid="room-code">{room.code}</strong></button>
          <p role="status">{status}</p>
          <p><b>Tap a face to be them.</b></p>
          {trouble}
        </div>
        <Lineup side={side} seats={room.seats} viewerPlayerId={room.viewerPlayerId} onPick={onCharacter} />
        <div className="acts">
          {room.isHost && !open && connectionState === 'connected' ? <Tag onClick={onStart}>Start</Tag> : null}
          <Tag onClick={() => copy('link', shareUrl)}>{copied === 'link' ? 'Copied' : 'Copy link'}</Tag>
          <Tag onClick={() => copy('agent', invite)} title="Paste into Claude, Codex, Cursor or any agent that speaks MCP">{copied === 'agent' ? 'Copied' : 'Copy for an agent'}</Tag>
          <Tag onClick={onBack}>Leave</Tag>
        </div>
      </>}</Frame>
    </Scene>
  }

  if (!game) return null
  const order = game.setupOrder.slice(0, game.players.length).map((index) => game.players[index])
  return <Scene name="introduction" title="First to 10 points wins">
    <Frame className="bench">
      <Slab className="told" framed title="First to 10 points wins">
        <p>Everyone places two houses, each with a road. The order turns round after the first lap, so the last player goes twice. Your second house brings one good from every field it touches.</p>
      </Slab>
      <Neighbours people={order.map((player) => ({ id: player.id, color: player.color }))} />
      <ul className="names" aria-label="Turn order">{order.map((player, index) => <li key={player.id} style={{ left: leanAt(index, order.length), '--rim': `${rimAt(leanAt(index, order.length))}px` } as React.CSSProperties}><Pennant color={player.color}><b>{index + 1}</b> {player.id === viewerPlayerId ? 'You' : player.name}</Pennant></li>)}</ul>
      <div className="acts"><Tag cords={2} className="big" onClick={onEnter}>Move in</Tag></div>
    </Frame>
  </Scene>
}
