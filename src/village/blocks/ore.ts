import { apron, crags, fbm2, ridged, smooth, type Block } from './kit'

export const ore: Block = {
  variants: ['twin crags', 'long ridge', 'windy tor'],
  bank: 11,
  shape: ({ x, z, u, v, depth, sx, sz }, variant) => {
    const bend = (fbm2(x * 0.05 + sx, z * 0.05 + sz, 2) - 0.5) * 0.14
    const low = Math.max(0, crags(u + bend, v - bend, sx, sz, variant === 1 ? 0.62 : 0.54, 0, variant === 1 ? 0.7 : 0.2))
    const jag = (ridged(x * 0.045 + sx, z * 0.045 + sz, 3) - 0.5) * 0.42
    const peak = (pu: number, pv: number, wide: number, tall: number) => Math.max(0, 1 - Math.hypot(u - pu + bend, (v - pv - bend) * 0.92) / wide + jag) * tall
    const flip = variant === 2 ? -1 : 1
    const crestline = Math.max(0, 1 - Math.abs(v + 0.42 + u * 0.10 * flip + bend) / 0.36) * smooth(0.74, 0.44, Math.abs(u)) * 0.52 + jag * 0.2 * smooth(0.7, 0.5, Math.abs(u))
    const spine = Math.max(peak(0.05 * flip, -0.44, 0.44, 1), peak(-0.32 * flip, -0.36, 0.38, 0.70), peak(0.37 * flip, -0.40, 0.35, 0.60), Math.min(0.6, Math.max(0, crestline)))
    const rock = Math.max(low * 0.62, spine)
    const body = smooth(0, 0.14, rock)
    const rise = low * 21 + Math.pow(spine, 1.2) * 29 + (ridged(x * 0.08 + sx, z * 0.08 + sz, 3) - 0.5) * 7 * body
    const bed = (rise + x * 0.13 - z * 0.08) / 5.2
    const ledge = (smooth(0.30, 0.78, bed - Math.floor(bed)) - (bed - Math.floor(bed))) * 5.2
    return 1 + apron(u, v, -0.12, 0.62) * 14 + smooth(2, 20, depth) * (rise + ledge * 0.7 * body)
  },
  dress: (sow, variant) => {
    if (variant === 2) for (const [u, v] of [[0.56, -0.34], [0.62, -0.10]]) sow.prop('turbine', u, v, 0.4)
    if (variant === 1) sow.prop('digger', 0.48, 0.06, 2.4, 1.3)
    sow.scatter(18, 4, 9, (u, v) => { sow.tree(u, v, 0.65 + sow.roll() * 0.4) })
    sow.scatter(24, 8, 44, (u, v) => { sow.prop('stone', u, v, sow.roll() * 6.28, 0.8 + sow.roll() * 1.6) })
    sow.scatter(6, 14, 40, (u, v) => { if (v > 0) sow.prop('sheep', u, v, sow.roll() * 6.28, 1) })
  },
}
