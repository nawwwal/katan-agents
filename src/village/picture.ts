import * as THREE from 'three'
import { DAYLIGHT, vector } from './daylight'
import type { Air } from './light'
import { DRAWN, FLAG, SLIP } from './drawn'

const NEAR_SLICE = 0.1

const SCREEN = `
in vec3 position;
out vec2 vAt;
void main() { vAt = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`

const HEAD = `
precision highp float;
precision highp sampler2D;
in vec2 vAt;
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float bright(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
`

const SEEN = `
uniform sampler2D uDepth;
uniform mat4 uBack[2];
vec3 seen(vec2 at, float d) {
  vec4 clip = vec4(vec3(at, d) * 2.0 - 1.0, 1.0);
  vec4 p = d < ${NEAR_SLICE.toFixed(3)} ? uBack[0] * clip : uBack[1] * clip;
  return p.xyz / p.w;
}`

const CONTACT = `${HEAD}${SEEN}
out vec4 oShade;
uniform vec2 uTexel;
uniform vec2 uScale;
uniform float uReach;
uniform float uTruckReach;
uniform float uTruckSide;
vec3 at(vec2 uv) { return seen(uv, texture(uDepth, uv).r); }
float dusk(vec3 p, vec3 n, float radius, float turn, float side) {
  float wide = clamp(radius * side / -p.z, 0.002, 0.16);
  float sum = 0.0;
  for (int i = 0; i < 7; i++) {
    float t = (float(i) + 0.5) / 7.0;
    float a = turn + float(i) * 2.39996;
    vec2 uv = vAt + vec2(cos(a), sin(a)) * vec2(uScale.x, 1.0) * wide * t;
    vec3 v = at(uv) - p;
    float vv = dot(v, v);
    float room = max(1.0 - vv / (radius * radius), 0.0);
    sum += room * room * max(dot(v, n) - 0.0016 * -p.z, 0.0) / sqrt(vv + 1e-5);
  }
  return sum / 7.0;
}
void main() {
  float d = texture(uDepth, vAt).r;
  if (d >= 0.999999) { oShade = vec4(1.0, 1.0, 0.0, 1.0); return; }
  bool truck = d < ${NEAR_SLICE.toFixed(3)};
  vec3 p = seen(vAt, d);
  vec3 l = p - at(vAt - vec2(uTexel.x, 0.0)), r = at(vAt + vec2(uTexel.x, 0.0)) - p;
  vec3 b = p - at(vAt - vec2(0.0, uTexel.y)), t = at(vAt + vec2(0.0, uTexel.y)) - p;
  vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
  float turn = ign(gl_FragCoord.xy) * 6.2831853;
  float z = -p.z;
  float small = truck ? uTruckReach : clamp(z * uReach, 0.30, 24.0);
  float side = truck ? uTruckSide : uScale.y;
  float near = dusk(p, n, small, turn, side);
  float wide = dusk(p, n, small * 3.6, turn + 1.7, side);
  float open = clamp(1.0 - near * 1.75 - wide * 1.25, 0.0, 1.0);
  oShade = vec4(open, truck ? 0.0 : min(log2(z + 1.0) / 14.0, 1.0), 0.0, 1.0);
}`

const SMOOTH = `${HEAD}
out vec4 oShade;
uniform sampler2D uShade;
uniform vec2 uStride;
void main() {
  vec2 here = texture(uShade, vAt).rg;
  float sum = here.r, total = 1.0;
  for (int i = -3; i <= 3; i++) {
    if (i == 0) continue;
    vec2 s = texture(uShade, vAt + uStride * float(i)).rg;
    float w = exp(-float(i * i) * 0.13) * smoothstep(0.012, 0.0, abs(s.g - here.g));
    sum += s.r * w;
    total += w;
  }
  oShade = vec4(sum / total, here.g, 0.0, 1.0);
}`

const DOWN = `${HEAD}
out vec4 oSoft;
uniform sampler2D uFrom;
uniform vec2 uTexel;
uniform float uFirst;
uniform float uBright;
vec4 one(vec2 at) {
  vec4 c = texture(uFrom, at);
  if (uFirst < 0.5) return c;
  c.rgb = min(c.rgb, vec3(12.0));
  float l = max(c.r, max(c.g, c.b));
  return vec4(c.rgb, max(l - uBright, 0.0) * smoothstep(uBright, uBright * 1.6, l));
}
void main() {
  vec4 c = one(vAt) * 4.0;
  c += one(vAt + uTexel) + one(vAt - uTexel) + one(vAt + vec2(uTexel.x, -uTexel.y)) + one(vAt + vec2(-uTexel.x, uTexel.y));
  oSoft = c / 8.0;
}`

