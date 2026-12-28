import { emptyResources, type GameAction, type GameDisplayState } from '../game/types'
import type { Trip } from '../walk/trip'
import type { GamePresentation } from '../game/useGame'
import { fitFrame, HIGH, WIDE, type Fit, type Point } from './frame'
import { goalsOf, islandPieces, type Goal, type Piece, type PlacementMode } from './pieces'
import { table } from './table'
import { truckPieces } from './truck'
import { drive } from '../drive/store'
import { voyage } from './voyage'
import { createLife, type Life } from '../life/life'
import shape from './island.json'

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
const whenIdle = (work: () => void) => { if ('requestIdleCallback' in window) requestIdleCallback(work, { timeout: 6000 }); else setTimeout(work, 1500) }
const targetOf = (action?: GameAction) => action && ('vertexId' in action ? action.vertexId : 'edgeId' in action ? action.edgeId : 'hexId' in action ? action.hexId : undefined)

const createArt = (arrived: (name: string) => void) => {
  const shelf = new Map<string, HTMLImageElement>()
  const art = (name: string, file = `${name}.webp`) => {
    const known = shelf.get(name)
    if (known) return known.complete && known.naturalWidth ? known : undefined
    const image = new Image()
    shelf.set(name, image)
    image.onload = () => arrived(name)
    image.src = `/paint/${file}`
    return undefined
  }
  const plate = (name: string, large: boolean) => {
    const quick = art(name)
    return (large && quick ? art(`${name}@2`) : undefined) ?? quick
  }
  return { art, plate }
}

