import * as THREE from 'three'
import { colour, DAYLIGHT, vector } from './daylight'
import { DRAW_LIGHT, FLAG, LINE } from './drawn'

const NOISE_SIZE = 256

const buildNoise = () => {
  const size = NOISE_SIZE
  const data = new Uint8Array(size * size * 4)
  const hash = (x: number, y: number, seed: number) => {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
  }
  const value = (x: number, y: number, period: number, seed: number) => {
    const fx = (x / size) * period
    const fy = (y / size) * period
    const ix = Math.floor(fx)
    const iy = Math.floor(fy)
    const u = fx - ix
    const v = fy - iy
    const su = u * u * u * (u * (u * 6 - 15) + 10)
    const sv = v * v * v * (v * (v * 6 - 15) + 10)
    const at = (a: number, b: number) => hash(((a % period) + period) % period, ((b % period) + period) % period, seed)
    const top = at(ix, iy) * (1 - su) + at(ix + 1, iy) * su
    const bottom = at(ix, iy + 1) * (1 - su) + at(ix + 1, iy + 1) * su
    return top * (1 - sv) + bottom * sv
  }
  const fbm = (x: number, y: number, base: number, octaves: number, seed: number) => {
    let sum = 0
    let amplitude = 0.5
    let total = 0
    let period = base
    for (let octave = 0; octave < octaves; octave += 1) {
      sum += value(x, y, period, seed + octave * 17) * amplitude
      total += amplitude
      amplitude *= 0.55
      period *= 2
    }
    return sum / total
  }
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    const at = (y * size + x) * 4
    data[at] = Math.min(255, Math.max(0, (fbm(x, y, 4, 6, 1) - 0.5) * 1.7 * 255 + 128))
    data[at + 1] = Math.min(255, Math.max(0, (fbm(x, y, 16, 4, 71) - 0.5) * 1.8 * 255 + 128))
    data[at + 2] = Math.min(255, Math.max(0, (fbm(x, y, 5, 4, 131) - 0.5) * 1.9 * 255 + 128))
    data[at + 3] = hash(x, y, 997) * 255
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 16
  texture.needsUpdate = true
  return texture
}

export const POOLS = 4

export type Air = ReturnType<typeof createAir>

export const createAir = () => ({
  uTime: { value: 0 },
  uSun: { value: vector(DAYLIGHT.sun.from).normalize() },
  uSunCol: { value: colour(DAYLIGHT.sun.colour) },
  uSkyCol: { value: colour(DAYLIGHT.fill.sky) },
  uBounceCol: { value: colour(DAYLIGHT.fill.bounce) },
  uZenith: { value: colour(DAYLIGHT.sky.zenith) },
  uBlue: { value: colour(DAYLIGHT.sky.middle) },
  uFogCol: { value: colour(DAYLIGHT.sky.horizon) },
  uGlowCol: { value: colour(DAYLIGHT.sky.sunward) },
  uCloudLit: { value: colour(DAYLIGHT.cloud.lit) },
  uCloudShade: { value: colour(DAYLIGHT.cloud.shade) },
  uCloudCrown: { value: colour(DAYLIGHT.cloud.crown) },
  uClear: { value: 0 },
  uNoise: { value: buildNoise() },
  uWind: { value: new THREE.Vector3(0.86, 0.5, 1) },
  uCloud: { value: DAYLIGHT.cloud.cover },
  uHush: { value: 0 },
  uRise: { value: 0 },
  uClay: { value: 0 },
  uExposure: { value: DAYLIGHT.grade.exposure },
  uPool: { value: Array.from({ length: POOLS }, () => new THREE.Vector4(0, 0, 1, 0)) },
  uGloom: { value: new THREE.Vector4(0, 0, 1, 0) },
  uLay: { value: new THREE.Vector4(0, 0, 0, 0) },
  uLaid: { value: 1 },
  uShadowMap: { value: null as THREE.Texture | null },
  uShadowMatrix: { value: new THREE.Matrix4() },
  uShadowTexel: { value: 1 / 2048 },
  uShadowFade: { value: 1 },
  uFocus: { value: new THREE.Vector3() },
  uGlobe: { value: 1 / 30000 },
  uDip: { value: 0 },
  uClouds: { value: null as THREE.Texture | null },
  uLine: { value: LINE },
  uDot: { value: 9 },
})