const UP = `${HEAD}
out vec4 oSoft;
uniform sampler2D uFrom;
uniform sampler2D uUnder;
uniform vec2 uTexel;
void main() {
  vec4 c = texture(uUnder, vAt) * 4.0;
  c += (texture(uUnder, vAt + vec2(uTexel.x, 0.0)) + texture(uUnder, vAt - vec2(uTexel.x, 0.0)) + texture(uUnder, vAt + vec2(0.0, uTexel.y)) + texture(uUnder, vAt - vec2(0.0, uTexel.y))) * 2.0;
  c += texture(uUnder, vAt + uTexel) + texture(uUnder, vAt - uTexel) + texture(uUnder, vAt + vec2(uTexel.x, -uTexel.y)) + texture(uUnder, vAt + vec2(-uTexel.x, uTexel.y));
  oSoft = mix(texture(uFrom, vAt), c / 16.0, 0.62);
}`

const SHAFT = `${HEAD}
out vec4 oShaft;
uniform sampler2D uDepth;
uniform sampler2D uSoft;
uniform vec2 uFrom;
void main() {
  vec2 stride = (uFrom - vAt) / 26.0 * 0.92;
  vec2 at = vAt + stride * ign(gl_FragCoord.xy);
  float sum = 0.0, keep = 1.0;
  for (int i = 0; i < 26; i++) {
    float open = step(0.999999, texture(uDepth, at).r);
    sum += open * smoothstep(0.55, 1.8, bright(texture(uSoft, at).rgb)) * keep;
    keep *= 0.95;
    at += stride;
  }
  oShaft = vec4(vec3(sum / 14.0 * smoothstep(1.5, 0.1, length(uFrom - vAt))), 1.0);
}`

