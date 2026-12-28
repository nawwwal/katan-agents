import type { Kit } from '../dive/kit'
import art from './art.json'
import { SPRITE_FRAGMENT, SPRITE_VERTEX } from './paint'

export type Kind = boolean | 'clear' | 'petal'
export type Put = (name: string, axes: number[], at: number[], tint: number[], life?: number, kind?: Kind) => void
export const cutout = (name: string) => (art as unknown as Record<string, number[]>)[name]
const FLOATS = 16

export const createSprites = (kit: Kit, slots: Record<string, number>) => {
  const { gl } = kit
  const program = kit.built(SPRITE_VERTEX, SPRITE_FRAGMENT, slots)
  const hold = gl.createVertexArray()
  gl.bindVertexArray(hold)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0)
  const store = new Float32Array(900 * FLOATS)
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, store.byteLength, gl.DYNAMIC_DRAW)
  for (let slot = 0; slot < 4; slot += 1) {
    gl.enableVertexAttribArray(2 + slot)
    gl.vertexAttribPointer(2 + slot, 4, gl.FLOAT, false, FLOATS * 4, slot * 16)
    gl.vertexAttribDivisor(2 + slot, 1)
  }
  let count = 0
  const put: Put = (name, axes, at, tint, life = 1, kind = false) => {
    if (count >= 900) return
    store.set([...cutout(name), ...axes, at[0], at[1], life, kind === 'clear' ? -1 : kind === 'petal' ? 2 : kind ? 1 : 0, ...tint], count * FLOATS)
    count += 1
  }
  return {
    put,
    clear: () => { count = 0 },
    draw: (view: number[], clock: number, mood: number) => {
      if (!count) return
      program.use()
      program.num('view', view[0], view[1], view[2], 0)
      program.num('span', kit.wide, kit.high)
      program.num('clock', clock)
      program.num('mood', mood)
      gl.bindVertexArray(hold)
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, store, 0, count * FLOATS)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count)
    },
  }
}
