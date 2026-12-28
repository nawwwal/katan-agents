import * as THREE from 'three'
import type { Air } from './light'
import { FLAG } from './drawn'

const BAKE = `
${FLAG}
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
float pick(float a) { return fract(sin(a * 91.17) * 43758.5453); }
void main() {
  float turn = vAt.x * 6.2831853 - 3.14159265;
  float up = vAt.y * vAt.y * 1.5707963;
  float sunTurn = atan(uSun.x, -uSun.z);
  vec4 sum = vec4(0.0);
  for (int i = 0; i < 17; i++) {
    float id = float(i) + 1.0;
    float r1 = pick(id), r2 = pick(id + 31.0), r3 = pick(id + 57.0);
    float high = 0.13 + 0.10 * r1 + 0.34 * fract(id * 0.382) * r1;
    float size = mix(0.075, 0.185, r2) * (0.7 + high);
    float away = turn - (id / 17.0 * 6.2831853 - 3.14159265 + (r3 - 0.5) * 0.30);
    away -= 6.2831853 * floor(away / 6.2831853 + 0.5);
    vec2 p = vec2(away * cos(high), up - high) / size;
    if (abs(p.x) > 1.6 || p.y < -0.4 || p.y > 1.5) continue;
    p += (vec2(lump(vec3(p * 4.0, id * 9.1)), lump(vec3(p * 4.0 + 7.0, id * 5.3))) - 0.5) * 0.15;
    p += (vec2(lump(vec3(p * 11.0, id)), lump(vec3(p * 11.0 + 3.0, id))) - 0.5) * 0.075;
    float best = -9.0, solid = 0.0;
    vec3 n = vec3(0.0, 0.0, 1.0);
    for (int k = 0; k < 20; k++) {
      float key = id * 40.0 + float(k);
      float px = (float(k) / 19.0 * 2.0 - 1.0) * (0.86 + 0.2 * pick(key + 0.7));
      float shape = 1.0 - px * px * 0.86;
      float r = (0.14 + 0.24 * shape * pick(key + 0.1)) ;
      vec2 pc = vec2(px, 0.04 + shape * 0.66 * pick(key + 0.3));
      vec2 o = p - pc;
      float d = r * r - dot(o, o);
      if (d <= 0.0) continue;
      float z = sqrt(d) + (pick(key + 0.5) - 0.5) * 0.4 - pc.y * 0.2;
      solid = max(solid, d / (r * r));
      if (z > best) { best = z; n = vec3(o, sqrt(d)) / r; }
    }
    float a = smoothstep(0.0, 0.16, solid) * smoothstep(-0.05, 0.06, p.y);
    float swing = sunTurn - turn;
    vec3 l = normalize(vec3(sin(swing), 1.05, -cos(swing) * 0.5 + 0.25));
    float lit = smoothstep(-0.45, 0.80, dot(n, l) + (lump(vec3(p * 9.0, id)) - 0.5) * 0.35);
    vec3 tone = mix(mix(uCloudShade, uCloudCrown, smoothstep(0.0, 0.7, p.y)), uCloudLit * 0.82, lit * mix(0.45, 1.0, smoothstep(-0.02, 0.34, p.y)));
#if LOUD
    a = smoothstep(0.02, 0.07, solid) * smoothstep(-0.01, 0.01, p.y);
    float key1 = lit * mix(0.35, 1.0, smoothstep(0.0, 0.34, p.y));
    tone = mix(vec3(0.560, 0.060, 0.300), vec3(0.960, 0.160, 0.170), smoothstep(0.33, 0.39, key1));
    tone = mix(tone, vec3(1.000, 0.480, 0.130), smoothstep(0.63, 0.69, key1));
#endif
    sum = vec4(mix(sum.rgb, tone, sum.a + a > 0.0 ? a / max(a + sum.a * (1.0 - a), 0.001) : 0.0), a + sum.a * (1.0 - a));
  }
  gl_FragColor = sum;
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
