import { fbm2, smooth, type Block } from './kit'

const CORNERS = [[0, 1], [0.866, 0.5], [0.866, -0.5], [0, -1], [-0.866, -0.5], [-0.866, 0.5]]

export const brick: Block = {
  variants: ['terraces', 'deep pit', 'brickworks'],
  bank: 4,
  shape: ({ x, z, u, v, depth, sx, sz }, variant) => {
    const wobble = (fbm2(x * 0.04 + sx, z * 0.04 + sz, 2) - 0.5) * 0.30
    const steps = variant === 1 ? 4 : 3
    const wall = smooth(38, 3, depth + wobble * 20 + smooth(0.0, 0.6, v) * 16)
    const spur = smooth(0.34, 0.06, Math.hypot(u - 0.60, (v - 0.22) * 0.8)) * 0.36
    const step = Math.max(wall, spur) * steps
    const ledge = (Math.floor(step) + smooth(0.70, 1, step - Math.floor(step))) / steps
    const lift = smooth(0.35, -0.65, v)
    const corner = Math.min(...CORNERS.map(([cu, cv]) => Math.hypot(u - cu, v - cv)))
    const level = 1 - smooth(0.50, 0.36, corner) * smooth(21, 11, depth)
    const floor = -7.5 + smooth(0.45, -0.55, v) * 7
    return floor + ledge * (lift * 14 * level - floor) + (fbm2(x * 0.09 + sz, z * 0.09, 2) - 0.5) * 1.2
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
