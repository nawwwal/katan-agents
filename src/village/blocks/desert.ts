import { apron, fbm2, HEATHER, type Block } from './kit'

export const desert: Block = {
  variants: ['heath', 'stone circle'],
  bank: 46,
  shape: ({ x, z, u, v, sx, sz }) => 3 + apron(u, v) * 16 + (fbm2(x * 0.02 + sx, z * 0.02 + sz, 2) - 0.5) * 3,
  dress: (sow, variant) => {
    if (variant === 1) for (let stone = 0; stone < 9; stone += 1) {
      const angle = (stone / 9) * Math.PI * 2
      sow.prop('stone', 0.52 + Math.cos(angle) * 0.09, -0.40 + Math.sin(angle) * 0.09, -angle, 1.5 + sow.roll() * 0.8)
    }
    sow.prop('bench', -0.5, -0.36, 0.5)
    sow.scatter(6, 5, 16, (u, v) => { sow.tree(u, v, 0.4 + sow.roll() * 0.4) })
    sow.scatter(46, 5, 26, (u, v) => { sow.shrub(u, v, 0.4 + sow.roll() * 0.6, HEATHER) })
  },
}