export const createStage = (host: HTMLElement) => {
  const canvas = document.createElement('canvas')
  const land = document.createElement('canvas')
  const living = document.createElement('canvas')
  host.append(living, canvas)
  const pen = canvas.getContext('2d')!
  const under = land.getContext('2d', { alpha: false })!
  let props: StageProps | undefined
  let goals: Goal[] = []
  let hovered: string | undefined
  let fit: Fit = { scale: 1, left: 0, top: 0 }
  let ratio = 1
  let laid = ''
  let life: Life | undefined
  let gone = false
  let due = 0
  const ask = () => { due ||= requestAnimationFrame(draw) }
  let ground: ImageData | undefined
  const { art, plate } = createArt((name) => {
    if (name === 'field-map') ground = readMap()
    laid = ''
    ask()
  })
  const large = () => fit.scale * ratio > 1.12
  const readMap = () => {
    const image = art('field-map')
    if (!image) return
    const page = new OffscreenCanvas(image.naturalWidth, image.naturalHeight).getContext('2d')!
    page.drawImage(image, 0, 0)
    return page.getImageData(0, 0, image.naturalWidth, image.naturalHeight)
  }
  art('field-map', 'field-map.png')
  const fieldAt = (at: Point) => {
    if (!ground || at.x < 0 || at.y < 0 || at.x >= WIDE || at.y >= HIGH) return
    const column = Math.floor((at.x / WIDE) * ground.width)
    const row = Math.floor((at.y / HIGH) * ground.height)
    return ground.data[(row * ground.width + column) * 4] - 1
  }
  const surface = new Map<string, CanvasPattern>()
  const weave = (on: CanvasRenderingContext2D, name: string) => {
    const known = surface.get(name)
    const image = known ? undefined : art(name)
    if (!image) return known
    const cloth = new OffscreenCanvas(image.naturalWidth, Math.round(image.naturalHeight * 0.6))
    cloth.getContext('2d')!.drawImage(image, 0, -image.naturalHeight * 0.2)
    const pattern = on.createPattern(cloth, 'repeat')!
    pattern.setTransform(new DOMMatrix().scale(0.3))
    surface.set(name, pattern)
    return pattern
  }
  const scrap = document.createElement('canvas')
  const snip = scrap.getContext('2d')!

  const brush: { [Kind in Piece['kind']]: (on: CanvasRenderingContext2D, piece: Extract<Piece, { kind: Kind }>) => void } = {
    field: (on, piece) => {
      const image = plate(piece.art, large())
      const masks = art('field-masks')
      if (!image || !masks) return
      const [fromX, fromY, wide, high, x, y] = piece.mask
      const size = on.getTransform().a
      const grain = image.naturalWidth / WIDE
      scrap.width = Math.ceil(wide * size)
      scrap.height = Math.ceil(high * size)
      snip.imageSmoothingQuality = 'high'
      snip.drawImage(image, x * grain, y * grain, wide * grain, high * grain, 0, 0, scrap.width, scrap.height)
      snip.globalCompositeOperation = 'destination-in'
      snip.drawImage(masks, fromX, fromY, wide, high, 0, 0, scrap.width, scrap.height)
      on.drawImage(scrap, x, y, scrap.width / size, scrap.height / size)
    },
    cut: (on, piece) => {
      const image = art(piece.art)
      if (!image) return
      const wide = (piece.tall * image.naturalWidth) / image.naturalHeight
      on.globalAlpha = piece.faint ?? 1
      on.drawImage(image, piece.x - wide / 2, piece.y - (piece.anchor === 'foot' ? piece.tall : piece.tall / 2), wide, piece.tall)
      on.globalAlpha = 1
    },
    path: (on, piece) => {
      const stroke = (style: string | CanvasPattern | undefined, wide: number, drop = 0) => {
        if (!style) return
        on.beginPath()
        piece.points.forEach(([x, y]) => on.lineTo(x, y + drop))
        on.lineWidth = wide
        on.strokeStyle = style
        on.stroke()
      }
      on.save()
      on.lineJoin = 'round'
      if (piece.art) {
        on.lineCap = 'butt'
        stroke('rgba(52, 28, 120, .55)', piece.thick * 1.4, piece.thick * 0.4)
        stroke('#fbe6bf', piece.thick * 1.24)
        stroke(weave(on, piece.art), piece.thick)
      } else {
        on.lineCap = 'round'
        on.setLineDash([piece.thick * 2.2, piece.thick * 2.4])
        stroke('rgba(40, 20, 100, .5)', piece.thick * 1.2, piece.thick * 0.6)
        stroke('#fff3dc', piece.thick)
      }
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

  const enliven = () => {
    if (!life || !props || !ground) return
    const { hexes, seed } = { ...props.game.board, seed: props.game.board.hexes.map((tile) => tile.terrain).join() }
    life.dress({ key: seed, sheet: land, terrains: hexes.map((tile) => tile.terrain), hills: hexes.map((tile, index) => ({ index, ...shape.fields[tile.id as keyof typeof shape.fields] })) })
  }
  const layLand = (fields: Piece[]) => {
    const grain = Math.min(2, Math.max(0.6, fit.scale * ratio))
    const key = `${grain}:${fields.map((piece) => piece.kind === 'field' ? piece.id + piece.art : '').join()}`
    if (key === laid) return
    laid = key
    land.width = Math.round(WIDE * grain)
    land.height = Math.round(HIGH * grain)
    under.imageSmoothingQuality = 'high'
    under.setTransform(grain, 0, 0, grain, 0, 0)
    const frame = plate('island', large())
    if (frame) under.drawImage(frame, 0, 0, WIDE, HIGH)
    paint(under, fields)
    enliven()
  }

  const draw = () => {
    due = 0
    if (!props || !canvas.width) return
    const viewer = props.game.players.find((player) => player.id === props!.viewerPlayerId)
    const pieces = islandPieces(props.game, goals, { pending: targetOf(props.pendingAction), hovered: table.hint ?? hovered, color: viewer?.color })
    layLand(pieces.filter((piece) => piece.kind === 'field'))
    const { hexes, robberHexId } = props.game.board
    const haunted = hexes.findIndex((tile) => tile.id === robberHexId)
    const hill = shape.fields[robberHexId as keyof typeof shape.fields]
    life?.haunt(haunted < 0 ? undefined : { index: haunted, ...hill })
    pen.setTransform(1, 0, 0, 1, 0, 0)
    pen.clearRect(0, 0, canvas.width, canvas.height)
    pen.imageSmoothingQuality = 'high'
    pen.setTransform(fit.scale * ratio, 0, 0, fit.scale * ratio, fit.left * ratio, fit.top * ratio)
    if (!life) pen.drawImage(land, 0, 0, WIDE, HIGH)
    paint(pen, pieces.filter((piece) => piece.kind !== 'field' && !(life && piece.kind === 'cut' && piece.art === 'giant' && piece.x === hill?.at[0] && piece.y === hill.at[1])))
    if (art('island') && !drive.present) lift()
    if (!props.cinematic) paint(pen, truckPieces(props.game, viewer?.resources ?? emptyResources(), table.spend))
  }

  const spot = (event: PointerEvent): Point => {
    const box = host.getBoundingClientRect()
    return { x: (event.clientX - box.left - fit.left) / fit.scale, y: (event.clientY - box.top - fit.top) / fit.scale }
  }
  const goalAt = (at: Point) => {
    const field = fieldAt(at)
    const stood = goals.find((goal) => goal.path === undefined && goal.field !== undefined && goal.field === field)
    if (stood) return stood
    return goals.reduce<{ goal?: Goal; gap: number }>((best, goal) => {
      if (goal.field !== undefined) return best
      const gap = Math.min(...(goal.path ?? [[goal.x, goal.y]]).map(([x, y]) => Math.hypot(x - at.x, y - at.y)))
      return gap < best.gap ? { goal, gap } : best
    }, { gap: REACH }).goal
  }
  const move = (event: PointerEvent) => {
    const at = spot(event)
    life?.look(at)
    const next = goalAt(at)?.id
    host.style.cursor = next ? 'pointer' : open(at) ? 'zoom-in' : 'default'
    if (next === hovered) return
    hovered = next
    ask()
  }
  const leave = () => { life?.look(); hovered = undefined; ask() }
  const page = () => {
    const grain = Math.min(2, Math.max(1, fit.scale * ratio))
    const sheet = document.createElement('canvas')
    sheet.width = Math.round(WIDE * grain)
    sheet.height = Math.round(HIGH * grain)
    const on = sheet.getContext('2d')!
    on.scale(grain, grain)
    on.imageSmoothingQuality = 'high'
    return { sheet, on }
  }
  const portrait = () => {
    const viewer = props!.game.players.find((player) => player.id === props!.viewerPlayerId)
    const [isle, goods] = [page(), page()]
    if (life) life.portrait(isle.on, isle.sheet.width)
    else isle.on.drawImage(land, 0, 0, WIDE, HIGH)
    paint(isle.on, islandPieces(props!.game, [], {}).filter((piece) => piece.kind !== 'field'))
    paint(goods.on, truckPieces(props!.game, viewer?.resources ?? emptyResources()))
    return { isle: isle.sheet, goods: goods.sheet }
  }
  const open = (at: Point) => Boolean(props && !props.cinematic && !goals.length && (fieldAt(at) ?? -1) >= 0)
  let trip: Promise<Trip | undefined> | undefined
  const prepare = () => trip ??= import('../walk/trip').then(({ createTrip }) => createTrip(host.parentElement!, host)).then((made) => { if (made && props) made.plan(props.game, props.viewerPlayerId); return made }).catch(() => undefined)
  const go = async (at?: Point) => {
    if (voyage.phase !== 'home') return
    voyage.phase = 'going'
    const ready = await prepare()
    if (!ready || !props || !host.isConnected) { voyage.phase = 'home'; return }
    ready.plan(props.game, props.viewerPlayerId)
    await ready.surveyed()
    if (!props || !host.isConnected) { voyage.phase = 'home'; return }
    ready.go(portrait(), at)
  }
  voyage.go = () => { void go() }
  const press = (event: PointerEvent) => {
    const at = spot(event)
    const goal = event.button === 0 ? goalAt(at) : undefined
    if (event.button === 0 && !goal && open(at)) void go(at)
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
    fit = { ...fit, left: Math.round(fit.left * ratio) / ratio, top: Math.round(fit.top * ratio) / ratio }
    life?.size(canvas.width, canvas.height, fit.left * ratio, fit.top * ratio, fit.scale * ratio)
    draw()
  })
  watcher.observe(host)
  const quiet = table.listen(ask)
  void createLife(living, fieldAt).then((made) => {
    if (gone || !made) { made?.dispose(); return }
    life = made
    life.size(canvas.width, canvas.height, fit.left * ratio, fit.top * ratio, fit.scale * ratio)
    laid = ''
    ask()
  }).catch(() => living.remove())

  return {
    sync: (next: StageProps) => {
      props = next
      goals = goalsOf(next.game, next.placementMode, next.interactive)
      if (hovered && !goals.some((goal) => goal.id === hovered)) hovered = undefined
      ask()
      if (!next.cinematic && !trip) whenIdle(() => { void prepare() })
      else void trip?.then((made) => made?.plan(next.game, next.viewerPlayerId))
    },
    dispose: () => {
      gone = true
      life?.dispose()
      living.remove()
      cancelAnimationFrame(due)
      watcher.disconnect()
      quiet()
      voyage.go = undefined
      void trip?.then((made) => made?.dispose())
      host.removeEventListener('pointermove', move)
      host.removeEventListener('pointerleave', leave)
      host.removeEventListener('pointerup', press)
      canvas.remove()
    },
  }
}