export const AIR_VERTEX = `
precision highp float;
uniform float uTime;
uniform vec3 uWind;
uniform float uRise;
uniform sampler2D uNoise;
uniform vec3 uFocus;
varying vec3 vWorld;
varying vec3 vNormalW;
uniform float uGlobe;
float sink(vec3 world) { float d = max(length(world.xz) - 460.0, 0.0); return d * d * uGlobe; }
vec3 gust(vec3 world) {
  vec2 q = world.xz * 0.0065 - uWind.xy * uTime * 0.045;
  float swell = texture2D(uNoise, q).r;
  float flutter = sin(uTime * 2.3 + world.x * 0.31 + world.z * 0.27) * 0.5 + 0.5;
  float push = (smoothstep(0.32, 0.78, swell) * 0.8 + 0.16 + flutter * 0.12) * uWind.z;
  return vec3(uWind.x * push, 0.0, uWind.y * push);
}
`

export const AIR_FRAGMENT = `
${FLAG}
precision highp float;
#include <packing>
#define TAU 6.28318531
uniform float uTime;
uniform vec3 uSun;
uniform vec3 uSunCol;
uniform vec3 uSkyCol;
uniform vec3 uBounceCol;
uniform vec3 uFogCol;
uniform vec3 uGlowCol;
uniform vec3 uZenith;
uniform vec3 uBlue;
uniform sampler2D uNoise;
uniform vec3 uWind;
uniform float uCloud;
uniform float uHush;
uniform float uRise;
uniform float uClay;
uniform float uDip;
uniform vec4 uPool[${POOLS}];
uniform vec4 uGloom;
uniform sampler2D uShadowMap;
uniform mat4 uShadowMatrix;
uniform float uShadowTexel;
uniform float uShadowFade;
varying vec3 vWorld;
varying vec3 vNormalW;

float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

float castShadow(vec3 world, vec3 n) {
  if (uShadowFade <= 0.0) return 1.0;
  vec4 s = uShadowMatrix * vec4(world + n * (uShadowTexel * 260.0), 1.0);
  vec3 c = s.xyz / s.w;
  vec2 edge = smoothstep(vec2(0.0), vec2(0.06), c.xy) * smoothstep(vec2(0.0), vec2(0.06), 1.0 - c.xy);
  float inside = edge.x * edge.y * step(c.z, 1.0);
  if (inside <= 0.0) return 1.0;
  vec2 cell = c.xy / uShadowTexel;
  vec2 base = floor(cell - 0.5) + 0.5;
  vec2 f = cell - base;
  float lit = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
    vec2 w = vec2(x < 0 ? 1.0 - f.x : x > 0 ? f.x : 1.0, y < 0 ? 1.0 - f.y : y > 0 ? f.y : 1.0);
    lit += w.x * w.y * step(c.z - 0.0009, unpackRGBAToDepth(texture2D(uShadowMap, (base + vec2(x, y)) * uShadowTexel)));
  }
  return mix(1.0, lit * 0.25, inside * uShadowFade);
}

float poolLight(vec3 world) {
  float lit = 0.0;
  for (int i = 0; i < ${POOLS}; i++) {
    vec4 p = uPool[i];
    if (p.w <= 0.001) continue;
    vec2 d = world.xz - p.xy;
    float ragged = (texture2D(uNoise, world.xz * 0.004 + uTime * 0.003).r - 0.5) * p.z * 0.5;
    lit = max(lit, p.w * (1.0 - smoothstep(p.z * 0.72, p.z * 1.2, length(d) + ragged)));
  }
  return lit;
}

float gloom(vec3 world) {
  if (uGloom.w <= 0.001) return 0.0;
  vec2 d = abs(world.xz - uGloom.xy);
  float ragged = (texture2D(uNoise, world.xz * 0.011 + uTime * 0.006).r - 0.5) * 16.0;
  return uGloom.w * smoothstep(-7.0, 7.0, uGloom.z - max(d.x, d.x * 0.5 + d.y * 0.866) + ragged);
}

float cloudShade(vec3 world) {
  vec2 q = (world.xz - uSun.xz / uSun.y * (420.0 - world.y)) * 0.00088 - uWind.xy * uTime * 0.0042;
  float c = texture2D(uNoise, q).r * 0.72 + texture2D(uNoise, q * 2.7 + 0.31).b * 0.28;
  float shade = smoothstep(0.53, 0.66, c);
  return 1.0 - shade * uCloud;
}

vec3 airGlow(vec3 rd) {
  float s = max(dot(rd, uSun), 0.0);
  float s2 = max(dot(normalize(vec3(rd.x, 0.0, rd.z) + 1e-4), normalize(vec3(uSun.x, 0.0, uSun.z))), 0.0);
  return mix(uFogCol, uGlowCol, clamp(pow(s, 6.0) * 0.55 + pow(s2, 3.0) * 0.45, 0.0, 1.0));
}

float lum1(vec3 x) { return dot(x, vec3(0.2126, 0.7152, 0.0722)); }

${DRAW_LIGHT}
vec3 light(vec3 albedo, vec3 n, float ao, float soft, float through) {
  albedo = mix(albedo, vec3(0.50, 0.49, 0.47), uClay);
  vec3 v = normalize(cameraPosition - vWorld);
#if DRAWN
  float shadow = castShadow(vWorld + brushed(vWorld) * smoothstep(0.75, 0.95, n.y), n);
#else
  float shadow = castShadow(vWorld, n);
#endif
  float dark = gloom(vWorld);
  float sunny = max(cloudShade(vWorld) * (1.0 - 0.62 * uHush), poolLight(vWorld)) * (1.0 - mix(0.40, 0.72, uRise) * dark);
  ao *= 1.0 - 0.30 * dark;
#if DRAWN
  return drawnLight(albedo, n, ao, soft, through, shadow, sunny);
#endif
  float ndl = dot(n, uSun);
  float wrap = clamp((ndl + soft) / ((1.0 + soft) * (1.0 + soft)), 0.0, 1.0);
  float direct = pow(wrap, 0.72) * shadow * sunny;
  float up = n.y * 0.5 + 0.5;
  vec3 ambient = mix(uBounceCol * mix(1.0, 0.62, uRise), uSkyCol, up) * ao;
  float back = pow(clamp(dot(v, -uSun) * 0.5 + 0.5, 0.0, 1.0), 3.0) * through * (0.35 + 0.65 * shadow) * sunny;
  float rim = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 4.0) * 0.16 * up * sunny;
  vec3 warm = uSunCol * mix(vec3(1.0), vec3(${DAYLIGHT.sun.aloft.map((part) => part.toFixed(2)).join(', ')}), uRise) * (1.0 + poolLight(vWorld) * 0.34);
  vec3 c = albedo * (ambient + warm * direct);
  c += albedo * mix(albedo, vec3(0.62, 0.66, 0.16) * max(albedo.g, albedo.r), 0.45) * warm * back * 2.4;
  c += uSkyCol * albedo * rim;
  float edge = 1.0 - clamp(dot(n, v), 0.0, 1.0);
  c += warm * mix(albedo, vec3(lum1(albedo)), 0.3) * edge * edge * edge * pow(clamp(dot(v, -uSun) * 0.5 + 0.5, 0.0, 1.0), 2.0) * 0.55 * shadow * sunny;
  return c;
}

vec4 finish(vec3 c) { return vec4(max(c, 0.0), 1.0); }
`

