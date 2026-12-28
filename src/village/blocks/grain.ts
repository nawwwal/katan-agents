import { apron, fbm2, type Block } from './kit'

export const grain: Block = {
  variants: ['one great field', 'lone oak', 'harvest'],
  shape: ({ x, z, u, v, sx, sz }, variant) => {
    const roll = (fbm2(x * 0.02 + sx, z * 0.02 + sz, 2) - 0.5) * 2.4
    return 1.5 + apron(u, v, variant === 1 ? -0.52 : -0.4) * (variant === 2 ? 10 : 15) + roll
  },
  dress: (sow, variant) => {
    if (variant === 1) sow.tree(0.44, -0.42, 1.15)
    if (variant === 2) sow.scatter(13, 14, 60, (u, v) => { sow.prop('bale', u, v, sow.roll() * 6.28) })
    sow.scatter(9, 4, 8, (u, v) => { sow.tree(u, v, 0.34 + sow.roll() * 0.4) })
  },
}
