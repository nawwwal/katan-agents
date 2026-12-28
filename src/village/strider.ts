import * as THREE from 'three'
import type { Giant } from './ground'
import { paint, type Air } from './light'

const VERTEX = `
uniform vec4 uStand;
uniform float uFace;
varying vec2 vAt;
void main() {
  vAt = position.xy;
  vec3 across = vec3(cos(uFace), 0.0, -sin(uFace));
  vWorld = uStand.xyz + across * position.x * uStand.w + vec3(0.0, position.y * uStand.w, 0.0);
  vNormalW = vec3(sin(uFace), 0.0, cos(uFace));
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  gl_Position.z -= 0.022 * gl_Position.w;
}`

const FRAGMENT = `
uniform vec2 uGiantJoint[12];
uniform float uShown;
varying vec2 vAt;
float bone(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0.0, 1.0));
}
void main() {
  vec2 p = vec2(vAt.x, 0.47 - vAt.y);
  p += (texture2D(uNoise, p * 0.9).rg - 0.5) * 0.008;
  vec2 head = uGiantJoint[0];
  float d = abs(length(p - head) - 0.055);
  float body = bone(p, uGiantJoint[1], uGiantJoint[2]) - 0.066;
  float limbs = min(min(bone(p, uGiantJoint[1], uGiantJoint[3]), bone(p, uGiantJoint[3], uGiantJoint[4])), min(bone(p, uGiantJoint[1], uGiantJoint[5]), bone(p, uGiantJoint[5], uGiantJoint[6]))) - 0.020;
  float legs = min(min(bone(p, uGiantJoint[2], uGiantJoint[7]), bone(p, uGiantJoint[7], uGiantJoint[8])), min(bone(p, uGiantJoint[2], uGiantJoint[9]), bone(p, uGiantJoint[9], uGiantJoint[10]))) - 0.030;
  float solid = min(body, min(limbs, legs));
  d = min(d, abs(solid));
  d = min(d, bone(p, head + vec2(-0.105, -0.040), head + vec2(0.105, -0.050)));
  d = min(d, abs(length((p - head - vec2(0.0, -0.062)) * vec2(1.0, 1.2)) - 0.048) + step(-0.045, p.y - head.y));
  d = min(d, bone(p, uGiantJoint[2] + vec2(-0.062, -0.01), uGiantJoint[2] + vec2(0.062, -0.01)));
  float left = bone(p, uGiantJoint[4] + vec2(0.036, -0.24), vec2(uGiantJoint[4].x * 1.38, 0.46));
  float right = bone(p, uGiantJoint[6] + vec2(-0.036, -0.24), vec2(uGiantJoint[6].x * 1.38, 0.46));
  d = min(d, min(left, right));
  float px = fwidth(vAt.y) + 1e-5;
  float wide = max(0.0120, px * 1.4);
  float line = 1.0 - smoothstep(wide - px * 0.6, wide + px * 0.6, d);
  float halo = 1.0 - smoothstep(wide, wide + 0.030, d);
  float inside = 1.0 - smoothstep(-px, px, solid);
  float a = max(line, max(halo * 0.34, inside * 0.10));
  if (a * uShown < 0.01) discard;
  vec3 chalk = vec3(1.02, 1.0, 0.95) * (0.90 + 0.18 * texture2D(uNoise, vAt * 3.0).g);
  vec3 c = mix(mix(vec3(0.06, 0.09, 0.06), chalk, inside * 0.8), chalk, line);
  gl_FragColor = vec4(c, a * uShown);
}`

export const createStrider = (air: Air, giant: Giant) => {
  const stand = { value: new THREE.Vector4() }
  const face = { value: 0 }
  const shown = { value: 0 }
  const { surface, depth } = paint({ air, vertex: VERTEX, fragment: FRAGMENT, uniforms: { uStand: stand, uFace: face, uShown: shown, uGiantJoint: giant.uGiantJoint }, transparent: true, depthWrite: false, side: THREE.DoubleSide })
  depth.dispose()
  const geometry = new THREE.PlaneGeometry(1.4, 1.14).translate(0, 0.5, 0)
  const mesh = new THREE.Mesh(geometry, surface)
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.renderOrder = 5
  return {
    mesh,
    put: (x: number, y: number, z: number, tall: number, yaw: number, strength: number) => {
      stand.value.set(x, y, z, tall)
      face.value = yaw
      shown.value = strength
      mesh.visible = strength > 0.01
    },
    dispose: () => { geometry.dispose(); surface.dispose() },
  }
}
