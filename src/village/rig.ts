import * as THREE from 'three'
import type { PlayerColor, Resource } from '../game/types'
import { RESOURCES } from '../game/types'
import { paint, type Air } from './light'
import type { Stand } from './things'
import { COS, lens, onDeck, PX, SIN } from './truck'

const KINDS = ['tag', 'slate', 'cloth', 'sheet', 'plank', 'finger', 'cord', 'peg', 'banner', 'rail'] as const
type Kind = (typeof KINDS)[number]
type Piece = { kind: Kind; x: number; y: number; z: number; angle: number; w: number; h: number; thick: number; round: number; press: number; seed: number; flat: boolean; mute?: boolean; tint: [number, number, number] }
type Life = { control: HTMLElement;  angle: number; spin: number; press: number; lift: number; x: number; y: number; seen: number; seed: number }

export type Still = { name: string; x: number; y: number; w: number; h: number; depth: number }
export type Guest = { seat: PlayerColor; x: number; y: number; w: number; h: number }

const TINT: Record<string, [number, number, number]> = {
  plain: [0.72, 0.62, 0.50], bright: [0.86, 0.80, 0.69], berry: [0.60, 0.085, 0.045], dim: [0.56, 0.52, 0.43],
  coral: [0.52, 0.085, 0.048], blue: [0.060, 0.165, 0.46], amber: [0.80, 0.47, 0.045], ivory: [0.84, 0.81, 0.72],
}
const asleep = (tint: string) => TINT.dim.map((dim, index) => dim * 0.72 + TINT[tint][index] * 0.28) as [number, number, number]
export type PropTint = PlayerColor | 'plain' | 'bright' | 'berry' | 'dim'

const VERTEX = `
uniform vec2 uTilt;
attribute vec3 aFrac;
attribute vec3 aOff;
attribute vec4 iPos;
attribute vec4 iSize;
attribute vec4 iLook;
attribute vec3 iTint;
varying vec2 vP;
varying vec2 vHalf;
varying vec4 vLook;
varying vec3 vTint;
varying float vFace;
void main() {
  vec3 r = vec3(iSize.w, iSize.w, min(iSize.w, iSize.z * 0.5));
  vec3 h = iSize.xyz * 0.5;
  vec3 p = aFrac * (h - r) + aOff * r;
  vec3 n = normal;
  vP = p.xy;
  vHalf = h.xy;
  vLook = iLook;
  vTint = iTint;
  vFace = normal.z;
  float kind = iLook.x;
  float down = clamp(0.5 - p.y / iSize.y, 0.0, 1.0);
  bool soft = kind < 0.5 || kind == 2.0 || kind == 3.0 || kind == 8.0;
  if (soft && iLook.w < 0.5) {
    float span = kind < 0.5 ? 0.10 : kind == 8.0 ? 0.24 : 0.15;
    float w = uTime * 1.6 + iLook.z * 40.0;
    float a = p.x * 0.55 - down * 1.7 + w;
    p.z += (sin(a) + 0.4 * sin(a * 1.9 + 1.0)) * span * down;
    n = normalize(n + vec3(-cos(a) * span * 0.6 * down, 0.0, 0.0));
  }
  if (iLook.w > 0.5) {
    float fold = texture2D(uNoise, p.xy * 0.020 + iLook.z).r - 0.5;
    float crease = texture2D(uNoise, p.xy * vec2(0.012, 0.045) + iLook.z).g - 0.5;
    float hem = 1.0 - smoothstep(0.0, 1.6, min(h.x - abs(p.x), h.y - abs(p.y)));
    p.z += (fold + 0.5) * 0.42 + (crease + 0.5) * 0.24 + hem * 0.05;
    p.x += (texture2D(uNoise, vec2(p.y * 0.012, iLook.z)).r - 0.5) * 1.5 * step(h.x - 0.2, abs(p.x));
    p.y += (texture2D(uNoise, vec2(iLook.z, p.x * 0.010)).r - 0.5) * 1.1 * step(h.y - 0.2, abs(p.y));
    n = normalize(n + vec3(crease * 1.1 + fold, fold * 0.9 - crease * 0.7, 0.0));
  }
  float c = cos(iPos.w);
  float s = sin(iPos.w);
  p.xy = mat2(c, s, -s, c) * p.xy;
  n.xy = mat2(c, s, -s, c) * n.xy;
  p += iPos.xyz;
  vec3 world = iLook.w > 0.5 ? vec3(p.x, p.z, -p.y) : vec3(p.x, p.y * uTilt.y + p.z * uTilt.x, -p.y * uTilt.x + p.z * uTilt.y);
  vNormalW = iLook.w > 0.5 ? vec3(n.x, n.z, -n.y) : vec3(n.x, n.y * uTilt.y + n.z * uTilt.x, -n.y * uTilt.x + n.z * uTilt.y);
  vWorld = world;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
#ifdef DEPTH_ONLY
  if (iLook.w < -0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
#endif
}`

