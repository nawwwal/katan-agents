import type { GameAction, GameDisplayState, PlayerColor, Terrain } from '../game/types'
import { nearness } from './frame'
import { GROWN, homePieces, lanePieces, PLOTTED } from './grow'
import { standOf, TALL } from '../life/props'
import shape from './island.json'

export type PlacementMode = 'road' | 'settlement' | 'city' | null

export type Piece =
  | { kind: 'field'; id: string; art: string; mask: number[] }
  | { kind: 'cut'; art: string; number?: number; x: number; y: number; tall: number; anchor: 'middle' | 'foot'; faint?: number; rise?: number; above?: number; below?: number; turn?: number }
  | { kind: 'path'; points: number[][]; thick: number; seat: PlayerColor; whole?: boolean }
  | { kind: 'lane'; points: number[][]; thick: number; front: number }
  | { kind: 'bloom'; row: number; column: number; x: number; y: number; wide: number }
  | { kind: 'shade'; x: number; y: number; wide: number }
  | { kind: 'post'; art: string; x: number; y: number; tall: number }

export type Goal = { id: string; action: GameAction; x: number; y: number; field?: number; path?: number[][] }

type Field = { at: number[]; wide: number; tall: number; mask: number[] }
const FIELDS = shape.fields as Record<string, Field>
const CORNERS = shape.corners as Record<string, number[]>
const BORDERS = shape.borders as Record<string, number[][]>
const LAND: Partial<Record<Terrain, string>> = { grain: 'land-wheat', wool: 'land-pasture', lumber: 'land-forest', brick: 'land-clay', ore: 'land-ore' }

const spot = ([x, y]: number[]) => ({ x, y })

export const goalsOf = (game: GameDisplayState, placementMode: PlacementMode, interactive: boolean): Goal[] => interactive ? game.legalActions.flatMap((action): Goal[] => {
  if (action.type === 'move-robber') return [{ id: action.hexId, action, field: game.board.hexes.findIndex((hex) => hex.id === action.hexId), ...spot(FIELDS[action.hexId].at) }]
  if (action.type === 'place-road' || (action.type === 'build-road' && (placementMode === 'road' || game.phase === 'road-building'))) {
    const path = BORDERS[action.edgeId]
    return [{ id: action.edgeId, action, path, ...spot(path[Math.floor(path.length / 2)]) }]
  }
  if (action.type === 'place-settlement' || (action.type === 'build-settlement' && placementMode === 'settlement') || (action.type === 'build-city' && placementMode === 'city')) return [{ id: action.vertexId, action, ...spot(CORNERS[action.vertexId]) }]
  return []
}) : []

export type Ages = { of: (id: string) => number; backwards: (id: string) => boolean; pulse: (hexId: string) => number; lamp: (hexId: string) => number }
export type Look = { pending?: string; hovered?: string; color?: PlayerColor; ages?: Ages; only?: 'still' | 'moving' }
const SETTLED: Ages = { of: () => GROWN, backwards: () => false, pulse: () => 1, lamp: () => 0 }
const footOf = (piece: Piece) => piece.kind === 'shade' ? piece.y - 14 : 'y' in piece ? piece.y : 0

const numeral = (y: number) => Math.max(31, 25 + (y / 1.707 - 95) * 0.08)

export const islandPieces = (game: GameDisplayState, goals: Goal[], { pending, hovered, color = 'coral', ages = SETTLED, only }: Look): Piece[] => {
  const { board } = game
  const dyed = Object.fromEntries(game.players.map((player) => [player.id, player.color]))
  const chosen = goals.find((goal) => goal.id === (pending ?? hovered))
  const fields = board.hexes.flatMap((tile): Piece[] => LAND[tile.terrain] ? [{ kind: 'field', id: tile.id, art: LAND[tile.terrain]!, mask: FIELDS[tile.id].mask }] : [])
  const wanted = (id: string) => !only || (ages.of(id) < GROWN) === (only === 'moving')
  const robber = (hexId: string): Piece => {
    const { x, y } = standOf(spot(FIELDS[hexId].at))
    return { kind: 'cut', art: 'robber', x, y, tall: TALL * nearness(y), anchor: 'foot' }
  }
  const cross = (hexId: string): Piece[] => {
    const { x, y } = standOf(spot(FIELDS[hexId].at))
    const near = nearness(y)
    const [wide, tall] = [27 * near, 15 * near]
    return [1, -1].map((side) => ({ kind: 'path', points: [[x - wide * side, y - tall], [x + wide * side, y + tall]], thick: 7 * near, seat: color, whole: true }))
  }
  const roads = Object.entries(game.roadOwners).flatMap(([edgeId, playerId]) => wanted(edgeId) ? lanePieces(edgeId, dyed[playerId], ages.of(edgeId), ages.backwards(edgeId)) : [])
  const marks = board.hexes.flatMap((tile): Piece[] => {
    const pulse = ages.pulse(tile.id)
    if (only && (pulse !== 1) !== (only === 'moving')) return []
    const { x, y } = spot(FIELDS[tile.id].at)
    const blocked = tile.id === board.robberHexId || chosen?.id === tile.id
    const near = nearness(y)
    return [
      ...(!blocked ? [] : tile.id === board.robberHexId ? [robber(tile.id)] : cross(tile.id)),
      ...(tile.number ? [{ kind: 'cut', art: `number-${tile.number}`, number: tile.number, x: x + (blocked ? 50 * near : 0), y: y + (blocked ? 16 * near : 0), tall: numeral(y) * (blocked ? 0.86 : 1) * pulse, anchor: 'middle' } as const] : []),
    ]
  })
  const free = only === 'moving' ? [] : goals.flatMap((goal): Piece[] => {
    if (goal === chosen || goal.field !== undefined) return []
    const near = nearness(goal.y)
    return goal.path
      ? [{ kind: 'path', points: goal.path, thick: 6 * near, seat: color }]
      : [{ kind: 'post', art: `pennant-${color}`, x: goal.x, y: goal.y + 14 * near, tall: 46 * near }]
  })
  const planned = !chosen || only === 'moving' || chosen.field !== undefined ? []
    : chosen.path ? lanePieces(chosen.id, color, GROWN, false, true)
      : homePieces(chosen.id, chosen.action.type === 'build-city' ? 'city' : 'settlement', color, PLOTTED)
  const homes = Object.entries(game.buildings).flatMap(([vertexId, building]) => vertexId === chosen?.id || !wanted(vertexId) ? [] : homePieces(vertexId, building.type, dyed[building.playerId], ages.of(vertexId)))
  const upright = [...roads, ...planned, ...homes, ...free]
  const ground = upright.filter((piece) => piece.kind === 'lane' || piece.kind === 'path')
  const standing = upright.filter((piece) => piece.kind !== 'lane' && piece.kind !== 'path').sort((a, b) => footOf(a) - footOf(b))
  return [...(only === 'moving' ? [] : fields), ...ground, ...marks, ...standing]
}
