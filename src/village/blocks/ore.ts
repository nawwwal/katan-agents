import { apron, crags, fbm2, ridged, smooth, type Block } from './kit'

export const ore: Block = {
  variants: ['twin crags', 'long ridge', 'windy tor'],
  bank: 11,
  shape: ({ x, z, u, v, depth, sx, sz }, variant) => {
    const bend = (fbm2(x * 0.05 + sx, z * 0.05 + sz, 2) - 0.5) * 0.14
    const low = Math.max(0, crags(u + bend, v - bend, sx, sz, variant === 1 ? 0.62 : 0.54, 0, variant === 1 ? 0.7 : 0.2))
    const lean = Math.hypot((u - 0.03 + bend) * 1.0, (v + 0.40 - bend) * 0.9)
    const spine = Math.max(0, 1 - lean / 0.36 + (ridged(x * 0.045 + sx, z * 0.045 + sz, 3) - 0.5) * 0.42)
    const rock = Math.max(low * 0.62, spine)
    const body = smooth(0, 0.14, rock)
    const rise = low * 21 + Math.pow(spine, 1.2) * 34 + (ridged(x * 0.08 + sx, z * 0.08 + sz, 3) - 0.5) * 7 * body
    const bed = (rise + x * 0.13 - z * 0.08) / 5.2
    const ledge = (smooth(0.30, 0.78, bed - Math.floor(bed)) - (bed - Math.floor(bed))) * 5.2
    return 1 + apron(u, v) * 9 + smooth(2, 20, depth) * (rise + ledge * 0.7 * body)
  },
  dress: (sow, variant) => {
    if (variant === 2) for (const [u, v] of [[0.56, -0.34], [0.62, -0.10]]) sow.prop('turbine', u, v, 0.4)
    if (variant === 1) sow.prop('digger', 0.48, 0.06, 2.4, 1.3)
    sow.scatter(18, 4, 9, (u, v) => { sow.tree(u, v, 0.65 + sow.roll() * 0.4) })
    sow.scatter(24, 8, 44, (u, v) => { sow.prop('stone', u, v, sow.roll() * 6.28, 0.8 + sow.roll() * 1.6) })
    sow.scatter(6, 14, 40, (u, v) => { if (v > 0) sow.prop('sheep', u, v, sow.roll() * 6.28, 1.2) })
  },
}