const FRAGMENT = `
varying vec2 vP;
varying vec2 vHalf;
varying vec4 vLook;
varying vec3 vTint;
varying float vFace;
vec3 oak(vec2 p, float along, float seed) {
  vec2 q = along > 0.5 ? p.yx : p;
  float grain = texture2D(uNoise, vec2(q.x * 0.018 + seed, q.y * 0.42 + seed)).g;
  float fine = texture2D(uNoise, vec2(q.x * 0.07 + seed, q.y * 1.9)).g;
  return mix(vec3(0.270, 0.170, 0.092), vec3(0.520, 0.365, 0.220), grain * 0.8 + 0.1) * (0.88 + 0.24 * fine);
}
void main() {
  float kind = vLook.x;
  vec3 n = normalize(vNormalW);
  vec2 edge = vHalf - abs(vP);
  float in2 = min(edge.x, edge.y);
  float seed = vLook.z;
  vec3 c = vTint;
  float ao = 1.0;
  float soft = 0.35;
  float weave = texture2D(uNoise, vP * vec2(0.9, 0.16) + seed).g * 0.5 + texture2D(uNoise, vP * vec2(0.16, 0.9) + seed).g * 0.5;
  float px = fwidth(vP.x) + 1e-4;
  if (kind == 1.0) {
    float rough = (texture2D(uNoise, vP * 0.22 + seed).g - 0.5) * min(0.20, vHalf.y * 0.14);
    if (in2 + rough < min(0.05, vHalf.y * 0.03)) discard;
    float dust = texture2D(uNoise, vP * 0.045 + seed).r;
    float swipe = texture2D(uNoise, vec2(vP.x * 0.02 + vP.y * 0.05, vP.y * 0.16 - vP.x * 0.03) + seed).g;
    c = vec3(0.036, 0.042, 0.048) + vec3(0.024, 0.026, 0.027) * smoothstep(0.2, 0.9, dust * 0.6 + swipe * 0.4);
    float cleft = texture2D(uNoise, vP * vec2(0.13, 0.5) + seed).b;
    float rim = 1.0 - smoothstep(0.0, min(0.26, vHalf.y * 0.2), in2 + rough);
    c = mix(c, vec3(0.115, 0.125, 0.135) * (0.6 + 0.8 * cleft), rim);
    n = normalize(n + vec3((cleft - 0.5) * 0.25 * rim, 0.0, 0.0));
  } else if (kind == 4.0 || kind == 9.0) {
    float plank = floor(vP.y / 1.5);
    float at = abs(fract(vP.y / 1.5) - 0.5);
    float id = fract(sin(plank * 12.98 + seed) * 4375.5);
    c = oak(vP + id * 7.0, 0.0, id) * (0.86 + 0.2 * id);
    c *= vec3(0.66, 0.55, 0.47);
    if (kind == 4.0) c *= 1.0 - 0.5 * smoothstep(0.47, 0.495, at);
    if (kind == 9.0) c = oak(vP, 1.0, seed) * vec3(0.66, 0.55, 0.47);
    ao = 0.72 + 0.28 * smoothstep(0.0, 0.3, in2);
  } else if (kind == 5.0) {
    float rim = smoothstep(0.10 - px, 0.10 + px, in2) * (1.0 - smoothstep(0.16 - px, 0.16 + px, in2));
    c = mix(vec3(0.84, 0.835, 0.80), vec3(0.075, 0.095, 0.105), rim * 0.8);
    c *= 0.96 + 0.08 * weave;
  } else if (kind == 6.0) {
    c = vec3(0.44, 0.31, 0.17) * (0.55 + 0.6 * (0.5 + 0.5 * sin((vP.x * 1.3 + vP.y) * 22.0)));
  } else if (kind == 7.0) {
    c = vec3(0.62, 0.45, 0.27) * (0.9 + 0.2 * weave);
  } else {
    c *= 0.90 + 0.22 * weave;
    float inset = kind == 3.0 ? -1.0 : 0.24;
    if (inset > 0.0) {
      float along = edge.x < edge.y ? vP.y : vP.x;
      float line = 1.0 - smoothstep(0.022, 0.022 + px, abs(in2 - inset));
      float dash = smoothstep(0.30, 0.36, abs(fract(along * 2.6) - 0.5) + 0.18);
      c *= 1.0 - 0.42 * line * dash;
      c *= 1.0 - 0.10 * (1.0 - smoothstep(0.0, 0.34, in2));
    } else {
      c = mix(c, vec3(0.90, 0.885, 0.835), 0.86);
      c *= 1.0 - 0.10 * smoothstep(0.5, 0.0, in2) * weave;
    }
    if (kind < 0.5 || kind == 8.0) {
      if (length(edge) < 0.24) discard;
    }
    if (kind < 0.5) {
      float eye = length(vP - vec2(0.0, vHalf.y - 0.26));
      c = mix(c, vec3(0.36, 0.25, 0.10), 1.0 - smoothstep(0.13, 0.13 + px, eye));
      c = mix(c, vec3(0.03), 1.0 - smoothstep(0.075, 0.075 + px, eye));
    }
    if (kind == 3.0) {
      vec2 pin = vP - vec2(0.0, vHalf.y - 0.42);
      float d = length(pin);
      c = mix(c, vec3(0.70, 0.46, 0.13) * (1.2 - 1.4 * d + pin.y * 1.6), 1.0 - smoothstep(0.17, 0.17 + px, d));
      c *= 1.0 - 0.3 * (1.0 - smoothstep(0.10, 0.34, length(pin + vec2(-0.06, 0.12)))) * smoothstep(0.17, 0.19, d);
    }
    soft = 0.55;
    if (kind == 2.0) c *= 0.86 + 0.28 * step(0.5, fract((vP.x + vP.y) * 2.6)) * (0.5 + weave);
  }
  c *= 1.0 + 0.10 * vLook.y;
  gl_FragColor = vec4(light(c, n, ao, soft, 0.0), 1.0);
}`

