import { apron, crags, fbm2, ridged, smooth, type Block } from './kit'

export const ore: Block = {
  variants: ['twin crags', 'long ridge', 'windy tor'],
  bank: 16,
  shape: ({ x, z, u, v, depth, sx, sz }, variant) => {
    const bend = (fbm2(x * 0.05 + sx, z * 0.05 + sz, 2) - 0.5) * 0.12
    const cut = Math.max(smooth(-0.12, -0.30, v), smooth(0.42, 0.60, Math.abs(u)))
    const rock = cut * crags(u + bend, v - bend, sx, sz, variant === 1 ? 0.60 : variant === 2 ? 0.26 : 0.48, variant === 2 ? -0.16 : 0, variant === 1 ? 0.75 : 0)
    const rough = (ridged(x * 0.07 + sx, z * 0.07 + sz, 3) - 0.5) * 5
    const body = smooth(0, 0.16, rock)
    const rise = rock * (variant === 1 ? 19 : 26) + rough * body
    const bed = (rise + x * 0.11 - z * 0.07 + (fbm2(x * 0.09 + sz, z * 0.09 + sx, 2) - 0.5) * 5) / 4.6
    const ledge = (smooth(0.30, 0.78, bed - Math.floor(bed)) - (bed - Math.floor(bed))) * 4.6
    return 2 + apron(u, v) * 6 + smooth(4, 26, depth) * (rise + ledge * 0.62 * smooth(0.06, 0.24, rock))
  },
  dress: (sow, variant) => {
    if (variant === 2) for (const [u, v] of [[0.30, -0.44], [0.54, -0.22]]) sow.prop('turbine', u, v, 0.4)
    if (variant === 1) sow.prop('digger', 0.46, 0.0, 2.4)
    sow.scatter(28, 5, 26, (u, v) => { sow.pine(u, v, 0.42 + sow.roll() * 0.5) })
    sow.scatter(18, 5, 34, (u, v) => { sow.shrub(u, v, 0.4 + sow.roll() * 0.6) })
    sow.scatter(16, 8, 40, (u, v) => { sow.prop('stone', u, v, sow.roll() * 6.28, 0.5 + sow.roll() * 0.8) })
    sow.scatter(5, 14, 40, (u, v) => { if (v > 0) sow.prop('sheep', u, v, sow.roll() * 6.28) })
  },
}
