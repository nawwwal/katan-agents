import type { GameAction, GameDisplayState, PlayerColor, Terrain } from '../game/types'
import { nearness } from './frame'
import shape from './island.json'

export type PlacementMode = 'road' | 'settlement' | 'city' | null

export type Piece =
  | { kind: 'field'; id: string; art: string; mask: number[] }
  | { kind: 'cut'; art: string; x: number; y: number; tall: number; anchor: 'middle' | 'foot'; faint?: number }
  | { kind: 'path'; art?: string; points: number[][]; thick: number }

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

export type Look = { pending?: string; hovered?: string; color?: PlayerColor }

const numeral = (y: number) => Math.max(31, 25 + (y / 1.707 - 95) * 0.08)

export const islandPieces = (game: GameDisplayState, goals: Goal[], { pending, hovered, color = 'coral' }: Look): Piece[] => {
  const { board } = game
  const dyed = Object.fromEntries(game.players.map((player) => [player.id, player.color]))
  const chosen = goals.find((goal) => goal.id === (pending ?? hovered))
  const fields = board.hexes.flatMap((tile): Piece[] => LAND[tile.terrain] ? [{ kind: 'field', id: tile.id, art: LAND[tile.terrain]!, mask: FIELDS[tile.id].mask }] : [])
  const road = (edgeId: string, seat: PlayerColor): Piece => {
    const points = BORDERS[edgeId]
    return { kind: 'path', art: `road-${seat}`, points, thick: 8 * nearness(points[5]?.[1] ?? points[0][1]) }
  }
  const home = (vertexId: string, type: 'settlement' | 'city', seat: PlayerColor): Piece => {
    const { x, y } = spot(CORNERS[vertexId])
    const near = nearness(y)
    return { kind: 'cut', art: `${type === 'city' ? 'town' : 'house'}-${seat}`, x, y: y + 20 * near, tall: (type === 'city' ? 104 : 74) * near, anchor: 'foot' }
  }
  const giant = (hexId: string): Piece => {
    const { x, y } = spot(FIELDS[hexId].at)
    return { kind: 'cut', art: 'giant', x, y, tall: 98 * nearness(y), anchor: 'middle' }
  }
  const roads = Object.entries(game.roadOwners).map(([edgeId, playerId]) => road(edgeId, dyed[playerId]))
  const marks = board.hexes.flatMap((tile): Piece[] => {
    const { x, y } = spot(FIELDS[tile.id].at)
    const blocked = tile.id === board.robberHexId || chosen?.id === tile.id
    const near = nearness(y)
    return [
      ...(blocked ? [giant(tile.id)] : []),
      ...(tile.number ? [{ kind: 'cut', art: `number-${tile.number}`, x: x + (blocked ? 64 * near : 0), y: y + (blocked ? 20 * near : 0), tall: numeral(y) * (blocked ? 0.86 : 1), anchor: 'middle' } as const] : []),
    ]
  })
  const free = goals.flatMap((goal): Piece[] => {
    if (goal === chosen || goal.field !== undefined) return []
    const near = nearness(goal.y)
    return goal.path
      ? [{ kind: 'path', points: goal.path, thick: 5 * near }]
      : [{ kind: 'cut', art: `pennant-${color}`, x: goal.x, y: goal.y + 6 * near, tall: 34 * near, anchor: 'foot' }]
  })
  const laying = chosen?.path ? [road(chosen.id, color)] : []
  const raised = chosen && !chosen.path && chosen.field === undefined ? [home(chosen.id, chosen.action.type === 'build-city' ? 'city' : 'settlement', color)] : []
  const homes = Object.entries(game.buildings).flatMap(([vertexId, building]) => vertexId === chosen?.id ? [] : [home(vertexId, building.type, dyed[building.playerId])])
  const standing = [...homes, ...raised, ...free.filter((piece) => piece.kind === 'cut')].sort((a, b) => ('y' in a && 'y' in b ? a.y - b.y : 0))
  return [...fields, ...roads, ...laying, ...marks, ...free.filter((piece) => piece.kind === 'path'), ...standing]
}
