import * as THREE from 'three'
import type { PlayerColor } from '../game/types'
import { paint, type Air } from './light'
import type { Guest, Still } from './rig'
import { COS, lens, SIN, TILT } from './truck'

const VERTEX = `
uniform vec4 uBreath;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec3 p = position;
  float up = uv.y;
  p.x += sin(uTime * 0.55 + uBreath.z) * uBreath.x * up * up;
  p.y += (sin(uTime * 1.5 + uBreath.z) * 0.5 + 0.5) * uBreath.y * smoothstep(0.1, 0.6, up);
  p.x += (texture2D(uNoise, vec2(uTime * 0.03 + up * 0.3, uv.x * 0.4)).r - 0.5) * uBreath.w * up * uWind.z;
  vWorld = (modelMatrix * vec4(p, 1.0)).xyz;
  vNormalW = normalize(mat3(modelMatrix) * vec3((uv.x - 0.5) * 1.1, 0.35, 1.0));
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`

const FRAGMENT = `
uniform sampler2D uPicture;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(uPicture, vUv);
  if (c.a < 0.45) discard;
  vec3 n = normalize(vNormalW);
  float open = castShadow(vWorld, n);
#if DRAWN
  vec3 flat1 = flatten(c.rgb, 9.0);
  float sunlit = cutAt(0.5, open);
  float dusk = 1.0 - cutAt(0.24, dot(c.rgb, vec3(0.3, 0.6, 0.1)));
  gl_FragColor = vec4(flat1 * mix(vec3(1.05, 0.85, 1.55), vec3(2.55, 2.20, 1.85), sunlit) * (1.0 - 0.18 * min(DOTS, 2.0) * dusk * dots(gl_FragCoord.xy, 0.25)), 1.0);
  return;
#endif
  gl_FragColor = vec4(c.rgb * (uSunCol * 0.36 * mix(0.35, 1.0, open) + uSkyCol * 0.42), 1.0);
}`

const CUTOUT = `
uniform sampler2D uPicture;
varying vec2 vUv;
void cut() { if (texture2D(uPicture, vUv).a < 0.45) discard; }`

export const createPeople = (air: Air) => {
  const group = new THREE.Group()
  const loader = new THREE.TextureLoader()
  const card = (breath: [number, number, number, number]) => {
    const picture = { value: null as THREE.Texture | null }
    const look = paint({ air, vertex: VERTEX, fragment: FRAGMENT, cutout: CUTOUT, uniforms: { uPicture: picture, uBreath: { value: new THREE.Vector4(...breath) } }, side: THREE.DoubleSide })
    const geometry = new THREE.PlaneGeometry(1, 1, 8, 16)
    geometry.translate(0, 0.5, 0)
    const mesh = new THREE.Mesh(geometry, look.surface)
    mesh.customDepthMaterial = look.depth
    mesh.castShadow = true
    mesh.visible = false
    mesh.rotation.x = -TILT
    group.add(mesh)
    return { mesh, picture, look, geometry }
  }
  const load = (name: string, into: THREE.IUniform<THREE.Texture | null>) => loader.load(`/village/${name}.webp`, (texture) => {
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 8
    into.value = texture
  })
  const guests: Partial<Record<PlayerColor, ReturnType<typeof card>>> = {}
  const risen: Partial<Record<PlayerColor, number>> = {}
  let last: Guest | undefined
  let hedge: ReturnType<typeof card> | undefined

  const kept = new Map<string, ReturnType<typeof card>>()

  const place = (mesh: THREE.Mesh, x: number, y: number, depth: number, wide: number, tall: number) => {
    const near = lens(depth)
    mesh.position.set(x * near, y * near * COS + depth * SIN, -y * near * SIN + depth * COS)
    mesh.scale.set(wide * near, tall * near, 1)
  }

  return {
    group,
    follow: (dt: number, guest: Guest | undefined, back: number, reduced: boolean) => {
      if (guest) {
        last = guest
        if (!guests[guest.seat]) { guests[guest.seat] = card([0.010, 0.012, guest.w, 0]); load(`neighbour-${guest.seat}`, guests[guest.seat]!.picture) }
      }
      for (const [seat, one] of Object.entries(guests) as Array<[PlayerColor, ReturnType<typeof card>]>) {
        const wish = guest?.seat === seat && one.picture.value ? 1 : 0
        const now = (risen[seat] ?? 0) + (wish - (risen[seat] ?? 0)) * (1 - Math.exp(-dt * (reduced ? 40 : 7)))
        risen[seat] = now
        one.mesh.visible = now > 0.01 && Boolean(one.picture.value)
        if (last) place(one.mesh, last.x, last.y - (1 - now) * last.h * 1.1, back * COS - 0.7, last.w, last.h)
      }
    },
    arrange: (stills: Still[]) => {
      for (const one of kept.values()) one.mesh.visible = false
      for (const { name, x, y, w, h, depth } of stills) {
        let one = kept.get(name)
        if (!one) { one = card([0, 0, 0, 0]); kept.set(name, one); load(`still-${name}`, one.picture) }
        one.mesh.visible = Boolean(one.picture.value)
        place(one.mesh, x, y, depth, w, h)
      }
    },
    bush: (right: number, shown: number) => {
      if (shown && !hedge) { hedge = card([0.006, 0.004, 0, 0.05]); load('bush', hedge.picture) }
      if (!hedge) return
      hedge.mesh.visible = Boolean(shown && hedge.picture.value)
      place(hedge.mesh, right + 8.2, -6.5, -9, 13, 13)
    },
    dispose: () => {
      for (const one of [...Object.values(guests), ...kept.values(), hedge]) { one?.geometry.dispose(); one?.look.surface.dispose(); one?.look.depth.dispose(); one?.picture.value?.dispose() }
    },
  }
}
