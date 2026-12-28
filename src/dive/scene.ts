import type { Kit, Program } from './kit'
import { LAY, PLACE, SHADOW } from './paint'
import type { Mesh } from './shapes'
import { FRAME, matrixOf, type Eye, type Vec } from './space'

export type Piece<Name extends string> = { name: Name; crop?: string; trust?: boolean; beyond?: boolean; base: Vec; lead?: number; loose?: boolean; ghost?: boolean }
type Plan = { size: number[]; pieces: Record<string, number[]> }
export type Blend<Stop extends string> = { from?: Stop | 'land'; to?: Stop | 'land'; spare?: Stop; turn?: number; bare?: boolean }

export const createScene = <Name extends string, Stop extends string>(kit: Kit, { plan, shapes, pieces, stops, landing, lay: source = LAY }: { plan: Plan; shapes: Record<Name, Mesh>; pieces: Piece<Name>[]; stops: Record<Stop, Eye>; landing: Eye; lay?: string }) => {
  const { bind, draw } = kit
  const lay = kit.built(PLACE, source, { atlas: 0, grain: 1, tintA: 2, tintB: 3, deepA: 4, deepB: 5, deepL: 6, tintC: 7, deepC: 8 })
  const shadow = kit.built(PLACE, SHADOW, { atlas: 0 })
  const forms = Object.fromEntries(Object.entries<Mesh>(shapes).map(([name, mesh]) => [name, kit.upload(mesh)])) as Record<Name, ReturnType<Kit['upload']>>
  const land = matrixOf(landing)
  const sights = Object.fromEntries(Object.entries<Eye>(stops).map(([name, eye]) => [name, matrixOf(eye)])) as Record<Stop, Float32Array>
  const tints: Partial<Record<Stop, WebGLTexture>> = {}
  const deeps: Partial<Record<Stop | 'land', WebGLTexture>> = {}
  let [atlas, grain]: (WebGLTexture | undefined)[] = []

  const outfit = (program: Program, piece: Piece<Name>) => {
    const box = piece.crop ? plan.pieces[piece.crop] : undefined
    program.num('plated', box ? 1 : 0)
    program.num('beyond', piece.beyond ? 1 : 0)
    program.num('trust', piece.trust ? 1 : 0)
    program.num('lead', piece.lead ?? 0)
    if (!box) return
    program.num('crop', box[0], box[1], box[4], box[5])
    program.num('tile', box[2], box[3])
  }
  const measure = (view: Float32Array) => kit.depthOf(() => {
    shadow.use()
    shadow.grid('view', view)
    shadow.grid('land', land)
    shadow.num('size', plan.size[0], plan.size[1])
    bind(0, atlas)
    for (const piece of pieces) if (!piece.loose && !piece.ghost) { outfit(shadow, piece); draw(forms[piece.name]) }
  }, FRAME.wide, FRAME.high)
  const usable = (name: Stop | 'land' | undefined, bare?: boolean): name is Stop => name !== undefined && name !== 'land' && Boolean(tints[name as Stop]) && !bare
  const homeOf = (name: Stop | 'land') => name === 'land' ? landing : stops[name]

  return {
    lay, forms, land,
    dress: (pieceArt: WebGLTexture, bristle: WebGLTexture) => { atlas = pieceArt; grain = bristle; deeps.land = measure(land) },
    stop: (name: Stop, art: ImageBitmap) => { tints[name] = kit.texture(art); deeps[name] = measure(sights[name]) },
    paint: (eye: Eye, view: Float32Array, { from = 'land', to = 'land', spare, turn = 0, bare }: Blend<Stop>, dress?: (piece: Piece<Name>) => boolean | void) => {
      const [a, b, c] = [from, to, spare].map((name) => usable(name, bare) ? name : undefined)
      const afar = (name: Stop | 'land') => { const home = homeOf(name).at; return Math.min(1, Math.hypot(...home.map((v, i) => v - eye.at[i])) / 1.2) }
      lay.use()
      lay.grid('view', view)
      lay.grid('land', land)
      lay.num('size', plan.size[0], plan.size[1])
      lay.num('role', a ? 1 : 0, b ? 1 : 0)
      lay.num('turn', turn)
      lay.num('afar', afar(from), afar(to))
      lay.num('extra', c ? 1 : 0)
      if (a) lay.grid('viewA', sights[a])
      if (b) lay.grid('viewB', sights[b])
      if (c) lay.grid('viewC', sights[c])
      ;[atlas, grain, a && tints[a], b && tints[b], deeps[a ?? 'land'], deeps[b ?? 'land'], deeps.land, c && tints[c], deeps[c ?? 'land']].forEach((held, unit) => bind(unit, held))
      for (const piece of pieces) {
        if (dress?.(piece) === false) continue
        outfit(lay, piece)
        lay.num('loose', piece.loose ? 1 : 0)
        lay.num('base', ...piece.base)
        draw(forms[piece.name])
      }
    },
  }
}
