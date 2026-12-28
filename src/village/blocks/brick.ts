import { fbm2, smooth, type Block } from './kit'

export const brick: Block = {
  variants: ['terraces', 'deep pit', 'brickworks'],
  bank: 4,
  shape: ({ x, z, u, v, depth, sx, sz }, variant) => {
    const wobble = (fbm2(x * 0.045 + sx, z * 0.045 + sz, 2) - 0.5) * 0.34
    const steps = variant === 1 ? 4 : 3
    const back = smooth(-0.10, -0.70, v + Math.abs(u) * 0.12 + wobble)
    const sides = smooth(26, 4, depth + wobble * 22) * smooth(0.62, 0.05, v)
    const spur = smooth(0.30, 0.02, Math.hypot(u - 0.44, (v - 0.30) * 0.8)) * 0.42
    const step = Math.max(back, sides, spur) * steps
    const ledge = (Math.floor(step) + smooth(0.62, 1, step - Math.floor(step))) / steps
    return -8 - smooth(0.4, -0.3, v) * 6 + ledge * (15 + smooth(0, -0.7, v) * 6) + (fbm2(x * 0.09 + sz, z * 0.09, 2) - 0.5) * 1.6
  },
  dress: (sow, variant) => {
    sow.prop('digger', 0.10, -0.30, sow.roll() * 6.28, 1.5)
    sow.prop('dumper', 0.46, 0.10, sow.roll() * 6.28, 1.5)
    sow.prop('digger', -0.46, 0.20, sow.roll() * 6.28, 1.3)
    if (variant === 2) sow.prop('stack', 0.44, 0.40, 0)
    for (let pile = 0; pile < (variant === 2 ? 9 : 4); pile += 1) sow.prop('pallet', -0.40 + (pile % 3) * 0.05, 0.46 + Math.floor(pile / 3) * 0.05, 0.1)
    sow.scatter(9, 4, 7, (u, v) => { sow.tree(u, v, 0.42 + sow.roll() * 0.3) })
  },
}
