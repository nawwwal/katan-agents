export type Bone = [number, number, number, number]
export const GIANT = { wide: 625, high: 700, thick: 22 }

type Joint = { x: number; y: number; part: 'left' | 'right' | 'chest' | 'head' | 'hip' | 'footLeft' | 'footRight' | 'kneeLeft' | 'kneeRight' }
const of = (part: Joint['part'], ...points: Array<[number, number]>): Joint[] => points.map(([x, y]) => ({ x, y, part }))

const LINES: Joint[][] = [
  of('left', [108, 6], [12, 670]),
  of('left', [64, 42], [132, 46]),
  of('left', [58, 152], [106, 158]),
  of('left', [58, 176], [104, 180]),
  of('right', [537, 30], [613, 676]),
  of('right', [510, 80], [576, 67]),
  of('right', [528, 166], [572, 162]),
  of('right', [530, 188], [574, 184]),
  [...of('chest', [288, 146], [222, 165], [164, 230]), ...of('left', [96, 164])],
  [...of('left', [84, 182]), ...of('chest', [170, 262], [254, 210], [273, 262]), ...of('hip', [226, 394], [405, 392]), ...of('chest', [356, 262], [376, 208], [452, 258]), ...of('right', [540, 182])],
  [...of('right', [532, 172]), ...of('chest', [461, 224], [406, 162], [329, 148])],
  of('head', [288, 146], [288, 119], [268, 95], [275, 60], [305, 51], [333, 58], [349, 92], [329, 122], [329, 148]),
  of('head', [283, 64], [260, 45], [282, 28]),
  of('head', [334, 60], [353, 46], [330, 28]),
  [...of('hip', [248, 402]), ...of('kneeLeft', [207, 512], [215, 540]), ...of('footLeft', [190, 646], [118, 682], [226, 687], [216, 640]), ...of('kneeLeft', [256, 562], [246, 512]), ...of('hip', [315, 414])],
  [...of('hip', [315, 414]), ...of('kneeRight', [376, 516], [366, 572]), ...of('footRight', [406, 640], [398, 689], [510, 686], [430, 655]), ...of('kneeRight', [411, 560], [419, 506]), ...of('hip', [378, 404])],
]

const lift = (at: number, from: number, long: number) => { const u = (((at - from) % 9) + 9) % 9 / long; return u < 1 ? Math.sin(u * Math.PI) ** 0.8 : 0 }
const turned = (x: number, y: number, cx: number, cy: number, angle: number): [number, number] => {
  const [c, s] = [Math.cos(angle), Math.sin(angle)]
  return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]
}

export const poseGiant = (clock: number): Bone[] => {
  const at = Math.floor(clock * 8) / 8
  const [staffLeft, staffRight] = [lift(at, 0.2, 1.4), lift(at, 4.6, 1.4)]
  const [stepLeft, stepRight] = [lift(at, 1.3, 1.5), lift(at, 5.7, 1.5)]
  const lean = (stepRight - stepLeft) * -0.055 + Math.sin(at * 0.7) * 0.012
  const nod = Math.sin(at * 0.52) * 0.16 + lean
  const dip = Math.sin(at * 1.4) * 3
  const move = ({ x, y, part }: Joint): [number, number] => {
    if (part === 'footLeft') return [x - stepLeft * 8, y - stepLeft * 46]
    if (part === 'footRight') return [x + stepRight * 8, y - stepRight * 46]
    if (part === 'kneeLeft') return [x - stepLeft * 24, y - stepLeft * 34 + dip * 0.4]
    if (part === 'kneeRight') return [x + stepRight * 24, y - stepRight * 34 + dip * 0.4]
    if (part === 'left') { const [px, py] = turned(x, y, 80, 170, staffLeft * -0.1); return [px + staffLeft * -10, py - staffLeft * 58] }
    if (part === 'right') { const [px, py] = turned(x, y, 550, 176, staffRight * 0.1); return [px + staffRight * 10, py - staffRight * 58] }
    const [px, py] = turned(x, y, 315, 400, lean)
    if (part === 'head' && y < 140) { const [cx, cy] = turned(309, 148, 315, 400, lean); const [hx, hy] = turned(x + (cx - 309), y + (cy - 148), cx, cy, nod - lean); return [hx, hy + dip] }
    return [px, py + dip * (part === 'hip' ? 0.5 : 1)]
  }
  return LINES.flatMap((line) => { const points = line.map(move); return points.slice(1).map(([x, y], i): Bone => [...points[i], x, y]) })
}
