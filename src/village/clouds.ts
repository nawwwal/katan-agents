import * as THREE from 'three'
import type { Air } from './light'

const BAKE = `
precision highp float;
uniform sampler2D uNoise;
uniform vec3 uSun;
uniform vec3 uCloudLit;
uniform vec3 uCloudShade;
uniform vec3 uCloudCrown;
varying vec2 vAt;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float lump(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float body(vec3 p, int fine) {
  float h = (p.y - 900.0) / 2100.0;
  if (h < 0.0 || h > 1.0) return 0.0;
  p.xz += (vec2(lump(vec3(p.xz * 0.0008, 3.3)), lump(vec3(p.xz * 0.0008 + 5.0, 8.1))) - 0.5) * 560.0;
  float bank = lump(vec3(p.xz * 0.00026 + 7.3, 1.5)) * 0.46 + lump(vec3(p.xz * 0.00066 + 2.1, 4.5)) * 0.54;
  float room = smoothstep(0.545, 0.80, bank) - pow(h, 0.75) * 0.80;
  if (room < -0.22) return 0.0;
  float heap = room + (lump(p * 0.0019) - 0.5) * 0.52 + (lump(p * 0.0045 + 3.1) - 0.5) * 0.28;
  if (fine > 0) heap += (lump(p * 0.0105 + 9.7) - 0.5) * 0.13;
  heap -= (1.0 - smoothstep(0.0, 0.05, h)) * 0.5;
  return smoothstep(0.0, 0.10, heap);
}
void main() {
  float turn = vAt.x * 6.2831853 - 3.14159265;
  float up = vAt.y * vAt.y * 1.5707963;
  vec3 rd = vec3(sin(turn) * cos(up), sin(up), -cos(turn) * cos(up));
  float slant = max(rd.y, 0.022);
  float from = 900.0 / slant;
  float to = min(2800.0 / slant, from + 11000.0);
  float leap = (to - from) / 110.0;
  float clear = 1.0;
  vec3 glow = vec3(0.0);
  float t = from + leap * hash(vec3(gl_FragCoord.xy, 1.7));
  for (int i = 0; i < 110; i++) {
    vec3 p = vec3(0.0, 0.0, 0.0) + vec3(rd.x, slant, rd.z) * t;
    float d = body(p, 1);
    if (d > 0.002) {
      float shade = 0.0;
      for (int k = 1; k <= 5; k++) shade += body(p + uSun * float(k * k) * 30.0, 0) * float(k);
      float lit = exp(-shade * 0.17);
      float h = clamp((p.y - 900.0) / 1500.0, 0.0, 1.0);
      vec3 tone = mix(mix(uCloudShade, uCloudCrown, h), uCloudLit, lit);
      float a = 1.0 - exp(-d * leap * 0.0085);
      glow += tone * a * clear;
      clear *= 1.0 - a;
      if (clear < 0.01) break;
    }
    t += leap;
  }
  float cover = 1.0 - clear;
  gl_FragColor = vec4(cover > 0.001 ? glow / cover : vec3(0.0), cover);
}`

export const createClouds = (renderer: THREE.WebGLRenderer, air: Air, wide: number) => {
  const tall = wide / 4
  const target = new THREE.WebGLRenderTarget(wide, tall, { type: THREE.HalfFloatType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping })
  const material = new THREE.ShaderMaterial({ uniforms: air, vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: BAKE, depthTest: false, depthWrite: false })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)
  quad.frustumCulled = false
  const scene = new THREE.Scene()
  scene.add(quad)
  const camera = new THREE.Camera()
  const strips = 32
  let done = 0
  target.scissorTest = true
  const bake = (count = 1) => {
    if (done >= strips) return true
    const before = renderer.getRenderTarget()
    const clear = renderer.autoClear
    renderer.autoClear = false
    renderer.setRenderTarget(target)
    for (let index = 0; index < count && done < strips; index += 1) {
      target.scissor.set((done * wide) / strips, 0, wide / strips, tall)
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      done += 1
    }
    renderer.setRenderTarget(before)
    renderer.autoClear = clear
    if (done >= strips) air.uClouds.value = target.texture
    return done >= strips
  }
  return { bake, dispose: () => { target.dispose(); material.dispose(); quad.geometry.dispose() } }
}
