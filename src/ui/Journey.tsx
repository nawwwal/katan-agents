import { useState } from 'react'
import { buildAgentUniversalInvite, resolveRoomServerOrigin } from '../agent/invite'
import { visibleScore } from '../game/room'
import type { BoardConstraint, BoardOptions, DesertPlacement, GameDisplayState, HarborLayout, PlayerColor } from '../game/types'
import type { RoomView } from '../game/room'
import type { RoomConnectionState } from '../game/useGame'
import { Pennant, Rope, Slab, Still, Tag, Tailboard } from './Slate'

export type JourneyStage = 'title' | 'create' | 'join' | 'reconnecting' | 'lobby' | 'introduction' | 'match' | 'summary'

const CONNECTION: Record<RoomConnectionState, string> = { idle: 'Offline', connecting: 'Connecting', connected: 'Live', reconnecting: 'Reconnecting' }
const COLORS: PlayerColor[] = ['coral', 'blue', 'amber', 'ivory']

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
  onChoose: (stage: 'create' | 'join') => void
  onCreate: (name: string, seatsTotal: 3 | 4) => Promise<boolean>
  onJoin: (code: string, name: string) => Promise<boolean>
  onBack: () => void
  onStart: () => void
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

function Scene({ name, title, children }: { name: string; title: string; children: React.ReactNode }) {
  return <section key={name} ref={(node) => { if (node && !node.contains(document.activeElement)) node.focus({ preventScroll: true }) }} className={`journey ${name}`} aria-label={title} tabIndex={-1}>
    <h1 className="sr-only">{title}</h1>{children}
  </section>
}

