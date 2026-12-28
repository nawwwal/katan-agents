import { dome, fbm2, type Block } from './kit'

export const lumber: Block = {
  variants: ['old pines', 'felling', 'mixed wood'],
  shape: ({ x, z, u, v, sx, sz }, variant) => 3 + dome(u, v, 0.86, variant === 1 ? 0.2 : 0, -0.24) * (variant === 2 ? 12 : 9) + (fbm2(x * 0.02 + sx, z * 0.02 + sz, 2) - 0.5) * 4,
  dress: (sow, variant) => {
    if (variant === 1) {
      sow.prop('cabin', 0.46, -0.32, -0.6, 1.1, [0.40, 0.26, 0.15])
      for (const [u, v, yaw] of [[0.56, -0.12, 0.2], [0.50, -0.02, 0.15], [0.36, -0.46, 1.4]]) sow.prop('logs', u, v, yaw)
    } else sow.prop('logs', 0.5, 0.4, 0.4)
    const gap = 0.0625
    for (let row = -16; row <= 16; row += 1) for (let column = -16; column <= 16; column += 1) {
      const u = (column + (row % 2) * 0.5) * gap + (sow.roll() - 0.5) * 0.042
      const v = row * gap * 0.87 + (sow.roll() - 0.5) * 0.042
      const size = 0.72 + sow.roll() * 0.62
      const leafy = sow.roll()
      if (variant === 1 && Math.hypot(u - 0.45, (v + 0.2) * 0.8) < 0.24) continue
      const rim = Math.max(Math.abs(u) * 1.15, Math.abs(u) * 0.58 + Math.abs(v))
      if (leafy < (variant === 2 ? 0.46 : rim > 0.8 ? 0.42 : 0.03)) sow.tree(u, v, size * 0.74)
      else sow.pine(u, v, size)
    }
  },
}
