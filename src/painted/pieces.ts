import type { GameAction, GameDisplayState, HexTile, PlayerColor, Terrain } from '../game/types'
import { nearness, onIsland, type Point } from './frame'

export type PlacementMode = 'road' | 'settlement' | 'city' | null

export type Piece =
  | { kind: 'field'; art: string; corners: Point[] }
  | { kind: 'cut'; art: string; x: number; y: number; tall: number; anchor: 'middle' | 'foot'; faint?: number }
  | { kind: 'strip'; art: string; from: Point; to: Point; thick: number; faint?: number }

export type Goal = { id: string; action: GameAction; x: number; y: number; corners?: Point[] }

const LAND: Record<Terrain, string> = { grain: 'land-wheat', wool: 'land-pasture', lumber: 'land-forest', brick: 'land-clay', ore: 'land-ore', desert: 'land-down' }
const SMALL = 0.955

const cornersOf = (tile: HexTile, size = 1) => Array.from({ length: 6 }, (_, turn) => onIsland(tile.x + size * Math.sin((turn * Math.PI) / 3), tile.z + size * Math.cos((turn * Math.PI) / 3)))

export const goalsOf = (game: GameDisplayState, placementMode: PlacementMode, interactive: boolean): Goal[] => interactive ? game.legalActions.flatMap((action): Goal[] => {
  if (action.type === 'move-robber') {
    const tile = game.board.hexes.find((hex) => hex.id === action.hexId)!
    return [{ id: tile.id, action, ...onIsland(tile.x, tile.z), corners: cornersOf(tile, SMALL) }]
  }
  if (action.type === 'place-road' || (action.type === 'build-road' && (placementMode === 'road' || game.phase === 'road-building'))) {
    const [a, b] = game.board.edges[action.edgeId].vertices.map((id) => game.board.vertices[id])
    return [{ id: action.edgeId, action, ...onIsland((a.x + b.x) / 2, (a.z + b.z) / 2) }]
  }
  if (action.type === 'place-settlement' || (action.type === 'build-settlement' && placementMode === 'settlement') || (action.type === 'build-city' && placementMode === 'city')) {
    const corner = game.board.vertices[action.vertexId]
    return [{ id: action.vertexId, action, ...onIsland(corner.x, corner.z) }]
  }
  return []
}) : []

const shorten = (from: Point, to: Point, by: number): [Point, Point] => [
  { x: from.x + (to.x - from.x) * by, y: from.y + (to.y - from.y) * by },
  { x: to.x + (from.x - to.x) * by, y: to.y + (from.y - to.y) * by },
]

export type Look = { pending?: string; hovered?: string; color?: PlayerColor }

export const islandPieces = (game: GameDisplayState, goals: Goal[], { pending, hovered, color = 'coral' }: Look): Piece[] => {
  const { board } = game
  const dyed = Object.fromEntries(game.players.map((player) => [player.id, player.color]))
  const seen = (id: string) => pending === id || (!pending && hovered === id)
  const fields = board.hexes.map((tile): Piece => ({ kind: 'field', art: LAND[tile.terrain], corners: cornersOf(tile, SMALL) }))
  const road = (edgeId: string, seat: PlayerColor, faint?: number): Piece => {
    const [a, b] = board.edges[edgeId].vertices.map((id) => onIsland(board.vertices[id].x, board.vertices[id].z))
    const [from, to] = shorten(a.x < b.x ? a : b, a.x < b.x ? b : a, 0.13)
    return { kind: 'strip', art: `road-${seat}`, from, to, thick: 19 * nearness((a.y + b.y) / 2), faint }
  }
  const home = (vertexId: string, kind: 'settlement' | 'city', seat: PlayerColor, faint?: number): Piece => {
    const at = onIsland(board.vertices[vertexId].x, board.vertices[vertexId].z)
    const near = nearness(at.y)
    return { kind: 'cut', art: `${kind === 'city' ? 'town' : 'house'}-${seat}`, x: at.x, y: at.y + 20 * near, tall: (kind === 'city' ? 104 : 74) * near, anchor: 'foot', faint }
  }
  const roads = Object.entries(game.roadOwners).map(([edgeId, playerId]) => road(edgeId, dyed[playerId]))
  const marks = board.hexes.flatMap((tile): Piece[] => {
    const at = onIsland(tile.x, tile.z)
    const near = nearness(at.y)
    const blocked = tile.id === board.robberHexId || goals.some((goal) => goal.id === tile.id && seen(goal.id))
    return [
      ...(tile.id === board.robberHexId ? [{ kind: 'cut', art: 'giant', x: at.x, y: at.y - 2, tall: 104 * near, anchor: 'middle' } as const] : []),
      ...(tile.number ? [{ kind: 'cut', art: `number-${tile.number}`, x: at.x + (blocked ? 66 * near : 0), y: at.y + (blocked ? 24 : 6) * near, tall: (blocked ? 34 : 45) * near, anchor: 'middle' } as const] : []),
    ]
  })
  const homes = Object.entries(game.buildings).map(([vertexId, building]) => home(vertexId, building.type, dyed[building.playerId]))
  const offers = goals.flatMap((goal): Piece[] => {
    const lit = seen(goal.id)
    if (goal.corners) return lit ? [{ kind: 'cut', art: 'giant', x: goal.x, y: goal.y - 2, tall: 104 * nearness(goal.y), anchor: 'middle', faint: 0.92 }] : []
    const { type } = goal.action
    const faint = lit ? 1 : 0.5
    return [type === 'place-road' || type === 'build-road' ? road(goal.id, color, faint) : home(goal.id, type === 'build-city' ? 'city' : 'settlement', color, faint)]
  })
  const footed = [...homes, ...offers.filter((piece) => piece.kind === 'cut')].sort((a, b) => ('y' in a && 'y' in b ? a.y - b.y : 0))
  return [...fields, ...roads, ...marks, ...offers.filter((piece) => piece.kind !== 'cut'), ...footed]
}