export function Journey(props: JourneyProps) {
  const { stage, room, game, viewerPlayerId, busy, connectionState, error, initialRoomCode = '', boardSeed, boardOptions, boardRelaxed, onShuffleBoard, onBoardSeed, onBoardOptions, onChoose, onCreate, onJoin, onBack, onStart, onEnter, onRematch } = props
  const [name, setName] = useState('')
  const [roomCode, setRoomCode] = useState(initialRoomCode)
  const [seatsTotal, setSeatsTotal] = useState<3 | 4>(3)
  const [copied, setCopied] = useState<'code' | 'link' | 'agent'>()
  const [seedDraft, setSeedDraft] = useState<string>()
  if (stage === 'match') return null
  const trouble = error ? <p className="trouble" role="alert">{error}</p> : null

  if (stage === 'summary' && game) {
    const winner = game.players.find((player) => player.id === game.winnerId)
    const mine = winner?.id === viewerPlayerId
    const score = (id: string) => visibleScore(game, id, viewerPlayerId)
    const standings = game.players.toSorted((left, right) => score(right.id) - score(left.id))
    const title = mine ? 'You win the island' : `${winner?.name ?? 'Someone'} wins the island`
    return <Scene name="summary" title={title}>
      <Tailboard className="won" acts={<>{room?.isHost ? <Tag onClick={onRematch}>Play again</Tag> : null}<Tag onClick={onBack}>Leave</Tag></>}>
        <Slab title="Final points">
          <ol className="standings">{standings.map((player) => {
            const extras = [game.longestRoad?.playerId === player.id ? 'longest road' : '', game.largestArmy?.playerId === player.id ? 'largest army' : ''].filter(Boolean).join(', ')
            return <li key={player.id}><strong><i data-seat={player.color} aria-hidden="true" />{player.id === viewerPlayerId ? 'You' : player.name}</strong><span>{extras}</span><b>{score(player.id)}<span className="sr-only"> points</span></b></li>
          })}</ol>
          {room && !room.isHost ? <p className="quiet">The host can start another.</p> : null}
        </Slab>
      </Tailboard>
      {winner ? <div className="bunting"><i className="prop rope" data-prop="cord" /><Pennant color={winner.color}>{mine ? 'You win' : `${winner.name} wins`}</Pennant></div> : null}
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

  if (stage === 'title') return <Scene name="title" title="Katan">
    <Tailboard acts={<>
      <Tag cords={2} className="big" onClick={() => onChoose('create')}>New game</Tag>
      <Tag cords={2} className="big" onClick={() => onChoose('join')}>Join a game</Tag>
    </>}>
      <div className="load" aria-hidden="true">{(['grain', 'wool', 'lumber'] as const).map((resource) => <i key={resource} className="prop" data-prop="good" data-good={resource} data-count={3} />)}</div>
      <Slab><p>One island for three or four. Bring friends, or your own Claude or Codex.</p></Slab>
      <Still name="pail" />
    </Tailboard>
  </Scene>

  if (stage === 'create' || stage === 'join') {
    const creating = stage === 'create'
    const valid = Boolean(name.trim()) && (creating || roomCode.trim().length === 6)
    const submit = async (event: React.FormEvent) => {
      event.preventDefault()
      if (!valid || busy) return
      if (creating) await onCreate(name, seatsTotal)
      else await onJoin(roomCode, name)
    }
    const commitSeed = (value: string) => {
      const digits = value.replace(/\D/g, '').slice(0, 10)
      setSeedDraft(digits)
      const parsed = Number(digits)
      if (digits && Number.isSafeInteger(parsed) && parsed <= 0xff_ff_ff_ff) onBoardSeed(parsed)
    }
    const option = <K extends keyof BoardOptions>(key: K) => (value: BoardOptions[K]) => onBoardOptions({ ...boardOptions, [key]: value })
    return <Scene name={stage} title={creating ? 'New game' : 'Join a game'}>
      <form onSubmit={submit}>
        <Tailboard acts={<>
          <Tag type="submit" aria-disabled={!valid || busy}>{busy ? 'One moment' : creating ? 'Open the room' : 'Join the room'}</Tag>
          {creating ? <Tag onClick={onShuffleBoard}>Shuffle the island</Tag> : null}
          <Tag onClick={onBack}>Back</Tag>
        </>}>
          <Still name="coil" />
          <Slab framed>
            <div className="chalk-form">
              <div>
                <label className="write"><span>Your name</span><input data-bwignore data-1p-ignore data-lpignore="true" autoFocus={matchMedia('(pointer: fine)').matches} value={name} maxLength={22} autoComplete="nickname" spellCheck={false} onChange={(event) => setName(event.target.value)} /></label>
                {creating
                  ? <Choice label="Players" options={[[3, '3'], [4, '4']]} value={seatsTotal} onPick={(value) => setSeatsTotal(value as 3 | 4)} />
                  : <label className="write code"><span>Room code</span><input data-bwignore data-1p-ignore data-lpignore="true" value={roomCode} maxLength={6} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="ABC234" onChange={(event) => setRoomCode(event.target.value.toUpperCase().replace(/[^A-Z2-9]/g, ''))} /></label>}
              </div>
              {creating ? <div>
                <label className="write small"><span>Island</span><input data-bwignore data-1p-ignore data-lpignore="true" inputMode="numeric" autoComplete="off" spellCheck={false} aria-label="Island number" value={seedDraft ?? String(boardSeed)} onChange={(event) => commitSeed(event.target.value)} onBlur={() => setSeedDraft(undefined)} /></label>
                <Choice label="Desert" options={DESERTS} value={boardOptions.desert} onPick={option('desert')} />
                <Choice label="Harbours" options={HARBOURS} value={boardOptions.harbors} onPick={option('harbors')} />
                <Choice label="Numbers" options={EVENNESS} value={boardOptions.balancedPips} onPick={option('balancedPips')} />
              </div> : null}
            </div>
            {boardRelaxed.includes('balancedPips') && creating ? <p role="status">This island can’t be made even. Shuffle for another.</p> : null}
            {creating ? null : <p>Six letters and numbers. Never O, I, 0 or 1. Only you see your hand.</p>}
            {trouble}
          </Slab>
          <Still name="pail" />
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
    return <Scene name="lobby" title="Waiting for the table">
      <Tailboard acts={<>
        {room.isHost && !open && connectionState === 'connected' ? <Tag onClick={onStart}>Start</Tag> : null}
        <Tag onClick={() => copy('link', shareUrl)}>{copied === 'link' ? 'Copied' : 'Copy link'}</Tag>
        <Tag onClick={() => copy('agent', invite)} title="Paste into Claude, Codex, Cursor or any agent that speaks MCP">{copied === 'agent' ? 'Copied' : 'Copy for an agent'}</Tag>
        <Tag onClick={onBack}>Leave</Tag>
      </>}>
        <Rope aria-label="Seats">{Array.from({ length: room.seatsTotal }, (_, index) => {
          const seat = room.seats[index]
          return <li key={index}><Pennant color={COLORS[index]} off={!seat}>{seat ? <>{seat.name}<small>{[seat.id === room.viewerPlayerId ? 'you' : seat.controller === 'agent' ? 'agent' : '', seat.isHost ? 'host' : ''].filter(Boolean).join(', ')}</small></> : 'Open'}</Pennant></li>
        })}</Rope>
        <Still name="churn" />
        <Slab className="coded" framed>
          <button type="button" className="code" onClick={() => copy('code', room.code)} aria-label={`Room code ${room.code}. Copy it`}><strong data-testid="room-code">{room.code}</strong></button>
          <p role="status">{copied === 'code' ? 'Code copied.' : connectionState !== 'connected' ? `${CONNECTION[connectionState]}.` : open ? `${open} seat${open === 1 ? '' : 's'} open. Send the link, or the agent invite.` : room.isHost ? 'Everyone is here.' : 'Everyone is here. The host starts the game.'}</p>
          {room.boardSeed === undefined ? null : <p className="quiet">Island {room.boardSeed}</p>}
          {trouble}
        </Slab>
        <Still name="lamp" />
      </Tailboard>
    </Scene>
  }

  if (!game) return null
  const order = game.setupOrder.slice(0, game.players.length).map((index) => game.players[index])
  return <Scene name="introduction" title="First to 10 points wins">
    <Tailboard acts={<Tag cords={2} className="big" onClick={onEnter}>Move in</Tag>}>
      <Rope aria-label="Turn order">{order.map((player, index) => <li key={player.id}><Pennant color={player.color}><b>{index + 1}</b> {player.id === viewerPlayerId ? 'You' : player.name}</Pennant></li>)}</Rope>
      <Slab title="First to 10 points wins">
        <p>Everyone places two houses, each with a road. The order turns round after the first lap, so the last player goes twice. Your second house brings one good from every field it touches.</p>
      </Slab>
    </Tailboard>
  </Scene>
}
