import { dome, fbm2, type Block } from './kit'

export const desert: Block = {
  variants: ['heath', 'stone circle'],
  bank: 40,
  shape: ({ x, z, u, v, sx, sz }) => 1 + dome(u, v, 1.02, 0, -0.10) * 27 + (fbm2(x * 0.02 + sx, z * 0.02 + sz, 2) - 0.5) * 3,
  dress: (sow, variant) => {
    if (variant === 1) for (let stone = 0; stone < 9; stone += 1) {
      const angle = (stone / 9) * Math.PI * 2
      sow.prop('stone', 0.58 + Math.cos(angle) * 0.09, -0.40 + Math.sin(angle) * 0.09, -angle, 1.5 + sow.roll() * 0.8)
    }
    sow.scatter(20, 4, 9, (u, v) => { sow.tree(u, v, 0.75 + sow.roll() * 0.45) })
    sow.scatter(16, 4, 14, (u, v) => { sow.shrub(u, v, 0.5 + sow.roll() * 0.5) })
  },
}
