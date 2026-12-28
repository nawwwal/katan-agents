import { dome, fbm2, type Block } from './kit'

export const grain: Block = {
  variants: ['one great field', 'lone oak', 'harvest'],
  shape: ({ x, z, u, v, sx, sz }, variant) => {
    const roll = (fbm2(x * 0.02 + sx, z * 0.02 + sz, 2) - 0.5) * 2.4
    return 1 + dome(u, v, 0.98, 0, -0.14) * (variant === 2 ? 14 : 19) + roll
  },
  dress: (sow, variant) => {
    if (variant === 1) sow.tree(0.44, -0.42, 1.15)
    if (variant === 2) sow.scatter(13, 14, 60, (u, v) => { sow.prop('bale', u, v, sow.roll() * 6.28) })
    sow.prop('tractor', 0.40, -0.12, 0.6 + sow.roll(), 1.4)
    sow.scatter(20, 3.5, 6.5, (u, v) => { sow.tree(u, v, 0.48 + sow.roll() * 0.36) })
  },
}