const boxy = () => {
  const g = new THREE.BoxGeometry(2, 2, 2, 18, 10, 2)
  const position = g.getAttribute('position')
  const normal = g.getAttribute('normal')
  const frac = new Float32Array(position.count * 3)
  const off = new Float32Array(position.count * 3)
  const v = new THREE.Vector3()
  for (let index = 0; index < position.count; index += 1) {
    v.fromBufferAttribute(position, index)
    const grid = [18, 10, 2]
    const near = [v.x, v.y, v.z].map((value, axis) => { const one = 2 / grid[axis]; const flat = axis === 2 ? 0.0 : 1 - one; return Math.abs(value) > flat + 1e-4 ? Math.sign(value) : 0 })
    const outer = [v.x, v.y, v.z].map((value, axis) => { const one = 2 / grid[axis]; return axis === 2 ? Math.sign(value) : Math.abs(value) > 1 - one - 1e-4 ? Math.sign(value) : value / (1 - one) })
    const o = new THREE.Vector3(near[0], near[1], near[2])
    if (o.lengthSq() < 1e-6) o.fromBufferAttribute(normal, index)
    o.normalize()
    frac.set(outer, index * 3)
    off.set([o.x, o.y, o.z], index * 3)
    normal.setXYZ(index, o.x, o.y, o.z)
  }
  g.setAttribute('aFrac', new THREE.BufferAttribute(frac, 3))
  g.setAttribute('aOff', new THREE.BufferAttribute(off, 3))
  return g
}

const ROUND: Record<Kind, number> = { tag: 0.14, slate: 0.16, cloth: 0.05, sheet: 0.05, plank: 0.16, finger: 0.12, cord: 0.04, peg: 0.05, banner: 0.06, rail: 0.12 }
const THICK: Record<Kind, number> = { tag: 0.10, slate: 0.5, cloth: 0.08, sheet: 0.05, plank: 0.7, finger: 0.22, cord: 0.09, peg: 0.34, banner: 0.10, rail: 0.6 }
const OFF: Record<Kind, number> = { tag: 0.34, slate: 0.3, cloth: 0, sheet: 0.5, plank: 0.2, finger: 0.4, cord: 0.3, peg: 0.6, banner: 0.4, rail: 0.1 }
const PLANK = 1.55

