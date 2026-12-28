import * as THREE from 'three'
import { paint, type Air } from './light'

export type Mark = { x: number; y: number; z: number; yaw: number; long: number; wide: number; strength: number; solid?: number; tint: [number, number, number] }

const VERTEX = `
attribute vec4 aSpot;
attribute vec4 aSize;
attribute vec3 aTint;
varying vec2 vAt;
varying vec4 vSize;
varying vec3 vTint;
void main() {
  vAt = position.xz * aSize.xy;
  vSize = aSize;
  vTint = aTint;
  float s = sin(aSpot.w);
  float c = cos(aSpot.w);
  vec3 world = vec3(aSpot.x + vAt.x * c + vAt.y * s, aSpot.y, aSpot.z - vAt.x * s + vAt.y * c);
  vWorld = world;
  vNormalW = vec3(0.0, 1.0, 0.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  gl_Position.z -= 0.0016 * gl_Position.w;
}`

const FRAGMENT = `
varying vec2 vAt;
varying vec4 vSize;
varying vec3 vTint;
void main() {
  vec2 h = vSize.xy * 0.5;
  float r = min(h.x, h.y);
  vec2 q = abs(vAt) - (h - r);
  float d = r - (length(max(q, 0.0)) + min(max(q.x, q.y), 0.0));
  d += (texture2D(uNoise, vWorld.xz * 0.06).g - 0.5) * r * 0.12;
  float w = max(fwidth(d), 0.001);
  float rim = smoothstep(0.0, w, d) * (1.0 - smoothstep(r * 0.34, r * 0.34 + w, d));
  float line = smoothstep(r * 0.10, r * 0.10 + w, d) * (1.0 - smoothstep(r * 0.24, r * 0.24 + w, d));
  float inner = smoothstep(r * 0.34, r * 0.34 + w, d);
  float beat = 0.86 + 0.14 * sin(uTime * 3.2);
  vec3 c = mix(vTint, vec3(1.0), line);
  c = mix(c, vTint * 0.5 + 0.5, inner);
  float bold = vSize.w;
  float edge = 1.0 - smoothstep(r * 0.26, r * 0.26 + w, d);
  c = mix(c, mix(vec3(0.95, 0.94, 0.90), vTint, edge), bold);
  float a = max(rim, inner * mix(0.34 * beat, 0.80 + 0.14 * beat, bold)) * vSize.z;
  if (a < 0.01) discard;
  gl_FragColor = vec4(develop(breathe(c * 0.96, vWorld)), a);
}`

export const createMarks = (air: Air, capacity = 80) => {
  const { surface, depth } = paint({ air, vertex: VERTEX, fragment: FRAGMENT, transparent: true, depthWrite: false })
  depth.dispose()
  const quad = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.index = quad.index
  geometry.setAttribute('position', quad.attributes.position)
  const attribute = (size: number) => new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size).setUsage(THREE.DynamicDrawUsage)
  const spot = attribute(4)
  const size = attribute(4)
  const tint = attribute(3)
  geometry.setAttribute('aSpot', spot)
  geometry.setAttribute('aSize', size)
  geometry.setAttribute('aTint', tint)
  const mesh = new THREE.Mesh(geometry, surface)
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.renderOrder = 4
  return {
    mesh,
    fill: (marks: Mark[]) => {
      const count = Math.min(capacity, marks.length)
      for (let index = 0; index < count; index += 1) {
        const mark = marks[index]
        spot.setXYZW(index, mark.x, mark.y, mark.z, mark.yaw)
        size.setXYZW(index, mark.wide, mark.long, mark.strength, mark.solid ?? 0)
        tint.setXYZ(index, ...mark.tint)
      }
      geometry.instanceCount = count
      mesh.visible = count > 0
      spot.needsUpdate = size.needsUpdate = tint.needsUpdate = true
    },
    dispose: () => { quad.dispose(); geometry.dispose(); surface.dispose() },
  }
}
