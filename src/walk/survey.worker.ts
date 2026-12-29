import { survey, type Layout } from './survey'

const post = postMessage as unknown as (message: unknown, transfer: Transferable[]) => void
onmessage = ({ data }: MessageEvent<Layout>) => {
  const country = survey(data)
  post(country, [country.heights.buffer, country.fields.buffer, country.walls.buffer, country.tops.buffer, country.shift.buffer, country.map, country.solids.buffer, country.foliage.strokes.buffer])
}
