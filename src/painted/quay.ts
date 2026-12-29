import type { GameDisplayState, PlayerColor } from '../game/types'
import shape from './island.json'

const CORNERS = shape.corners as Record<string, number[]>
const BERTHS: Record<string, [number, number, number]> = {
  e33: [92, 372, 104],
  e19: [218, 236, 88],
  e4: [560, 118, 70],
  e14: [1186, 180, 74],
  e30: [1398, 262, 94],
  e45: [1452, 452, 112],
  e69: [1286, 752, 124],
  e67: [706, 806, 122],
  e64: [214, 756, 126],
}

export const harbourAt = ({ board }: Pick<GameDisplayState, 'board'>, vertexId: string) => board.harbors.find((harbour) => harbour.id === board.vertices[vertexId]?.harborId)

export type Mooring = { sail: string; x: number; y: number; tall: number; corners: Array<{ at: number[]; seat?: PlayerColor }> }

export const mooringsOf = ({ board, buildings, players }: GameDisplayState): Mooring[] => board.harbors.flatMap(({ edgeId, resource }) => {
  const berth = BERTHS[edgeId]
  if (!berth) return []
  const [x, y, tall] = berth
  return [{ sail: `quay-${resource ?? 'any'}`, x, y, tall, corners: board.edges[edgeId].vertices.map((id) => ({ at: CORNERS[id], seat: players.find((player) => player.id === buildings[id]?.playerId)?.color })) }]
})