export const createRig = (air: Air, capacity = 150) => {
  const px = PX
  const look = paint({ air, vertex: VERTEX, fragment: FRAGMENT, uniforms: { uTilt: { value: new THREE.Vector2(SIN, COS) } }, side: THREE.DoubleSide })
  const source = boxy()
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.index = source.index
  for (const name of ['position', 'normal', 'aFrac', 'aOff']) geometry.setAttribute(name, source.getAttribute(name))
  const attribute = (size: number) => new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size).setUsage(THREE.DynamicDrawUsage)
  const pos = attribute(4)
  const size = attribute(4)
  const looks = attribute(4)
  const tint = attribute(3)
  geometry.setAttribute('iPos', pos)
  geometry.setAttribute('iSize', size)
  geometry.setAttribute('iLook', looks)
  geometry.setAttribute('iTint', tint)
  const mesh = new THREE.Mesh(geometry, look.surface)
  mesh.customDepthMaterial = look.depth
  mesh.castShadow = true
  mesh.frustumCulled = false
  const lives = new WeakMap<Element, Life>()
  let found: HTMLCollectionOf<Element> | undefined
  let clock = 0
  let count = 0
  const goods: Record<Resource, Stand[]> = { grain: [], wool: [], lumber: [], brick: [], ore: [] }
  let floor = 0
  let ledge = 0
  let guest: Guest | undefined
  let stills: Still[] = []

  const put = (piece: Piece) => {
    if (count >= capacity) return
    const near = piece.flat ? 1 : lens(piece.z)
    pos.setXYZW(count, piece.x * near, piece.y * near, piece.z, piece.angle)
    size.setXYZW(count, piece.w * near, piece.h * near, piece.thick, Math.min(piece.round, piece.w / 2, piece.h / 2))
    looks.setXYZW(count, KINDS.indexOf(piece.kind), piece.press, piece.seed, piece.flat ? 1 : piece.mute ? -1 : 0)
    tint.setXYZ(count, ...piece.tint)
    count += 1
  }

  const flush = () => {
    geometry.instanceCount = count
    mesh.visible = count > 0
    pos.needsUpdate = size.needsUpdate = looks.needsUpdate = tint.needsUpdate = true
  }

  const read = (root: Element | null, frame: { width: number; height: number; lip: number; travel: number; back: number }, dt: number, reduced: boolean) => {
    clock += dt
    count = 0
    floor = 0
    ledge = 0
    guest = undefined
    stills = []
    const under = root?.querySelector('.hud[inert]')
    for (const resource of RESOURCES) goods[resource] = []
    found ??= root?.getElementsByClassName('prop')
    if (!found) return
    const up = (y: number) => (frame.height - y - frame.lip) / px + frame.travel
    const across = (x: number) => (x - frame.width / 2) / px
    const writes: Array<() => void> = []
    const onPlank = (high: number) => Math.max(-1.2, ((high + PLANK * SIN) / COS) * SIN + PLANK * COS)
    const rests = (bottom: number, top: number, behind: boolean) => {
      const low = up(bottom)
      if (top > frame.height * 0.62 && low > 4) return 0
      if (behind) return frame.back * COS - 0.9
      if (low > -0.6) return Math.max(frame.back, onDeck(Math.max(0, low))) * COS
      return onPlank((low + up(top)) / 2)
    }
    for (let index = 0; index < found.length; index += 1) {
      const el = found[index] as HTMLElement
      const name = el.dataset.prop ?? 'tag'
      if (!el.checkVisibility(el.dataset.fleeting ? { visibilityProperty: true } : undefined)) continue
      const whole = el.getBoundingClientRect()
      const pane = el.parentElement?.dataset.clip ? el.parentElement.getBoundingClientRect() : undefined
      const box = pane ? new DOMRect(whole.x, Math.max(whole.y, pane.y), whole.width, Math.max(0, Math.min(whole.bottom, pane.bottom) - Math.max(whole.y, pane.y))) : whole
      if (pane && box.height < 6) continue
      if (box.width < 4 || el.dataset.target && !el.matches(':focus-visible') || box.right < -200 || box.left > frame.width + 200 || box.top > frame.height + 200 || box.bottom < -300) continue
      if (under?.contains(el)) continue
      if (name === 'neighbour') { guest = { seat: el.dataset.seat as PlayerColor, x: across(box.left + box.width / 2), y: up(box.bottom), w: box.width / px, h: box.height / px }; continue }
      if (name === 'still') { const y = up(box.bottom); stills.push({ name: el.dataset.still ?? '', x: across(box.left + box.width / 2), y, w: box.width / px, h: box.height / px, depth: y > 4 && box.top < frame.height * 0.5 ? 1.6 : onDeck(Math.max(0, y)) * COS }); continue }
      if (name === 'ledge') { ledge = frame.height - box.top; continue }
      if (name === 'deck') { floor = Math.max(floor, frame.height - box.top); continue }
      const cx = box.left + box.width / 2
      const cy = box.top + box.height / 2
      let life = lives.get(el)
      if (!life) { life = { control: el.closest<HTMLElement>('button, summary') ?? el, angle: 0, spin: reduced ? 0 : (index % 2 ? 1 : -1) * 0.9, press: 0, lift: 0, x: cx, y: cy, seen: clock, seed: (index * 0.37 + el.offsetWidth * 0.013) % 1 }; lives.set(el, life) }
      const state = life
      const button = state.control !== el || el.tagName === 'BUTTON' || el.tagName === 'SUMMARY'
      const off = state.control.matches(':disabled')
      const hot = button && !off && state.control.matches(':hover, :focus-visible')
      const down = button && !off && state.control.matches(':active')
      if (name === 'good') {
        const resource = el.dataset.good as Resource
        const amount = Number(el.dataset.count ?? 1)
        const base = up(box.bottom - (resource === 'lumber' ? 15 : 6) - (amount ? 9 : 4))
        const deck = onDeck(Math.max(0, base))
        const unit = Math.min(box.width / 2.1, box.height / 1.75) / px
        const wish = amount ? 1.42 : 0.66
        state.lift += (wish + (hot ? 0.14 : 0) - (down ? 0.12 : 0) - state.lift) * (1 - Math.exp(-dt * 16))
        const shown = Math.max(1, Math.min(6, amount))
        const spread = shown > 2 ? 0.66 : shown > 1 ? 0.80 : 1
        const SPOTS: Array<[number, number, number]> = [[-0.7, 0, 0.3], [0.7, 0, 0.3], [0, 0, 1.3], [0, resource === 'grain' ? 0 : 0.8, -0.6], [-1.25, 0, -0.9], [1.25, 0, -0.9]]
        for (let one = 0; one < shown; one += 1) {
          const [sx, sy, sz] = shown > 1 ? SPOTS[one] : [0, 0, 0.2]
          const s = unit * state.lift * spread
          goods[resource].push({ x: across(cx) * lens(deck * COS) + sx * s * 1.1, y: 0.1 + sy * s, z: deck + sz * s, yaw: resource === 'lumber' ? 1.1 + one * 0.1 : resource === 'brick' ? 0.12 - one * 0.2 : one * 1.9 + state.seed, size: s * (resource === 'lumber' ? 0.86 : resource === 'grain' ? 0.76 : 1), seed: 0.5, tint: off ? [0.5, 0.5, 0.5] : undefined })
        }
        continue
      }
      const kind = name as Kind
      const flat = kind === 'cloth'
      const swings = kind === 'tag' || kind === 'sheet' || kind === 'banner'
      if (swings && !reduced) {
        const vx = Math.max(-60, Math.min(60, cx - state.x))
        const breeze = Math.sin(clock * 1.3 + state.seed * 20) * (kind === 'sheet' ? 0.05 : 0.12)
        const stiff = kind === 'banner' ? 60 : 46
        state.spin += (-state.angle * stiff - state.spin * 4.2 + breeze - vx * 0.4 + (down ? 0.6 : 0)) * dt
        state.angle = Math.max(-0.3, Math.min(0.3, state.angle + state.spin * dt))
      } else state.angle = 0
      state.x = cx
      state.y = cy
      state.press += ((hot ? 1 : 0) - state.press) * (1 - Math.exp(-dt * 18))
      state.lift += ((down ? -0.35 : hot ? 0.35 : 0) - state.lift) * (1 - Math.exp(-dt * 22))
      const calm = kind === 'sheet' ? 0.25 : 1
      const angle = state.angle * calm
      const w = el.offsetWidth / px
      const h = (pane ? box.height : el.offsetHeight) / px
      const x = across(cx)
      const y = up(cy)
      if (flat) {
        const near = onDeck(Math.max(0.1, y - h / 2))
        const far = onDeck(Math.max(0.2, y + h / 2))
        put({ kind, x: x * lens(near * COS), y: -(near + far) / 2, z: 0.12, angle: 0, w: w * lens(near * COS) * 1.07, h: near - far, thick: THICK[kind], round: ROUND[kind], press: 0, seed: state.seed, flat, tint: TINT[el.dataset.tint ?? 'plain'] })
        continue
      }
      const z = (pane ? rests(pane.bottom, pane.top, false) + THICK.plank : rests(box.bottom, box.top, Boolean(el.dataset.behind))) + OFF[kind] + (el.dataset.lift ? Number(el.dataset.lift) : 0)
      put({ kind, x, y, z: z + state.lift, angle: -angle, w, h, thick: THICK[kind], round: ROUND[kind], press: off ? -1.6 : state.press, seed: state.seed, flat, mute: el.dataset.shade === 'none', tint: off ? asleep(el.dataset.tint ?? 'dim') : TINT[el.dataset.tint ?? 'plain'] })
      if (el.dataset.frame) {
        const bar = Math.min(0.95, w * 0.05)
        const wood = { kind: 'plank' as const, angle: 0, thick: 0.9, round: 0.12, press: 0, flat: false, tint: TINT.plain }
        for (const side of [-1, 1]) {
          put({ ...wood, x, y: y + side * (h / 2 + bar / 2 - 0.22), z: z + 0.28, w: w + bar * 2 - 0.44, h: bar, seed: state.seed + side * 0.2 })
          put({ ...wood, x: x + side * (w / 2 + bar / 2 - 0.22), y, z: z + 0.22, w: bar, h: h + 0.1, seed: state.seed + 0.1 + side * 0.2 })
        }
      }
      const cords = Number(el.dataset.cords ?? (kind === 'tag' ? 1 : 0))
      const reach = Number(el.dataset.cord ?? 16) / px
      const hung = kind === 'tag' && box.top > frame.height * 0.5
      for (let cord = 0; cord < cords; cord += 1) {
        const side = cords === 1 ? 0 : cord ? w * 0.5 - 0.7 : 0.7 - w * 0.5
        const wide = kind === 'tag' ? 0.2 : 0.14
        put({ kind: 'cord', x: x + side, y: y + h / 2 + reach / 2 - 0.3, z: hung ? onPlank(y + h / 2 + reach / 2) + 0.45 : z + 0.12, angle: 0, w: wide, h: reach + 0.3, thick: wide, round: wide / 2, press: 0, seed: 0, flat: false, tint: TINT.plain })
        if (kind === 'tag') for (const [knot, turn] of [[-0.02, 0.5], [reach + 0.1, 0]]) put({ kind: 'cord', x: x + side, y: y + h / 2 + knot, z: hung ? onPlank(y + h / 2 + knot) + 0.6 : z + 0.2, angle: turn, w: 0.46, h: 0.36, thick: 0.38, round: 0.18, press: 0, seed: 0, flat: false, tint: TINT.plain })
      }
      if (el.dataset.peg) for (const side of [-0.32, 0.32]) put({ kind: 'peg', x: x + w * side, y: y + h / 2 + 0.1, z: z + 0.15, angle: 0, w: 0.32, h: 1.25, thick: THICK.peg, round: ROUND.peg, press: 0, seed: side, flat: false, tint: TINT.plain })
      if (swings) writes.push(() => { el.style.setProperty('rotate', `${angle.toFixed(4)}rad`) })
    }
    for (const write of writes) write()
    flush()
  }

  return { mesh, read, goods: () => goods, guest: () => guest, stills: () => stills, floor: () => floor, ledge: () => ledge, dispose: () => { source.dispose(); geometry.dispose(); look.surface.dispose(); look.depth.dispose() } }
}
