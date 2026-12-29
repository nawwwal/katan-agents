import { presentationOf, type GamePresentation } from './presentation'
import type { CharacterId } from './cast'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { currentActorId } from './engine'
import { toDisplayState } from './room'
import type { AgentStatus, BoardOptions, GameAction, GameDisplayState } from './types'
import { openRoomLink, type RoomConnectionState } from './roomLink'
import type { RoomCredentials, RoomView } from './room'

export type { GamePresentation, RoomConnectionState }

type RoomLink = ReturnType<typeof openRoomLink>

const SESSION_PREFIX = 'katan:room-seat'
const CHARACTER_KEY = 'katan:character'
const lastCharacter = () => { try { return localStorage.getItem(CHARACTER_KEY) ?? undefined } catch { return undefined } }

/**
 * How long a hidden tab keeps its socket before letting go of it.
 *
 * A backgrounded tab cannot show anything, but it will happily hold a
 * connection open and beat every fifteen seconds for as long as the browser
 * lives, which on the server side is a room and a function held for a player
 * who walked away. The seat itself is kept by the room for a day, so dropping
 * the socket costs nothing: coming back to the tab reconnects and pulls a fresh
 * snapshot. Nobody loses their place by minimising the window.
 */
const IDLE_SLEEP_MS = 60_000
const normalizeRoomCode = (value: string | null | undefined) => value?.toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, 6) ?? ''
const sessionKey = (code: string) => `${SESSION_PREFIX}:${normalizeRoomCode(code)}`

const storedCredentials = () => {
  try {
    const code = normalizeRoomCode(new URLSearchParams(window.location.search).get('room'))
    if (!code) return undefined
    const value = sessionStorage.getItem(sessionKey(code))
    if (!value) return undefined
    const parsed = JSON.parse(value) as RoomCredentials
    return parsed.code === code && typeof parsed.token === 'string' && typeof parsed.playerId === 'string' ? parsed : undefined
  } catch {
    return undefined
  }
}

const requestRoom = async <T>(path: string, body: unknown): Promise<T> => {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  const payload = await response.json() as { data?: T; error?: { message?: string } }
  if (!response.ok || !payload.data) throw new Error(payload.error?.message ?? 'The room did not answer. Try again.')
  return payload.data
}

