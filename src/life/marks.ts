import type { Kit } from '../dive/kit'
import { HIGH, WIDE } from '../painted/frame'

export type Mark = { number: number; x: number; y: number; tall: number }
type Glyph = { cover: Uint8ClampedArray; wide: number; high: number }
const ROWS = 40
const NUMBERS = [2, 3, 4, 5, 6, 8, 9, 10, 11, 12]

const read = async (number: number): Promise<[number, Glyph]> => {
  const image = new Image()
  image.src = `/paint/number-${number}.webp`
  await image.decode()
  const wide = Math.round((image.naturalWidth / image.naturalHeight) * ROWS) + 8
  const page = new OffscreenCanvas(wide, ROWS + 8).getContext('2d', { willReadFrequently: true })!
  page.imageSmoothingQuality = 'high'
  page.drawImage(image, 4, 4, wide - 8, ROWS)
  const { data } = page.getImageData(0, 0, wide, ROWS + 8)
  return [number, { cover: Uint8ClampedArray.from({ length: wide * (ROWS + 8) }, (_, i) => data[i * 4 + 3]), wide, high: ROWS + 8 }]
}

export const createMarks = async (kit: Kit) => {
  const { gl } = kit
  const glyphs = new Map(await Promise.all(NUMBERS.map(read)))
  const sheet = new Uint8Array(WIDE * HIGH)
  const page = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, page)
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, WIDE, HIGH)
  for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value)
  let laid = ''

  const lay = ({ number, x, y, tall }: Mark) => {
    const { cover, wide, high } = glyphs.get(number)!
    const [across, down] = [tall * 1.42, tall * 1.14]
    const reach = { x: Math.ceil((across * wide) / high / 2 * 1.16), y: Math.ceil(down * 0.68) }
    for (let j = -reach.y; j <= reach.y; j += 1) for (let i = -reach.x; i <= reach.x; i += 1) {
      const [px, py] = [Math.round(x) + i, Math.round(y) + j]
      if (px < 0 || py < 0 || px >= WIDE || py >= HIGH) continue
      const side = i / reach.x
      const v = (j - side * side * tall * 0.09) / down + 0.5
      const u = i / (across * (0.91 + 0.18 * v)) * high + wide / 2
      const w = v * high
      if (u < 0 || w < 0 || u >= wide - 1 || w >= high - 1) continue
      const [a, b] = [Math.floor(u), Math.floor(w)]
      const [s, t] = [u - a, w - b]
      const at = b * wide + a
      sheet[py * WIDE + px] = (cover[at] * (1 - s) + cover[at + 1] * s) * (1 - t) + (cover[at + wide] * (1 - s) + cover[at + wide + 1] * s) * t
    }
  }
  return {
    page,
    lay: (marks: Mark[]) => {
      const key = JSON.stringify(marks)
      if (key === laid) return false
      laid = key
      sheet.fill(0)
      marks.forEach(lay)
      gl.bindTexture(gl.TEXTURE_2D, page)
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WIDE, HIGH, gl.RED, gl.UNSIGNED_BYTE, sheet)
      return true
    },
  }
}