const PRINT = `${HEAD}${SEEN}
out vec4 oPicture;
uniform sampler2D uScene;
uniform sampler2D uShade;
uniform sampler2D uSoft;
uniform sampler2D uBroad;
uniform sampler2D uGlow;
uniform sampler2D uShafts;
uniform vec2 uShadeTexel;
uniform mat4 uStand;
uniform vec3 uEye;
uniform vec3 uSun;
uniform vec3 uFogCol;
uniform vec3 uGlowCol;
uniform vec3 uHaze;
uniform float uClear;
uniform vec3 uShadeTint;
uniform float uShadeGain;
uniform vec3 uGlowTint;
uniform float uGlowGain;
uniform vec3 uShaftTint;
uniform float uShaftGain;
uniform vec4 uCurve;
uniform float uExposure;
uniform float uSaturation;
uniform vec2 uCrisp;
uniform vec3 uCool;
uniform vec3 uWarm;
uniform float uCorners;
vec3 airGlow(vec3 rd) {
  float s = max(dot(rd, uSun), 0.0);
  float s2 = max(dot(normalize(vec3(rd.x, 0.0, rd.z) + 1e-4), normalize(vec3(uSun.x, 0.0, uSun.z))), 0.0);
  return mix(uFogCol, uGlowCol, clamp(pow(s, 6.0) * 0.55 + pow(s2, 3.0) * 0.45, 0.0, 1.0));
}
vec3 far(vec3 c, vec3 d) {
  float t = length(d);
  vec3 rd = d / max(t, 1e-4);
  float x = t * rd.y * uHaze.y;
  float mean = abs(x) < 0.01 ? 1.0 - 0.5 * x : (1.0 - exp(-x)) / x;
  float beyond = max(t - uClear, 0.0);
  float thick = (uHaze.x * exp(-max(uEye.y, 0.0) * uHaze.y) * mean + uHaze.z) * beyond;
  return mix(airGlow(rd), c, exp(-min(thick, 5.0)));
}
float shade(float key) {
  vec2 q = vAt / uShadeTexel - 0.5;
  vec2 f = fract(q), base = (floor(q) + 0.5) * uShadeTexel;
  float sum = 0.0, total = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(i & 1, i >> 1);
    vec2 s = texture(uShade, base + o * uShadeTexel).rg;
    vec2 b = mix(1.0 - f, f, o);
    float w = b.x * b.y * (exp(-abs(s.g - key) * 260.0) + 0.002);
    sum += s.r * w;
    total += w;
  }
  return sum / max(total, 1e-5);
}
vec3 curve(vec3 x) {
  x = min(max(x, 0.0), vec3(uCurve.w));
  vec3 z = pow(x, vec3(uCurve.x));
  return z / (pow(z, vec3(uCurve.y)) * uCurve.z + ${'${C}'});
}
void main() {
  float d = texture(uDepth, vAt).r;
  vec3 c = min(texture(uScene, vAt).rgb, vec3(24.0));
  bool sky = d >= 0.999999, truck = d < ${NEAR_SLICE.toFixed(3)};
  vec3 p = seen(vAt, d);
  if (!sky) {
    float open = shade(truck ? 0.0 : min(log2(-p.z + 1.0) / 14.0, 1.0));
    float hold = (1.0 - open) * uShadeGain * mix(1.0, 0.62, smoothstep(0.35, 1.6, bright(c)));
    c *= mix(vec3(1.0), uShadeTint * 0.55, hold);
    if (!truck) c = far(c, mat3(uStand) * p);
  }
  vec3 soft = texture(uSoft, vAt).rgb, broad = texture(uBroad, vAt).rgb;
  float lc = log2(bright(c) + 0.02), ls = log2(bright(soft) + 0.02), lb = log2(bright(broad) + 0.02);
  c *= exp2(clamp(lc - ls, -0.8, 0.8) * uCrisp.x + clamp(ls - lb, -1.2, 1.2) * uCrisp.y);
  c += uGlowTint * texture(uGlow, vAt).a * uGlowGain * (sky ? 0.2 : 1.0);
  c += uShaftTint * texture(uShafts, vAt).r * uShaftGain * (truck ? 0.3 : 1.0);
  c = curve(c * uExposure);
  float l = bright(c);
  float most = max(c.r, max(c.g, c.b));
  float pigment = (most - min(c.r, min(c.g, c.b))) / max(most, 1e-4);
  float straw = smoothstep(0.42, 0.62, c.g / max(c.r, 1e-4)) * step(c.b, c.g);
  c = mix(vec3(l), c, uSaturation - (truck ? 0.16 : 0.0) + (sky || truck ? 0.0 : mix(0.28 * smoothstep(0.32, 0.60, pigment) * smoothstep(0.12, 0.45, l), -0.07 * smoothstep(0.5, 0.9, pigment), straw)));
  c *= mix(uCool, vec3(1.0), smoothstep(0.0, 0.34, l));
  if (!sky) c *= mix(vec3(1.0), uWarm, smoothstep(0.30, 0.85, l));
  vec2 away = (vAt - vec2(0.5, 0.54)) * vec2(1.0, 0.92);
  c *= 1.0 - uCorners * (sky ? 0.35 : 1.0) * smoothstep(0.10, 0.52, dot(away, away));
  c = clamp(c, 0.0, 1.0);
  c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  oPicture = vec4(c + (ign(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}`