type Recipe = {
  air: Air
  vertex: string
  fragment: string
  uniforms?: Record<string, THREE.IUniform>
  cutout?: string
  side?: THREE.Side
  defines?: Record<string, string | number>
  transparent?: boolean
  depthWrite?: boolean
  blending?: THREE.Blending
  coverage?: boolean
}

export const paint = ({ air, vertex, fragment, uniforms = {}, cutout, side = THREE.FrontSide, defines = {}, transparent = false, depthWrite = true, blending, coverage = false }: Recipe) => {
  const all = { ...air, ...uniforms }
  const surface = new THREE.ShaderMaterial({
    uniforms: all,
    defines,
    side,
    transparent,
    depthWrite,
    vertexShader: `${AIR_VERTEX}\n${vertex}`,
    fragmentShader: `${AIR_FRAGMENT}\n${fragment}`,
  })
  if (blending !== undefined) surface.blending = blending
  surface.alphaToCoverage = coverage
  const depth = new THREE.ShaderMaterial({
    uniforms: all,
    defines: { ...defines, DEPTH_ONLY: 1 },
    side,
    vertexShader: `${AIR_VERTEX}\n${vertex}`,
    fragmentShader: `precision highp float;
      #include <packing>
      varying vec3 vWorld; varying vec3 vNormalW;
      ${cutout ?? 'void cut() {}'}
      void main() { cut(); gl_FragColor = packDepthToRGBA(gl_FragCoord.z); }`,
  })
  return { surface, depth }
}
