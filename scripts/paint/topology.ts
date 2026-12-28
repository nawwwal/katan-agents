import { createBoard } from '../../src/game/board'

const [one, two] = [createBoard(1), createBoard(77)].map(({ hexes, vertices, edges }) => ({
  fields: hexes.map(({ id, x, z }) => ({ id, x, z })),
  corners: Object.values(vertices).map(({ id, x, z, hexes }) => ({ id, x, z, fields: hexes })),
  borders: Object.values(edges).map(({ id, vertices, hexes }) => ({ id, ends: vertices, fields: hexes })),
}))
if (JSON.stringify(one) !== JSON.stringify(two)) throw new Error('Board shape changes with the seed')
console.log(JSON.stringify(one))
