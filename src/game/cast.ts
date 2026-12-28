export const CAST = [
  { id: 'baker', label: 'Silver bun' },
  { id: 'fisher', label: 'Curls and beard' },
  { id: 'gardener', label: 'Headscarf' },
  { id: 'postie', label: 'Flat cap' },
  { id: 'florist', label: 'Long plait' },
  { id: 'teacher', label: 'Round glasses' },
  { id: 'farmer', label: 'Straw hat' },
  { id: 'student', label: 'Headphones' },
] as const

export type CharacterId = (typeof CAST)[number]['id']

export const isCharacter = (value: unknown): value is CharacterId => CAST.some(({ id }) => id === value)

export const freeCharacter = (taken: Array<string | undefined>, wanted?: unknown): CharacterId => {
  if (isCharacter(wanted) && !taken.includes(wanted)) return wanted
  const from = Math.max(0, CAST.findIndex(({ id }) => id === wanted))
  return CAST.map((_, step) => CAST[(from + step) % CAST.length].id).find((id) => !taken.includes(id)) ?? CAST[0].id
}

export const facesOf = (seats: Array<{ id: string; character?: string }>): Record<string, CharacterId> => {
  const faces: Record<string, CharacterId> = {}
  for (const seat of seats) if (isCharacter(seat.character) && !Object.values(faces).includes(seat.character)) faces[seat.id] = seat.character
  for (const seat of seats) faces[seat.id] ??= freeCharacter(Object.values(faces))
  return faces
}
