type Tube = readonly [string, number]
type Paint = { sun: readonly Tube[]; shade: readonly Tube[] }

const NIGHT: Tube[] = [['#141c46', 4], ['#1b2868', 4], ['#22407a', 2], ['#3a2d8c', 2], ['#5a34a4', 1]]

export const PAINTS = {
  lane: { sun: [['#b85298', 1], ['#e86a68', 1.4], ['#fb8b4c', 5], ['#f9b57a', 2], ['#fde5a6', 6], ['#fff1c9', 2]], shade: [['#46309a', 1.6], ['#5b38b4', 3.4], ['#7a45c4', 4], ['#a45ad0', 2.4], ['#c868b8', 1.4], ['#f0846c', 0.8]] },
  pasture: { sun: [['#4d6b35', 1.4], ['#7f8a2e', 3], ['#a19a33', 4], ['#c8a52b', 3], ['#f2cb33', 1.2]], shade: [['#1c2f52', 2], ['#1f4a62', 3], ['#2e5a58', 3], ['#4a3f8c', 2], ['#6f5cab', 0.7]] },
  wheat: { sun: [['#e8743a', 1.2], ['#fb8b3c', 3], ['#fca438', 5], ['#fdb63c', 3], ['#fddb44', 2]], shade: [['#6a3a7c', 2], ['#94487a', 3], ['#bd5c62', 3], ['#d8784c', 2], ['#4b3a92', 1]] },
  floor: { sun: [['#1f4a52', 2], ['#38623f', 3], ['#6b7436', 2], ['#a8842e', 1]], shade: [['#15204c', 3], ['#1a2c66', 3], ['#1d4664', 2], ['#3f2f86', 1.4]] },
  clay: { sun: [['#8c2a3c', 1], ['#cb3c42', 3], ['#f0503c', 4], ['#f86a42', 3], ['#fcae5c', 1]], shade: [['#4a2468', 2], ['#6c2a62', 3], ['#8c3050', 3], ['#a03c74', 1.5]] },
  ore: { sun: [['#8f56b8', 1.5], ['#c869b4', 3], ['#ea84a0', 3], ['#fba680', 3], ['#fbe0cc', 1.4]], shade: [['#2f2a78', 2], ['#4636a4', 4], ['#5c3ed0', 3], ['#8a56c0', 1.6]] },
  heath: { sun: [['#9c4a94', 2], ['#cf5f92', 3], ['#e8866c', 3], ['#f3b45e', 2]], shade: [['#38286e', 3], ['#543092', 3], ['#79409e', 2]] },
  cliff: { sun: [['#d28abc', 1], ['#eda6a4', 1.4], ['#f8cd6c', 1.2], ['#fddfb0', 5], ['#fff3dc', 3]], shade: [['#4a4290', 2], ['#6c5cb4', 3], ['#8a6cc4', 3], ['#b47cc6', 2], ['#3a5080', 0.8]] },
  sand: { sun: [['#f8b67c', 2], ['#fddfa4', 4], ['#fff0c8', 2]], shade: [['#7a52b8', 3], ['#a068c0', 3], ['#c87cb4', 1]] },
  stone: { sun: [['#eab088', 1], ['#fbe3b8', 4], ['#fff4dc', 4], ['#e6b8d2', 0.8]], shade: [['#5b4aa8', 2], ['#7a62c0', 3], ['#a48ad4', 3], ['#c8a8dc', 1.4]] },
  coral: { sun: [['#d63a5c', 1], ['#f04058', 4], ['#fb5c44', 4], ['#fc8a58', 1.8], ['#fcc67c', 0.7]], shade: [['#6c2f86', 2], ['#9a3580', 3], ['#c43c70', 3], ['#4a3090', 1.6]] },
  blue: { sun: [['#1c4cd0', 2], ['#2468f0', 4], ['#3a8cf4', 3], ['#7ab4f0', 1], ['#fcc67c', 0.4]], shade: [['#1a2478', 3], ['#2230a0', 3], ['#3a38b4', 2], ['#5a3cb0', 1]] },
  amber: { sun: [['#f08a2c', 2], ['#fca82c', 4], ['#fdc03c', 4], ['#fee07c', 1.4]], shade: [['#7c3c78', 2], ['#a84c6c', 3], ['#cc6650', 2.4], ['#583494', 1.2]] },
  ivory: { sun: [['#f0c0a0', 1], ['#fbe6c0', 4], ['#fff6e4', 4], ['#e2c0dc', 0.7]], shade: [['#5a4cac', 2], ['#7c6ac4', 3], ['#a490d8', 3], ['#c4a4d8', 1]] },
  thatch: { sun: [['#c4643c', 1], ['#ee8c34', 2.6], ['#fba83c', 4], ['#fdc44c', 3], ['#fee58a', 1.4]], shade: [['#4a2f78', 1.4], ['#7a4478', 3], ['#a85c62', 3], ['#cc7a50', 1.6]] },
  lattice: { sun: [['#22306c', 3], ['#34528c', 3], ['#7ea8cc', 1]], shade: [['#161c4c', 4], ['#262c74', 3], ['#4a4ca4', 1]] },
  crimson: { sun: [['#b8143c', 1.4], ['#d8283a', 4], ['#f0443c', 3], ['#fb7a48', 1]], shade: [['#5a1c64', 2], ['#84204e', 3], ['#a82a50', 2]] },
  cobalt: { sun: [['#0e2ca8', 2], ['#1840cc', 4], ['#2a5ce8', 3], ['#6a90f0', 0.8]], shade: [['#10185c', 3], ['#1a2280', 3], ['#2c2c9c', 1.4]] },
  slate: { sun: [['#3c3a8c', 2], ['#5a4cac', 3], ['#a06cb8', 1.4], ['#f09a7c', 0.8]], shade: [['#17184c', 3], ['#232268', 3], ['#35308a', 2]] },
  timber: { sun: [['#c4603c', 1.4], ['#fb8634', 4], ['#fcab66', 3], ['#fadcac', 1]], shade: [['#2c1c60', 3], ['#442068', 3], ['#5c2c8c', 2], ['#7c3a58', 0.8]] },
  cream: { sun: [['#fbd8a4', 1.5], ['#fdebc4', 4], ['#fff7e6', 4]], shade: [['#8a78cc', 3], ['#a894da', 3], ['#c8b0e0', 2]] },
  door: { sun: [['#174c5c', 3], ['#1f6a6c', 3], ['#38867a', 1]], shade: [['#142a58', 3], ['#183c64', 3], ['#1c4e6c', 1]] },
  glass: { sun: [['#f49038', 1.4], ['#f48a7a', 1.4], ['#fca464', 4], ['#fdba5c', 4], ['#fde2a0', 2]], shade: [['#1c1c5c', 4], ['#2a2478', 3], ['#3c3490', 2], ['#5a4cb0', 1]] },
  iron: { sun: [['#3a3470', 3], ['#6a4c80', 1.4], ['#f0a070', 0.7]], shade: [['#121434', 3], ['#1c1e50', 3]] },
  green: { sun: [['#1f6a4c', 2], ['#3a8c48', 4], ['#8cac3c', 2]], shade: [['#14304c', 3], ['#184858', 3], ['#1c5c58', 1.4]] },
  leaf: { sun: [['#1c5c60', 2], ['#2e6e58', 3], ['#577c42', 3], ['#8c8c34', 2.4], ['#d8a23c', 1]], shade: NIGHT },
  pine: { sun: [['#14485c', 3], ['#1c6470', 3], ['#2c7664', 2], ['#7c8038', 1], ['#e09a3c', 0.5]], shade: [['#101a44', 4], ['#16286a', 4], ['#1a3a78', 2], ['#3a2c90', 1.6]] },
  trunk: { sun: [['#6c3c5c', 2], ['#b05c4c', 2], ['#f09a5c', 1.4]], shade: [['#1c1840', 3], ['#2c2260', 2]] },
  red: { sun: [['#e01840', 2], ['#f8203c', 5], ['#ff4a48', 3], ['#ff8a6c', 0.7]], shade: [['#a0123c', 3], ['#c8184a', 3], ['#7c1c64', 1.2]] },
  azure: { sun: [['#2458e8', 2], ['#3c84f8', 4], ['#7cc0fc', 2]], shade: [['#2430a4', 3], ['#3440cc', 3]] },
  mint: { sun: [['#1c9c94', 2], ['#34c8b0', 4], ['#98ecc4', 1.2]], shade: [['#1c3a84', 2], ['#1f6098', 4], ['#2c8ca4', 1.6]] },
  gold: { sun: [['#fca020', 2], ['#fdc02c', 4], ['#fee468', 2]], shade: [['#c46838', 3], ['#e08c38', 3]] },
  white: { sun: [['#fbe6d0', 2], ['#fffaf0', 5], ['#fde0b4', 1.4]], shade: [['#8c7cd0', 3], ['#b4a0e0', 4], ['#d4c0ec', 2]] },
  may: { sun: [['#f4b0c0', 2], ['#fde4d8', 3]], shade: [['#9070c0', 3], ['#b48cd0', 2]] },
  sea: { sun: [['#e8407c', 2], ['#f8584c', 4], ['#fc8a3c', 3], ['#fdc05c', 1.4], ['#c84cb4', 1.4]], shade: [['#2436b4', 4], ['#3048d8', 4], ['#5a48d0', 3], ['#8a50d0', 2], ['#e05aa0', 1]] },
  glint: { sun: [['#fdd070', 2], ['#fff0b4', 5]], shade: [['#fdd070', 1]] },
  dark: { sun: [['#241c4c', 1]], shade: [['#141236', 1]] },
  skin: { sun: [['#ec7c48', 1.2], ['#fba464', 4], ['#fdc88c', 2]], shade: [['#8a3a70', 2], ['#b04e6e', 3.4], ['#d07064', 1.6]] },
  navy: { sun: [['#2c50d8', 2], ['#3f72f4', 3], ['#fcb45c', 0.5]], shade: [['#171f6c', 2], ['#202e9c', 4], ['#3040b8', 2]] },
  tan: { sun: [['#f09c44', 2], ['#fcc06a', 4], ['#fde0a0', 1]], shade: [['#84486e', 2], ['#ac6460', 3.4], ['#c8845c', 1.6]] },
  fur: { sun: [['#ff9f48', 2], ['#ffdc9c', 3], ['#fff4e0', 3]], shade: [['#a084e0', 1.6], ['#cbb2f2', 5], ['#ecdcfa', 3]] },
  rust: { sun: [['#f0702c', 2], ['#ff9440', 4], ['#ffc070', 1.4]], shade: [['#7c2c54', 1.6], ['#b04850', 4], ['#dc6c50', 2.4]] },
  curl: { sun: [['#e0602c', 2], ['#fb983a', 3], ['#fdc860', 1]], shade: [['#2a1138', 3], ['#481a42', 4], ['#6c2a44', 2]] },
} as const satisfies Record<string, Paint>

export type PaintName = keyof typeof PAINTS
export const PAINT_NAMES = Object.keys(PAINTS) as PaintName[]
export const paintId = Object.fromEntries(PAINT_NAMES.map((name, index) => [name, index])) as Record<PaintName, number>

export const TUBES = 64
export const mixPaints = () => {
  const page = new Uint8Array(TUBES * PAINT_NAMES.length * 2 * 4)
  PAINT_NAMES.forEach((name, row) => (['sun', 'shade'] as const).forEach((side, half) => {
    const tubes: readonly Tube[] = PAINTS[name][side]
    const total = tubes.reduce((sum, [, share]) => sum + share, 0)
    for (let x = 0; x < TUBES; x += 1) {
      let left = ((x + 0.5) / TUBES) * total
      const [tone] = tubes.find(([, share]) => (left -= share) <= 0) ?? tubes.at(-1)!
      const at = ((row * 2 + half) * TUBES + x) * 4
      for (let channel = 0; channel < 3; channel += 1) page[at + channel] = parseInt(tone.slice(1 + channel * 2, 3 + channel * 2), 16)
      page[at + 3] = 255
    }
  }))
  return page
}
