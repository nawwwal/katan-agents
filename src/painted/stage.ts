import { emptyResources, type GameAction, type GameDisplayState } from '../game/types'
import type { GamePresentation } from '../game/useGame'
import { fitFrame, HIGH, inside, WIDE, type Fit, type Point } from './frame'
import { goalsOf, islandPieces, type Goal, type Piece, type PlacementMode } from './pieces'
import { table } from './table'
import { truckPieces } from './truck'

export type StageProps = {
  game: GameDisplayState
  placementMode: PlacementMode
  pendingAction?: GameAction
  presentation?: GamePresentation
  cinematic?: boolean
  onAction: (action: GameAction) => void
  onConfirm?: () => void
  interactive: boolean
  viewerPlayerId?: string
}

const REACH = 30
const targetOf = (action?: GameAction) => action && ('vertexId' in action ? action.vertexId : 'edgeId' in action ? action.edgeId : 'hexId' in action ? action.hexId : undefined)

const createArt = (arrived: () => void) => {
  const shelf = new Map<string, HTMLImageElement>()
  return (name: string) => {
    const known = shelf.get(name)
    if (known) return known.complete && known.naturalWidth ? known : undefined
    const image = new Image()
    shelf.set(name, image)
    image.onload = arrived
    image.src = `/paint/${name}.webp`
    return undefined
  }
}

export const createStage = (host: HTMLElement) => {
  const canvas = document.createElement('canvas')
  const land = document.createElement('canvas')
  host.appendChild(canvas)
  const pen = canvas.getContext('2d', { alpha: false })!
  const under = land.getContext('2d', { alpha: false })!
  let props: StageProps | undefined
  let goals: Goal[] = []
  let hovered: string | undefined
  let fit: Fit = { scale: 1, left: 0, top: 0 }
  let ratio = 1
  let laid = ''
  let due = 0
  const ask = () => { due ||= requestAnimationFrame(draw) }
  const art = createArt(() => { laid = ''; ask() })

  const brush: { [Kind in Piece['kind']]: (on: CanvasRenderingContext2D, piece: Extract<Piece, { kind: Kind }>) => void } = {
    field: (on, piece) => {
      const image = art(piece.art)
      if (!image) return
      on.save()
      on.beginPath()
      piece.corners.forEach((corner) => on.lineTo(corner.x, corner.y))
      on.clip()
      on.drawImage(image, 0, 0, WIDE, HIGH)
      on.restore()
    },
    cut: (on, piece) => {
      const image = art(piece.art)
      if (!image) return
      const wide = (piece.tall * image.naturalWidth) / image.naturalHeight
      on.globalAlpha = piece.faint ?? 1
      on.drawImage(image, piece.x - wide / 2, piece.y - (piece.anchor === 'foot' ? piece.tall : piece.tall / 2), wide, piece.tall)
      on.globalAlpha = 1
    },
    strip: (on, piece) => {
      const image = art(piece.art)
      if (!image) return
      const long = Math.hypot(piece.to.x - piece.from.x, piece.to.y - piece.from.y)
      const wide = Math.min(image.naturalWidth, (image.naturalHeight * long) / piece.thick)
      on.save()
      on.globalAlpha = piece.faint ?? 1
      on.translate(piece.from.x, piece.from.y)
      on.rotate(Math.atan2(piece.to.y - piece.from.y, piece.to.x - piece.from.x))
      on.drawImage(image, 0, 0, wide, image.naturalHeight, 0, -piece.thick / 2, long, piece.thick)
      on.restore()
    },
  }
  const lift = () => {
    const veil = document.getElementById('veil')
    if (!veil) return
    veil.classList.add('lifted')
    setTimeout(() => veil.remove(), 400)
  }
  const paint = (on: CanvasRenderingContext2D, pieces: Piece[]) => pieces.forEach((piece) => (brush[piece.kind] as (on: CanvasRenderingContext2D, piece: Piece) => void)(on, piece))

  const layLand = (fields: Piece[]) => {
    const key = `${canvas.width}x${canvas.height}:${fields.map((piece) => 'art' in piece ? piece.art : '').join()}`
    if (key === laid) return
    laid = key
    land.width = canvas.width
    land.height = canvas.height
    under.imageSmoothingQuality = 'high'
    under.setTransform(fit.scale * ratio, 0, 0, fit.scale * ratio, fit.left * ratio, fit.top * ratio)
    const frame = art('island')
    if (frame) under.drawImage(frame, 0, 0, WIDE, HIGH)
    paint(under, fields)
  }

  const draw = () => {
    due = 0
    if (!props || !canvas.width) return
    const viewer = props.game.players.find((player) => player.id === props!.viewerPlayerId)
    const pieces = islandPieces(props.game, goals, { pending: targetOf(props.pendingAction), hovered: table.hint ?? hovered, color: viewer?.color })
    layLand(pieces.filter((piece) => piece.kind === 'field'))
    pen.setTransform(1, 0, 0, 1, 0, 0)
    pen.drawImage(land, 0, 0)
    pen.imageSmoothingQuality = 'high'
    pen.setTransform(fit.scale * ratio, 0, 0, fit.scale * ratio, fit.left * ratio, fit.top * ratio)
    paint(pen, pieces.filter((piece) => piece.kind !== 'field'))
    if (art('island')) lift()
    if (!props.cinematic) paint(pen, truckPieces(props.game, viewer?.resources ?? emptyResources(), table.spend))
  }

  const spot = (event: PointerEvent): Point => {
    const box = host.getBoundingClientRect()
    return { x: (event.clientX - box.left - fit.left) / fit.scale, y: (event.clientY - box.top - fit.top) / fit.scale }
  }
  const goalAt = (at: Point) => goals.reduce<{ goal?: Goal; gap: number }>((best, goal) => {
    const gap = goal.corners ? inside(at, goal.corners) ? 0 : Infinity : Math.hypot(goal.x - at.x, goal.y - at.y)
    return gap < best.gap ? { goal, gap } : best
  }, { gap: REACH }).goal
  const move = (event: PointerEvent) => {
    const next = goalAt(spot(event))?.id
    host.style.cursor = next ? 'pointer' : 'default'
    if (next === hovered) return
    hovered = next
    ask()
  }
  const leave = () => { hovered = undefined; ask() }
  const press = (event: PointerEvent) => {
    const goal = event.button === 0 ? goalAt(spot(event)) : undefined
    if (!goal || !props) return
    if (targetOf(props.pendingAction) === goal.id) props.onConfirm?.()
    else props.onAction(goal.action)
  }
  host.addEventListener('pointermove', move)
  host.addEventListener('pointerleave', leave)
  host.addEventListener('pointerup', press)
  const watcher = new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect
    ratio = Math.min(2, devicePixelRatio)
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
    fit = fitFrame(width, height)
    draw()
  })
  watcher.observe(host)
  const quiet = table.listen(ask)

  return {
    sync: (next: StageProps) => {
      props = next
      goals = goalsOf(next.game, next.placementMode, next.interactive)
      if (hovered && !goals.some((goal) => goal.id === hovered)) hovered = undefined
      ask()
    },
    dispose: () => {
      cancelAnimationFrame(due)
      watcher.disconnect()
      quiet()
      host.removeEventListener('pointermove', move)
      host.removeEventListener('pointerleave', leave)
      host.removeEventListener('pointerup', press)
      canvas.remove()
    },
  }
}