const DRAW = `${FLAG}
${HEAD}${SEEN}
out vec4 oPicture;
uniform sampler2D uScene;
uniform sampler2D uNoise;
uniform vec2 uSize;
uniform float uPixel;
uniform float uTruckPixel;
uniform float uLine;
uniform float uSlip;
uniform float uDot;
uniform mat4 uStand;
uniform vec3 uHaze;
uniform float uClear;
float near1(vec2 at) {
  float d = texture(uDepth, at).r;
  return d >= 0.999999 ? 0.0 : -1.0 / seen(at, d).z;
}
void main() {
  float d = texture(uDepth, vAt).r;
  bool sky = d >= 0.999999, truck = d < ${NEAR_SLICE.toFixed(3)};
  vec4 here = texture(uScene, vAt);
  vec3 c = here.rgb;
  vec2 px = 1.0 / uSize;
  float grain = uDot / 5.2;
  vec2 out1 = (vAt - vec2(0.5, 0.52)) * vec2(1.0, 0.8);
  if (!truck && uSlip > 0.0) {
    float push = uSlip * grain * (0.35 + 6.5 * smoothstep(0.06, 0.62, length(out1))) * here.a;
    vec2 o = vec2(0.94, -0.34) * push * px;
    if (texture(uDepth, vAt + o).r >= ${NEAR_SLICE.toFixed(3)} && texture(uDepth, vAt - o).r >= ${NEAR_SLICE.toFixed(3)}) {
      vec4 one = texture(uScene, vAt + o), two = texture(uScene, vAt - o);
      if (one.a > 0.5) c.r = one.r;
      if (two.a > 0.5) { c.g = mix(c.g, two.g, 0.85); c.b = mix(c.b, two.b, 0.5); }
    }
  }
  vec3 p = seen(vAt, d);
  float z = sky ? 1e5 : -p.z;
  if (!sky || LOUD == 0) c *= 0.42;
  if (!sky) {
    if (!truck) {
      float away = max(length(p) - uClear, 0.0);
      c = mix(LOUD == 1 ? vec3(0.50, 0.16, 0.44) : vec3(0.46, 0.27, 0.27), c, exp(-min(away * (uHaze.x + uHaze.z) * 0.8, 1.2)));
    }
  }
  float most = max(c.r, max(c.g, c.b));
  if (!sky && most > 0.72) c *= (0.72 + 0.28 * (1.0 - exp(-(most - 0.72) / 0.28))) / most;
  float l = bright(c);
  c = max(mix(vec3(l), c, sky ? 1.0 : 1.16), 0.0);
  if (uLine > 0.0) {
    vec2 hand = texture(uNoise, gl_FragCoord.xy / (uDot * 46.0)).rg - 0.5;
    vec2 at = vAt + hand * px * grain * 2.4;
    float shade = 1.0 - smoothstep(0.05, 0.30, l);
    float close = truck ? 0.72 : 1.0 - smoothstep(5.0, 70.0, z);
    float r = uLine * grain * mix(0.55, 1.25, close) * mix(0.72, 1.25, shade);
    vec2 s = max(r, 0.75) * px;
    float w = near1(at), e = near1(at + vec2(s.x, 0.0)), f = near1(at - vec2(s.x, 0.0)), g = near1(at + vec2(0.0, s.y)), h = near1(at - vec2(0.0, s.y));
    float a1 = near1(at + s), a2 = near1(at - s);
    float top = max(max(w, max(a1, a2)), max(max(e, f), max(g, h)));
    float jump = max(abs(e + f - 2.0 * w), max(abs(g + h - 2.0 * w), abs(a1 + a2 - 2.0 * w))) / max(top, 1e-6);
    float fold = jump / ((truck ? uTruckPixel : uPixel) * max(r, 0.75));
    float rim = smoothstep(0.022, 0.060, jump);
    float crease = smoothstep(0.75, 1.5, fold) * mix(0.55, 0.85, shade) * smoothstep(160.0, 40.0, truck ? 0.0 : 1.0 / max(top, 1e-6));
    float broken = mix(1.0, smoothstep(0.36, 0.46, texture(uNoise, gl_FragCoord.yx / (uDot * 30.0)).g), 0.75 * (1.0 - shade));
    float ink = max(rim, crease * broken) * min(1.0, uLine * 1.4) * mix(1.0, 0.42, truck ? 0.0 : smoothstep(120.0, 620.0, 1.0 / max(top, 1e-6)));
    ink *= mix(0.3, 1.0, here.a);
    c = mix(c, c * 0.10 + vec3(0.016, 0.006, 0.030), clamp(ink, 0.0, 1.0));
  }
  c = clamp(c, 0.0, 1.0);
  c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  oPicture = vec4(c, 1.0);
}`

type Uniforms = Record<string, THREE.IUniform>

const pass = <U extends Uniforms>(fragmentShader: string, uniforms: U) => {
  const material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: SCREEN, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending })
  return Object.assign(material, { uniforms })
}

const lottes = ({ contrast: a, shoulder: d, middle, middleOut, brightest }: typeof DAYLIGHT.grade) => {
  const power = (x: number, y: number) => Math.pow(x, y)
  const under = (power(brightest, a * d) - power(middle, a * d)) * middleOut
  return {
    b: (-power(middle, a) + power(brightest, a) * middleOut) / under,
    c: (power(brightest, a * d) * power(middle, a) - power(brightest, a) * power(middle, a * d) * middleOut) / under,
  }
}

export const slice = (camera: THREE.Camera, front: boolean) => {
  const e = camera.projectionMatrix.elements
  const scale = front ? NEAR_SLICE : 1 - NEAR_SLICE
  const shift = front ? NEAR_SLICE - 1 : NEAR_SLICE
  for (let column = 0; column < 4; column += 1) e[column * 4 + 2] = e[column * 4 + 2] * scale + e[column * 4 + 3] * shift
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
}

export type Finish = { samples: number; contact: boolean; levels: number }

