import { emptyResources, type GameAction, type GameDisplayState } from '../game/types'
import type { Trip } from '../walk/trip'
import type { GamePresentation } from '../game/useGame'
import { fitFrame, HIGH, WIDE, WING, type Fit, type Point, view } from './frame'
import { goalsOf, islandPieces, type Goal, type Piece, type PlacementMode } from './pieces'
import { createShow } from './show'
import { table } from './table'
import { truckPieces } from './truck'
import { drive } from '../drive/store'
import { voyage } from './voyage'
import { veilOf } from '../life/air'
import { anchorOf, type Stride } from '../life/props'
import { cutout } from '../life/sprites'
import { mooringsOf, type Mooring } from './quay'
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
const FOLD = 48
const SEAT = { coral: '#f0404e', blue: '#3c78f4', amber: '#ffb01f', ivory: '#b9a4d8' }
const isGoal = (piece: Piece) => piece.kind === 'post' || piece.kind === 'path'
const isMark = (piece: Piece): piece is Extract<Piece, { kind: 'cut' }> => piece.kind === 'cut' && (piece.art === 'robber' || piece.number !== undefined)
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
  const veil = veilOf()
  let gone = false
  let due = 0
  const show = createShow()
  const still = document.createElement('canvas')
  const quill = still.getContext('2d')!
  let stale = true
  const redo = () => { stale = true; ask() }
  const ask = () => { due ||= requestAnimationFrame(draw) }
  let ground: ImageData | undefined
  const { art, plate } = createArt((name) => {
    if (name === 'field-map') ground = readMap()
    laid = ''
    redo()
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
  for (const name of ['living', 'bloom', 'frame-house', 'frame-town']) art(name)
  const fieldAt = (at: Point) => {
    if (!ground || at.x < 0 || at.y < 0 || at.x >= WIDE || at.y >= HIGH) return
    const column = Math.floor((at.x / WIDE) * ground.width)
    const row = Math.floor((at.y / HIGH) * ground.height)
    return ground.data[(row * ground.width + column) * 4] - 1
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
      const top = piece.anchor === 'foot' ? -piece.tall : -piece.tall / 2
      if (!piece.faint && !piece.turn && piece.rise === undefined && !piece.above && (piece.below ?? 1) >= 1) { on.drawImage(image, piece.x - wide / 2, piece.y + top, wide, piece.tall); return }
      on.save()
      on.globalAlpha = piece.faint ?? 1
      on.translate(piece.x, piece.y)
      if (piece.turn) on.rotate(piece.turn)
      if (piece.rise !== undefined) on.scale(1, piece.rise)
      const edge = piece.above ?? piece.below
      if (edge !== undefined && (piece.above ?? 1) > 0) {
        const under = piece.below !== undefined
        const line = -piece.tall * 1.12 * edge + piece.tall * 0.06
        on.beginPath()
        for (let i = 0; i <= 12; i += 1) on.lineTo((i / 12 - 0.5) * wide * 1.1, line + Math.sin(i * 12.9 + Math.floor(edge * 11)) * piece.tall * 0.07)
        on.lineTo(wide * 0.55, under ? piece.tall : -piece.tall * 2)
        on.lineTo(-wide * 0.55, under ? piece.tall : -piece.tall * 2)
        on.clip()
      }
      on.drawImage(image, -wide / 2, top, wide, piece.tall)
      on.restore()
    },
    path: (on, piece) => {
      on.save()
      on.lineCap = on.lineJoin = 'round'
      on.setLineDash(piece.whole ? [] : [piece.thick * 2, piece.thick * 2.6])
      for (const [color, wide, drop] of [['rgba(40, 20, 100, .6)', 1.7, 0.4], ['#fff3dc', 1.5, 0], [SEAT[piece.seat], 0.86, 0]] as const) {
        on.beginPath()
        piece.points.forEach(([x, y]) => on.lineTo(x, y + drop * piece.thick))
        on.lineWidth = piece.thick * wide
        on.strokeStyle = color
        on.stroke()
      }
      on.restore()
    },
    lane: (on, piece) => {
      const long = piece.points.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - piece.points[i][0], y - piece.points[i][1]), 0)
      on.save()
      on.lineJoin = 'round'
      for (const [color, wide, aside, dash] of [['rgba(30, 18, 92, .55)', 2.7, 0.3, undefined], ['#d9824e', 1.12, 0.1, undefined], ['#fbd9a0', 0.94, 0, undefined], ['#fff0cf', 0.4, -0.16, [23, 9, 11, 5]], ['rgba(222, 128, 84, .8)', 0.13, 0.24, [9, 17, 15, 12]]] as const) {
        on.lineCap = dash ? 'butt' : 'round'
        on.setLineDash(dash ? dash.map((part) => part * piece.thick * 0.12) : [long * piece.front, long * 2])
        if (dash && piece.front < 1) continue
        on.beginPath()
        piece.points.forEach(([x, y]) => on.lineTo(x, y + aside * piece.thick))
        on.lineWidth = piece.thick * wide
        on.strokeStyle = color
        on.stroke()
      }
      on.restore()
    },
    bloom: (on, piece) => {
      const image = art('bloom')
      if (!image) return
      const tall = (piece.wide * 72) / 132
      on.drawImage(image, piece.column * 132, piece.row * 72, 132, 72, piece.x - piece.wide / 2, piece.y - tall, piece.wide, tall)
    },
    shade: (on, piece) => {
      on.fillStyle = 'rgba(34, 18, 96, .42)'
      on.beginPath()
      on.ellipse(piece.x, piece.y, piece.wide, piece.wide * 0.3, 0, 0, Math.PI * 2)
      on.fill()
    },
    post: (on, piece) => {
      const image = art(piece.art)
      if (!image) return
      const [x, top] = [piece.x - piece.tall * 0.3, piece.y - piece.tall]
      on.lineCap = 'round'
      for (const [color, wide, aside] of [['rgba(30, 18, 92, .6)', 0.16, 0.05], ['#ffe2ad', 0.075, 0]] as const) {
        on.beginPath()
        on.moveTo(x + aside * piece.tall, top)
        on.lineTo(x + aside * piece.tall, piece.y)
        on.lineWidth = piece.tall * wide
        on.strokeStyle = color
        on.stroke()
      }
      const wide = piece.tall * 0.72
      on.drawImage(image, x, top, wide, (wide * image.naturalHeight) / image.naturalWidth)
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
    const key = `${fit.left > 0 && Boolean(art('island-wings'))}:${grain}:${fields.map((piece) => piece.kind === 'field' ? piece.id + piece.art : '').join()}`
    if (key === laid) return
    laid = key
    land.width = Math.round((WIDE + 2 * WING) * grain)
    land.height = Math.round(HIGH * grain)
    under.imageSmoothingQuality = 'high'
    under.setTransform(grain, 0, 0, grain, WING * grain, 0)
    const frame = plate('island', large())
    const wings = fit.left > 0 ? art('island-wings') : undefined
    if (frame) under.drawImage(frame, 0, 0, WIDE, HIGH)
    if (wings) for (const [from, to] of [[0, -WING], [wings.naturalWidth / 2, WIDE - FOLD]]) under.drawImage(wings, from, 0, wings.naturalWidth / 2, wings.naturalHeight, to, 0, WING + FOLD, HIGH)
    paint(under, fields)
    enliven()
  }

  const draw = () => {
    due = 0
    if (!props || !canvas.width) return
    const clock = performance.now() / 1000
    if (show.settle(clock)) stale = true
    const viewer = props.game.players.find((player) => player.id === props!.viewerPlayerId)
    const ages = show.ages(clock)
    const look = { pending: targetOf(props.pendingAction), hovered: table.hint ?? hovered, color: viewer?.color, ages }
    const place = (on: CanvasRenderingContext2D) => { on.imageSmoothingQuality = 'high'; on.setTransform(fit.scale * ratio, 0, 0, fit.scale * ratio, fit.left * ratio, fit.top * ratio) }
    if (stale) {
      stale = false
      const pieces = islandPieces(props.game, goals, { ...look, only: 'still' })
      layLand(pieces.filter((piece) => piece.kind === 'field'))
      const { hexes, robberHexId } = props.game.board
      const haunted = hexes.findIndex((tile) => tile.id === robberHexId)
      const hill = shape.fields[robberHexId as keyof typeof shape.fields]
      life?.haunt(haunted < 0 ? undefined : { index: haunted, ...hill })
      still.width = canvas.width
      still.height = canvas.height
      place(quill)
      if (!life) quill.drawImage(land, -WING, 0, WIDE + 2 * WING, HIGH)
      const moorings = mooringsOf(props.game)
      life?.moor(moorings)
      if (!life) moorings.forEach((mooring) => berth(quill, mooring))
      moorings.forEach((mooring) => tether(quill, mooring))
      const upright = pieces.filter((piece) => piece.kind !== 'field' && !(life && isMark(piece)))
      paint(quill, upright.filter((piece) => !isGoal(piece)))
      quill.globalCompositeOperation = life ? 'source-atop' : 'source-over'
      quill.drawImage(veil, -WING, 0, WIDE + 2 * WING, HIGH)
      quill.globalCompositeOperation = 'source-over'
      paint(quill, upright.filter(isGoal))
      life?.mark(
        islandPieces(props.game, goals, look).flatMap((piece) => piece.kind === 'cut' && piece.number !== undefined ? [{ number: piece.number, x: piece.x, y: piece.y, tall: piece.tall }] : []),
        pieces.flatMap((piece) => piece.kind === 'cut' && /^(house|town)-/.test(piece.art) ? [{ x: piece.x, y: piece.y, tall: piece.tall }] : []),
        props.game.phase === 'move-robber' || props.game.phase === 'discard',
      )
      if (art('island') && !drive.present) lift()
      if (!props.cinematic) paint(quill, truckPieces(props.game, viewer?.resources ?? emptyResources(), table))
    }
    pen.setTransform(1, 0, 0, 1, 0, 0)
    pen.clearRect(0, 0, canvas.width, canvas.height)
    pen.drawImage(still, 0, 0)
    life?.glow(show.busy ? props.game.board.hexes.map((tile) => ages.lamp(tile.id)) : [])
    const stride = life?.stride
    if (!show.busy && !stride) return
    place(pen)
    if (stride) stalk(stride)
    if (!show.busy) return
    paint(pen, [...islandPieces(props.game, [], { ages, only: 'moving' }).filter((piece) => !(life && isMark(piece))), ...show.goods(clock)])
    ask()
  }

  const berth = (on: CanvasRenderingContext2D, { sail, x, y, tall }: Mooring) => {
    const sheet = art('living')
    if (!sheet) return
    const [left, top, wide, high] = cutout(sail)
    on.drawImage(sheet, left, top, wide, high, x - (tall * wide) / high / 2, y - tall, (tall * wide) / high, tall)
  }
  const tether = (on: CanvasRenderingContext2D, { x, y, tall, corners }: Mooring) => corners.forEach(({ at: [fromX, fromY], seat }) => {
    const to = { x: x + Math.max(-0.34, Math.min(0.34, (fromX - x) / 160)) * tall, y: y - tall * 0.16 }
    const near = tall / 118
    const sag = Math.max(fromY, to.y) + 13 * near
    on.save()
    on.lineCap = 'round'
    for (const [color, wide, drop] of [['rgba(34, 18, 96, .62)', 6.4, 2], ['#ffe9c4', 3.8, 0], ...(seat ? [[SEAT[seat], 2, 0] as const] : [])] as const) {
      on.beginPath()
      on.moveTo(fromX, fromY + drop * near)
      on.quadraticCurveTo((fromX + to.x) / 2, sag + drop * near, to.x, to.y + drop * near)
      on.lineWidth = wide * near
      on.strokeStyle = color
      on.stroke()
    }
    for (const [color, size, drop] of [['rgba(34, 18, 96, .62)', 6.6, 2], ['#ffe9c4', 5, 0], [seat ? SEAT[seat] : '#a8583a', 3.1, 0]] as const) {
      on.beginPath()
      on.arc(fromX, fromY + drop * near, size * near, 0, Math.PI * 2)
      on.fillStyle = color
      on.fill()
    }
    on.restore()
  })

  const stalk = ({ pose, foot, size, face, high }: Stride) => {
    const sheet = art('living')
    if (!sheet) return
    const [x, y, wide, tall] = cutout(`robber${pose}`)
    pen.save()
    pen.translate(foot.x, foot.y - high)
    pen.scale(size * face, size)
    pen.drawImage(sheet, x, y, wide, tall, -anchorOf(pose), -tall, wide, tall)
    pen.restore()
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
    redo()
  }
  const leave = () => { life?.look(); hovered = undefined; redo() }
  const page = () => {
    const grain = 2
    const sheet = document.createElement('canvas')
    sheet.width = Math.round((WIDE + 2 * WING) * grain)
    sheet.height = Math.round(HIGH * grain)
    const on = sheet.getContext('2d')!
    on.setTransform(grain, 0, 0, grain, WING * grain, 0)
    on.imageSmoothingQuality = 'high'
    return { sheet, on }
  }
  const portrait = () => {
    const viewer = props!.game.players.find((player) => player.id === props!.viewerPlayerId)
    const [isle, bare, goods] = [page(), page(), page()]
    for (const { on, sheet } of [isle, bare]) {
      if (life) life.portrait(on, sheet.width, sheet === bare.sheet)
      else on.drawImage(land, -WING, 0, WIDE + 2 * WING, HIGH)
    }
    paint(isle.on, islandPieces(props!.game, [], {}).filter((piece) => piece.kind !== 'field' && !(life && isMark(piece))))
    paint(goods.on, truckPieces(props!.game, viewer?.resources ?? emptyResources()))
    return { isle: isle.sheet, bare: bare.sheet, goods: goods.sheet }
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
    view.side = -fit.left / fit.scale
    fit = { ...fit, left: Math.round(fit.left * ratio) / ratio, top: Math.round(fit.top * ratio) / ratio }
    life?.size(canvas.width, canvas.height, fit.left * ratio, fit.top * ratio, fit.scale * ratio)
    stale = true
    draw()
  })
  watcher.observe(host)
  const quiet = table.listen(redo)
  void createLife(living, fieldAt, () => draw()).then((made) => {
    if (gone || !made) { made?.dispose(); return }
    life = made
    life.size(canvas.width, canvas.height, fit.left * ratio, fit.top * ratio, fit.scale * ratio)
    laid = ''
    redo()
  }).catch(() => living.remove())

  return {
    sync: (next: StageProps) => {
      if (props && !next.cinematic && !props.cinematic && !matchMedia('(prefers-reduced-motion: reduce)').matches) show.stage(props.game, next.game, next.presentation, next.viewerPlayerId, -fit.top / fit.scale, performance.now() / 1000)
      props = next
      goals = goalsOf(next.game, next.placementMode, next.interactive)
      if (hovered && !goals.some((goal) => goal.id === hovered)) hovered = undefined
      redo()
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
