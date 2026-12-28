import { dome, fbm2, ridged, smooth, type Block } from './kit'

export const ore: Block = {
  variants: ['twin crags', 'long ridge', 'windy tor'],
  shape: ({ x, z, u, v, depth, sx, sz }, variant) => {
    const swing = (fbm2(sx, sz, 1) - 0.5) * 0.3
    const along = u * 1.02 + swing * 0.4
    const across = v + 0.46 + u * (0.10 + swing)
    const spine = 1 - Math.min(1, Math.abs(across) / (across > 0 ? 0.40 : 0.5))
    const ends = 1 - smooth(variant === 2 ? 0.16 : 0.40, variant === 2 ? 0.5 : 0.88, Math.abs(along + (variant === 2 ? 0.22 : 0)))
    const teeth = variant === 1 ? 0.74 + 0.16 * Math.sin(along * 9 + sx) : 0.60 + 0.40 * Math.cos((along + 0.16 + swing) * 6.4) + 0.14 * Math.sin(along * 15 + sz)
    const body = Math.pow(Math.max(0, spine), 0.9) * ends * Math.max(0.3, teeth)
    const crag = ridged(x * 0.045 + sx, z * 0.045 + sz, 4)
    const slab = ridged(x * 0.10 + sz, z * 0.10 + sx, 2)
    return 3 + dome(u, v) * 4 + smooth(6, 34, depth) * (body * (variant === 1 ? 38 : 47) + ((crag - 0.45) * 27 + (slab - 0.5) * 7) * smooth(0.05, 0.30, body))
  },
  dress: (sow, variant) => {
    if (variant === 2) for (const [u, v] of [[0.30, -0.44], [0.54, -0.22]]) sow.prop('turbine', u, v, 0.4)
    if (variant === 1) sow.prop('digger', 0.46, 0.0, 2.4)
    sow.scatter(28, 5, 26, (u, v) => { sow.pine(u, v, 0.42 + sow.roll() * 0.5) })
    sow.scatter(18, 5, 34, (u, v) => { sow.shrub(u, v, 0.4 + sow.roll() * 0.6) })
    sow.scatter(16, 8, 40, (u, v) => { sow.prop('stone', u, v, sow.roll() * 6.28, 1 + sow.roll() * 1.8) })
    sow.scatter(5, 14, 40, (u, v) => { if (v > 0) sow.prop('sheep', u, v, sow.roll() * 6.28) })
  },
}
