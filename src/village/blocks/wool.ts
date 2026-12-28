import { apron, dome, fbm2, type Block } from './kit'

const flock = [17, 14, 15]

export const wool: Block = {
  variants: ['open down', 'orchard', 'fold'],
  shape: ({ x, z, u, v, sx, sz }, variant) => {
    const roll = (fbm2(x * 0.018 + sx, z * 0.018 + sz, 2) - 0.5) * 4
    if (variant === 1) return 2 + apron(u, v) * 11 + roll
    if (variant === 2) return 2 + apron(u, v) * 8 + dome(u, v, 0.5, -0.3, -0.4) * 6 + dome(u, v, 0.42, 0.42, -0.3) * 5 + roll
    const pond = dome(u, v, 0.16, 0.5, -0.24)
    return 2 + dome(u, v, 1.0, 0, -0.2) * 12 + apron(u, v) * 5 + roll - pond * 4
  },
  dress: (sow, variant) => {
    if (variant === 1) {
      for (let row = 0; row < 4; row += 1) for (let column = 0; column < 7; column += 1) sow.tree(-0.60 + column * 0.115 + row * 0.02, -0.66 + row * 0.105, 0.40 + sow.roll() * 0.1)
      for (let hive = 0; hive < 3; hive += 1) sow.prop('beehive', 0.42 + hive * 0.035, -0.5, 0.3)
    }
    if (variant === 2) {
      for (let stone = 0; stone < 34; stone += 1) {
        const angle = (stone / 34) * Math.PI * 2
        if (Math.abs(angle - 1.6) > 0.22) sow.prop('stone', -0.46 + Math.cos(angle) * 0.13, -0.42 + Math.sin(angle) * 0.13, -angle, 0.85 + sow.roll() * 0.3)
      }
      sow.prop('cabin', 0.45, -0.5, 0.5, 1, [0.34, 0.27, 0.19])
    }
    sow.scatter(26, 4, 10, (u, v) => { sow.tree(u, v, 0.75 + sow.roll() * 0.45) })
    sow.scatter(12, 4, 12, (u, v) => { sow.shrub(u, v, 0.4 + sow.roll() * 0.6) })
    sow.prop('trough', 0.36, -0.36, sow.roll() * 6)
    const turned = sow.roll() * 6.28
    for (let ewe = 0; ewe < flock[variant]; ewe += 1) {
      const angle = turned + ewe * 2.4 + (sow.roll() - 0.5) * 0.7
      const far = 0.20 + 0.46 * Math.sqrt((ewe + 0.5) / flock[variant])
      sow.prop('sheep', Math.cos(angle) * far, Math.sin(angle) * far, sow.roll() * 6.28, 1 + sow.roll() * 0.25)
    }
  },
}