export const useGame = () => {
  const [credentials, setCredentials] = useState<RoomCredentials | undefined>(storedCredentials)
  const [room, setRoom] = useState<RoomView>()
  const [game, setGame] = useState<GameDisplayState>()
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [connectionState, setConnectionState] = useState<RoomConnectionState>(credentials ? 'connecting' : 'idle')
  const [presentation, setPresentation] = useState<GamePresentation>()
  const linkRef = useRef<RoomLink | undefined>(undefined)
  const roomRef = useRef<RoomView | undefined>(undefined)
  const gameRef = useRef<GameDisplayState | undefined>(undefined)

  const applySnapshot = useCallback((nextRoom: RoomView) => {
    const currentRoom = roomRef.current
    if (currentRoom?.code === nextRoom.code && nextRoom.updatedAt < currentRoom.updatedAt) return
    roomRef.current = nextRoom
    setRoom(nextRoom)
    setError(undefined)
    if (!nextRoom.game) {
      gameRef.current = undefined
      setGame(undefined)
      setPresentation(undefined)
      return
    }
    const next = toDisplayState(nextRoom.game)
    const shown = gameRef.current
    const dealtAgain = shown && (next.revision < shown.revision || (shown.phase === 'game-over' && next.phase !== 'game-over'))
    const previous = dealtAgain ? undefined : shown
    if (dealtAgain) setPresentation(undefined)
    if (previous && next.revision > previous.revision) {
      const happened = presentationOf(previous, next, nextRoom.viewerPlayerId)
      if (happened) setPresentation(happened)
    }
    gameRef.current = next
    setGame(next)
  }, [])

  useEffect(() => {
    if (!credentials) return
    const link = openRoomLink({
      url: `${window.location.origin.replace(/^http/, 'ws')}/api/ws`,
      credentials,
      hidden: () => document.hidden,
      onRoom: applySnapshot,
      onState: setConnectionState,
      onError: setError,
      onSubmitting: setSubmitting,
      onGone: () => {
        sessionStorage.removeItem(sessionKey(credentials.code))
        setCredentials(undefined)
        gameRef.current = undefined
        setGame(undefined)
        setPresentation(undefined)
        setConnectionState('idle')
      },
    })
    linkRef.current = link
    let sleepTimer = 0
    const onVisibility = () => {
      window.clearTimeout(sleepTimer)
      if (document.hidden && link.awake()) sleepTimer = window.setTimeout(link.sleep, IDLE_SLEEP_MS)
      else if (document.hidden) link.sleep()
      else link.wake()
    }
    const onPageShow = () => { if (!document.hidden) link.wake() }

    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', link.sleep)
    window.addEventListener('pageshow', onPageShow)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', link.sleep)
      window.removeEventListener('pageshow', onPageShow)
      window.clearTimeout(sleepTimer)
      link.close()
      linkRef.current = undefined
    }
  }, [applySnapshot, credentials])

  const remember = useCallback((next: { credentials: RoomCredentials; room: RoomView }) => {
    sessionStorage.setItem(sessionKey(next.credentials.code), JSON.stringify(next.credentials))
    setCredentials(next.credentials)
    applySnapshot(next.room)
  }, [applySnapshot])

  const createRoom = useCallback(async (name: string, seatsTotal: 3 | 4, boardSeed?: number, boardOptions?: BoardOptions) => {
    setBusy(true)
    setError(undefined)
    try {
      remember(await requestRoom('/api/rooms', { name, seatsTotal, boardSeed, boardOptions, character: lastCharacter() }))
      return true
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not create the room.')
      return false
    } finally {
      setBusy(false)
    }
  }, [remember])

  const joinRoom = useCallback(async (code: string, name: string) => {
    setBusy(true)
    setError(undefined)
    try {
      remember(await requestRoom(`/api/rooms/${code.trim().toUpperCase()}/seats`, { name, controller: 'human', character: lastCharacter() }))
      return true
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not join the room.')
      return false
    } finally {
      setBusy(false)
    }
  }, [remember])

  const ask = useCallback((message: Parameters<RoomLink['ask']>[0]) => linkRef.current?.ask(message) ?? false, [])

  const submit = useCallback((action: GameAction) => {
    const current = gameRef.current
    return current ? ask({ type: 'action', requestId: crypto.randomUUID(), expectedRevision: current.revision, action }) : false
  }, [ask])

  const start = useCallback(() => ask({ type: 'start', requestId: crypto.randomUUID() }), [ask])

  const pickCharacter = useCallback((character: CharacterId) => {
    try { localStorage.setItem(CHARACTER_KEY, character) } catch { void 0 }
    return ask({ type: 'character', requestId: crypto.randomUUID(), character })
  }, [ask])

  const reset = useCallback(() => {
    if (credentials) sessionStorage.removeItem(sessionKey(credentials.code))
    linkRef.current?.close()
    linkRef.current = undefined
    roomRef.current = undefined
    gameRef.current = undefined
    setCredentials(undefined)
    setRoom(undefined)
    setGame(undefined)
    setError(undefined)
    setSubmitting(false)
    setConnectionState('idle')
    setPresentation(undefined)
  }, [credentials])

  const thinkingPlayerId = useMemo(() => {
    if (!game || room?.status !== 'playing') return undefined
    const actor = game.players.find((player) => player.id === currentActorId(game))
    return actor?.controller === 'agent' ? actor.id : undefined
  }, [game, room?.status])

  const agentStatuses = useMemo(() => Object.fromEntries((game?.players ?? [])
    .filter((player) => player.controller === 'agent')
    .map((player) => [player.id, {
      state: thinkingPlayerId === player.id ? 'thinking' : 'idle',
      detail: thinkingPlayerId === player.id ? 'Deciding' : 'Local agent',
      revision: game?.revision,
    } satisfies AgentStatus])), [game, thinkingPlayerId])

  return {
    pickCharacter,
    room,
    game,
    hasCredentials: Boolean(credentials),
    viewerPlayerId: room?.viewerPlayerId,
    createRoom,
    joinRoom,
    start,
    reset,
    submit,
    error,
    busy,
    submitting,
    connectionState,
    thinkingPlayerId,
    agentStatuses,
    presentation,
  }
}
