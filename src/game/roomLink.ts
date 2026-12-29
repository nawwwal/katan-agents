import type { ClientRoomMessage, RoomCredentials, RoomView, ServerRoomMessage } from './room'

export type RoomConnectionState = 'idle' | 'connecting' | 'connected' | 'reconnecting'

type Ask = Extract<ClientRoomMessage, { requestId: string }>

export type RoomLinkOptions = {
  url: string
  credentials: RoomCredentials
  hidden: () => boolean
  onRoom: (room: RoomView) => void
  onState: (state: RoomConnectionState) => void
  onError: (message: string | undefined) => void
  onSubmitting: (submitting: boolean) => void
  onGone: () => void
  answerMs?: number
  helloMs?: number
  beatMs?: number
}

const ANSWER_MS = 3_000
const HELLO_MS = 8_000
const BEAT_MS = 8_000
const FIRST_RETRY_MS = 250
const MAX_RETRY_MS = 10_000
const UNREACHABLE_AFTER = 3
const MAX_RESENDS = 3
const SEAT_LOST = ['invalid_seat_token', 'room_not_found']
const ALREADY_LANDED = ['stale_revision', 'room_started']

const landed = (ask: Ask, room: RoomView) => {
  if (ask.type === 'action') return room.game?.revision !== ask.expectedRevision
  if (ask.type === 'start') return room.status === 'playing'
  return false
}

export const openRoomLink = ({ url, credentials, hidden, onRoom, onState, onError, onSubmitting, onGone, answerMs = ANSWER_MS, helloMs = HELLO_MS, beatMs = BEAT_MS }: RoomLinkOptions) => {
  type Timer = ReturnType<typeof setTimeout>
  let live: { send: (message: ClientRoomMessage) => void; drop: () => void; seated: boolean } | undefined
  let held: { ask: Ask; resends: number } | undefined
  let answerTimer: Timer | undefined
  let retryTimer: Timer | undefined
  let retryMs = FIRST_RETRY_MS
  let failures = 0
  let everSeated = false
  let sleeping = false
  let closed = false
  let newest = 0

  const release = () => {
    clearTimeout(answerTimer)
    if (!held) return
    held = undefined
    onSubmitting(false)
  }

  const awaitAnswer = () => {
    clearTimeout(answerTimer)
    if (held) answerTimer = setTimeout(() => live?.drop(), answerMs * (held.resends + 1))
  }

  const resend = () => {
    if (!held || !live) return
    if (held.resends >= MAX_RESENDS) {
      release()
      onError('That move did not reach the room. Try it again in a second.')
      return
    }
    held.resends += 1
    live.send(held.ask)
    awaitAnswer()
  }

  const retry = () => {
    retryTimer = setTimeout(connect, retryMs + Math.random() * retryMs * 0.3)
    retryMs = Math.min(retryMs * 2, MAX_RETRY_MS)
  }

  const connect = () => {
    if (closed || sleeping) return
    if (hidden()) return sleep()
    onState(everSeated ? 'reconnecting' : 'connecting')
    const socket = new WebSocket(url)
    let silence: Timer | undefined
    let beat: Timer | undefined
    let told = false
    let dropped = false

    const expectAnything = (ms: number) => {
      clearTimeout(silence)
      silence = setTimeout(() => link.drop(), ms)
    }

    const link = {
      seated: false,
      send: (message: ClientRoomMessage) => { if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message)) },
      drop: () => {
        if (dropped) return
        dropped = true
        clearTimeout(silence)
        clearTimeout(beat)
        clearTimeout(answerTimer)
        if (live === link) live = undefined
        socket.close()
        if (closed || sleeping) return
        if (hidden()) return sleep()
        if (!link.seated) failures += 1
        onState('reconnecting')
        if (failures >= UNREACHABLE_AFTER && !told) onError('Cannot reach the room. Still trying, and your seat is held.')
        retry()
      },
    }
    live = link

    const nextBeat = () => {
      clearTimeout(beat)
      beat = setTimeout(() => {
        link.send({ type: 'ping' })
        expectAnything(answerMs)
      }, beatMs)
    }

    expectAnything(helloMs)
    socket.addEventListener('open', () => link.send({ type: 'hello', code: credentials.code, token: credentials.token }))
    socket.addEventListener('close', link.drop)
    socket.addEventListener('error', link.drop)
    socket.addEventListener('message', (event) => {
      if (dropped) return
      let message: ServerRoomMessage
      try {
        message = JSON.parse(String(event.data)) as ServerRoomMessage
      } catch {
        onError('Lost the thread of the room. Reconnecting.')
        return link.drop()
      }
      if (message.type === 'snapshot') {
        const rejoined = !link.seated
        link.seated = true
        everSeated = true
        failures = 0
        retryMs = FIRST_RETRY_MS
        if (message.room.updatedAt >= newest) {
          newest = message.room.updatedAt
          if (held && landed(held.ask, message.room)) release()
          onRoom(message.room)
        }
        if (rejoined) {
          onState('connected')
          resend()
        }
      } else if (message.type === 'ack') {
        onError(undefined)
        if (held?.ask.requestId === message.requestId) {
          if (held.ask.type === 'action') awaitAnswer()
          else release()
        }
      } else if (message.type === 'error') {
        told = true
        const repeated = held?.ask.requestId === message.requestId && held?.resends && ALREADY_LANDED.includes(message.error.code)
        if (!repeated) onError(message.error.message)
        if (message.requestId && held?.ask.requestId === message.requestId) release()
        if (SEAT_LOST.includes(message.error.code)) {
          close()
          onGone()
          return
        }
      }
      if (link.seated) {
        clearTimeout(silence)
        nextBeat()
      }
    })
  }

  const sleep = () => {
    if (sleeping || closed) return
    sleeping = true
    clearTimeout(retryTimer)
    release()
    onState('reconnecting')
    live?.drop()
  }

  const wake = () => {
    if (!sleeping || closed) return
    sleeping = false
    retryMs = FIRST_RETRY_MS
    failures = 0
    connect()
  }

  const close = () => {
    if (closed) return
    closed = true
    clearTimeout(retryTimer)
    release()
    live?.drop()
  }

  const ask = (message: Ask) => {
    if (held?.ask.type === 'action') return false
    if (!live?.seated) {
      onError('Still reconnecting. That move did not go through, so try it again in a second.')
      return false
    }
    held = { ask: message, resends: 0 }
    if (message.type === 'action') onSubmitting(true)
    live.send(message)
    awaitAnswer()
    return true
  }

  connect()
  return { ask, sleep, wake, close, awake: () => Boolean(live?.seated) }
}
