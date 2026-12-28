import { fbm2, smooth, type Block } from './kit'

export const brick: Block = {
  variants: ['terraces', 'deep pit', 'brickworks'],
  bank: 13,
  shape: ({ x, z, u, v, depth, sx, sz }, variant) => {
    const wobble = (fbm2(x * 0.03 + sx, z * 0.03 + sz, 2) - 0.5) * 0.24
    const steps = variant === 1 ? 4 : 3
    const back = smooth(-0.02, -0.62, v + Math.abs(u) * 0.24 + wobble)
    const sides = smooth(20, 8, depth + wobble * 30) * smooth(0.5, -0.1, v)
    const step = Math.max(back, sides * 0.62) * steps
    const ledge = (Math.floor(step) + smooth(0.55, 1, step - Math.floor(step))) / steps
    const pool = variant === 1 ? smooth(0.17, 0.05, Math.hypot(u - 0.42, (v - 0.34) * 1.3)) * 2.4 : 0
    return -7.5 + ledge * (variant === 2 ? 8.5 : 10.5) - pool
  },
  dress: (sow, variant) => {
    sow.prop('digger', -0.50, 0.10, sow.roll() * 6.28)
    sow.prop('dumper', 0.52, 0.06, sow.roll() * 6.28)
    if (variant === 2) {
      sow.prop('stack', 0.44, 0.36, 0)
      sow.prop('cabin', 0.32, 0.5, 0.1, 1.5, [0.44, 0.16, 0.10])
    }
    for (let pile = 0; pile < (variant === 2 ? 9 : 4); pile += 1) sow.prop('pallet', -0.50 + (pile % 3) * 0.05, 0.34 + Math.floor(pile / 3) * 0.05, 0.1)
    sow.scatter(12, 4, 9, (u, v) => { sow.tree(u, v, 0.32 + sow.roll() * 0.4) })
    sow.scatter(12, 4, 11, (u, v) => { sow.shrub(u, v, 0.5 + sow.roll() * 0.5) })
  },
}
