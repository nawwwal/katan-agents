import { fbm2, smooth, type Block } from './kit'

export const brick: Block = {
  variants: ['terraces', 'deep pit', 'brickworks'],
  shape: ({ x, z, u, v, depth, sx, sz }, variant) => {
    const wobble = (fbm2(x * 0.03 + sx, z * 0.03 + sz, 2) - 0.5) * 10
    const steps = variant === 1 ? 3 : 2
    const pit = smooth(9, variant === 1 ? 40 : 31, depth + wobble)
    const step = pit * steps
    const ledge = (Math.floor(step) + smooth(0.35, 1, step - Math.floor(step))) / steps
    const ramp = smooth(0.16, 0.05, Math.abs(u - 0.1 + v * 0.3)) * smooth(0.1, 0.5, v)
    return 1.5 - ledge * (variant === 1 ? 17 : variant === 2 ? 8 : 12) * (1 - ramp * 0.3)
  },
  dress: (sow, variant) => {
    sow.prop('digger', -0.32, -0.32, sow.roll() * 6.28)
    sow.prop('dumper', 0.34, -0.34, sow.roll() * 6.28)
    if (variant === 2) {
      sow.prop('stack', 0.44, 0.36, 0)
      sow.prop('cabin', 0.32, 0.5, 0.1, 1.5, [0.44, 0.16, 0.10])
    }
    for (let pile = 0; pile < (variant === 2 ? 9 : 4); pile += 1) sow.prop('pallet', -0.50 + (pile % 3) * 0.05, 0.34 + Math.floor(pile / 3) * 0.05, 0.1)
    sow.scatter(12, 4, 9, (u, v) => { sow.tree(u, v, 0.32 + sow.roll() * 0.4) })
    sow.scatter(12, 4, 11, (u, v) => { sow.shrub(u, v, 0.5 + sow.roll() * 0.5) })
  },
}