export const createPicture = (renderer: THREE.WebGLRenderer, air: Air, finish: Finish) => {
  const day = DAYLIGHT
  const size = new THREE.Vector2(2, 2)
  const half = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false } as const
  const depth = new THREE.DepthTexture(2, 2, THREE.FloatType)
  const scene = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: finish.samples, depthTexture: depth, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
  const shade = [0, 1].map(() => new THREE.WebGLRenderTarget(2, 2, { ...half, format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }))
  const downs = Array.from({ length: finish.levels }, () => new THREE.WebGLRenderTarget(2, 2, half))
  const ups = Array.from({ length: Math.max(0, finish.levels - 1) }, () => new THREE.WebGLRenderTarget(2, 2, half))
  const shaft = new THREE.WebGLRenderTarget(2, 2, { ...half, format: THREE.RedFormat })
  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
  const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
  white.needsUpdate = black.needsUpdate = true

  const back = { value: [new THREE.Matrix4(), new THREE.Matrix4()] }
  const map = () => ({ value: null as THREE.Texture | null })
  const pair = () => ({ value: new THREE.Vector2() })
  const { b, c } = lottes(day.grade)
  const contact = pass(CONTACT, { uDepth: { value: depth }, uBack: back, uTexel: pair(), uScale: pair(), uReach: { value: day.shade.reach }, uTruckReach: { value: 1 }, uTruckSide: { value: 1 } })
  const smooth = pass(SMOOTH, { uShade: map(), uStride: pair() })
  const down = pass(DOWN, { uFrom: map(), uTexel: pair(), uFirst: { value: 1 }, uBright: { value: day.glow.from } })
  const up = pass(UP, { uFrom: map(), uUnder: map(), uTexel: pair() })
  const shafts = pass(SHAFT, { uDepth: { value: depth }, uSoft: map(), uFrom: pair() })
  const print = pass(PRINT.replace('${C}', c.toFixed(6)), {
    uDepth: { value: depth }, uBack: back, uScene: { value: scene.texture }, uShade: map(), uSoft: map(), uBroad: map(), uGlow: map(), uShafts: map(), uShadeTexel: pair(),
    uStand: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uSun: air.uSun, uFogCol: air.uFogCol, uGlowCol: air.uGlowCol,
    uHaze: { value: new THREE.Vector3(day.haze.near, day.haze.falloff, day.haze.far) }, uClear: air.uClear,
    uShadeTint: { value: vector(day.shade.tint) }, uShadeGain: { value: day.shade.strength }, uGlowTint: { value: vector(day.glow.tint) }, uGlowGain: { value: day.glow.strength },
    uShaftTint: { value: vector(day.shaft.colour) }, uShaftGain: { value: 0 }, uCurve: { value: new THREE.Vector4(day.grade.contrast, day.grade.shoulder, b, day.grade.brightest) },
    uExposure: air.uExposure, uSaturation: { value: day.grade.saturation }, uCrisp: { value: new THREE.Vector2(day.grade.crisp, day.grade.body) },
    uCool: { value: vector(day.grade.cool) }, uWarm: { value: vector(day.grade.warm) }, uCorners: { value: day.grade.corners },
  })

  const draw = pass(DRAW, {
    uDepth: { value: depth }, uBack: back, uScene: { value: scene.texture }, uNoise: air.uNoise, uSize: { value: size }, uPixel: { value: 1 }, uTruckPixel: { value: 1 }, uLine: air.uLine, uSlip: { value: SLIP }, uDot: air.uDot,
    uStand: { value: new THREE.Matrix4() }, uHaze: { value: new THREE.Vector3(day.haze.near, day.haze.falloff, day.haze.far) }, uClear: air.uClear,
  })

  const triangle = new THREE.BufferGeometry()
  triangle.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  const quad = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(triangle, contact)
  quad.frustumCulled = false
  const stage = new THREE.Scene()
  stage.matrixAutoUpdate = false
  stage.add(quad)
  const flat = new THREE.Camera()
  const lay = (material: THREE.Material, target: THREE.WebGLRenderTarget | null) => {
    quad.material = material
    renderer.setRenderTarget(target)
    renderer.render(stage, flat)
  }
  const texel = (into: THREE.Vector2, of: THREE.WebGLRenderTarget, by = 1) => into.set(by / of.width, by / of.height)

  const fit = (width: number, height: number) => {
    const wide = Math.max(2, Math.floor(width))
    const tall = Math.max(2, Math.floor(height))
    if (size.x === wide && size.y === tall) return
    size.set(wide, tall)
    scene.setSize(wide, tall)
    for (const target of shade) target.setSize(Math.ceil(wide / 2), Math.ceil(tall / 2))
    downs.forEach((target, level) => target.setSize(Math.max(2, wide >> (level + 1)), Math.max(2, tall >> (level + 1))))
    ups.forEach((target, level) => target.setSize(Math.max(2, wide >> (level + 1)), Math.max(2, tall >> (level + 1))))
    shaft.setSize(Math.max(2, wide >> 2), Math.max(2, tall >> 2))
  }

  const sunward = new THREE.Vector3()
  const develop = (camera: THREE.PerspectiveCamera, truck: { inverse: THREE.Matrix4; reach: number; side: number }) => {
    const auto = renderer.shadowMap.autoUpdate
    const wanted = renderer.shadowMap.needsUpdate
    renderer.shadowMap.needsUpdate = false
    back.value[0].copy(truck.inverse)
    back.value[1].copy(camera.projectionMatrixInverse)
    if (DRAWN) {
      draw.uniforms.uPixel.value = 2 / (camera.projectionMatrix.elements[5] * size.y)
      draw.uniforms.uTruckPixel.value = 1 / (truck.side * size.y)
      lay(draw, null)
      renderer.shadowMap.autoUpdate = auto
      renderer.shadowMap.needsUpdate = wanted
      return
    }
    if (finish.contact) {
      texel(contact.uniforms.uTexel.value, scene)
      contact.uniforms.uScale.value.set(size.y / size.x, camera.projectionMatrix.elements[5] * 0.5)
      contact.uniforms.uTruckReach.value = truck.reach
      contact.uniforms.uTruckSide.value = truck.side
      lay(contact, shade[0])
      for (const [from, to, x, y] of [[0, 1, 1, 0], [1, 0, 0, 1]]) {
        smooth.uniforms.uShade.value = shade[from].texture
        smooth.uniforms.uStride.value.set(x / shade[0].width, y / shade[0].height)
        lay(smooth, shade[to])
      }
    }
    downs.forEach((target, level) => {
      const from = level ? downs[level - 1] : scene
      down.uniforms.uFrom.value = from.texture
      down.uniforms.uFirst.value = level ? 0 : 1
      texel(down.uniforms.uTexel.value, from)
      lay(down, target)
    })
    for (let level = ups.length - 1; level >= 0; level -= 1) {
      const under = level === ups.length - 1 ? downs[level + 1] : ups[level + 1]
      up.uniforms.uFrom.value = downs[level].texture
      up.uniforms.uUnder.value = under.texture
      texel(up.uniforms.uTexel.value, under)
      lay(up, ups[level])
    }
    camera.getWorldDirection(sunward)
    const facing = Math.max(0, sunward.dot(air.uSun.value))
    print.uniforms.uShaftGain.value = finish.contact ? day.shaft.strength * facing * facing : 0
    if (print.uniforms.uShaftGain.value > 0.02) {
      sunward.copy(air.uSun.value).multiplyScalar(5000).add(camera.position).project(camera)
      shafts.uniforms.uFrom.value.set(sunward.x * 0.5 + 0.5, sunward.y * 0.5 + 0.5)
      shafts.uniforms.uSoft.value = downs[1].texture
      lay(shafts, shaft)
      print.uniforms.uShafts.value = shaft.texture
    } else print.uniforms.uShafts.value = black
    print.uniforms.uShade.value = finish.contact ? shade[0].texture : white
    texel(print.uniforms.uShadeTexel.value, shade[0])
    print.uniforms.uSoft.value = downs[1].texture
    print.uniforms.uBroad.value = ups[Math.min(3, ups.length - 1)].texture
    print.uniforms.uGlow.value = ups[0].texture
    print.uniforms.uStand.value.copy(camera.matrixWorld)
    print.uniforms.uEye.value.copy(camera.position)
    lay(print, null)
    renderer.shadowMap.autoUpdate = auto
    renderer.shadowMap.needsUpdate = wanted
  }

  return {
    target: scene, fit, develop,
    look: { contact: contact.uniforms, print: print.uniforms },
    dispose: () => {
      for (const target of [scene, ...shade, ...downs, ...ups, shaft]) target.dispose()
      for (const material of [contact, smooth, down, up, shafts, print, draw]) material.dispose()
      depth.dispose(); white.dispose(); black.dispose(); triangle.dispose()
    },
  }
}
