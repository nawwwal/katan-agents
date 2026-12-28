import * as THREE from 'three'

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
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

export const POOLS = 4

export type Air = ReturnType<typeof createAir>

export const createAir = () => ({
  uTime: { value: 0 },
  uSun: { value: new THREE.Vector3(-0.66, 0.68, 0.32).normalize() },
  uSunCol: { value: new THREE.Color(1.62, 1.54, 1.38) },
  uSkyCol: { value: new THREE.Color(0.40, 0.50, 0.66) },
  uBounceCol: { value: new THREE.Color(0.44, 0.44, 0.36) },
  uFogCol: { value: new THREE.Color(0.60, 0.76, 0.92) },
  uGlowCol: { value: new THREE.Color(0.74, 0.82, 0.92) },
  uFog: { value: new THREE.Vector4(0.00120, 0.0030, 0.00022, 0) },
  uNoise: { value: buildNoise() },
  uWind: { value: new THREE.Vector3(0.86, 0.5, 1) },
  uCloud: { value: 0.66 },
  uRise: { value: 0 },
  uClay: { value: 0 },
  uExposure: { value: 1 },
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
uniform vec4 uFog;
uniform sampler2D uNoise;
uniform vec3 uWind;
uniform float uCloud;
uniform float uRise;
uniform float uClay;
uniform float uDip;
uniform float uExposure;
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
  float a = ign(gl_FragCoord.xy) * 6.2831853;
  mat2 spin = mat2(cos(a), sin(a), -sin(a), cos(a));
  float lit = 0.0;
  float r = uShadowTexel * 1.7;
  lit += step(c.z - 0.0009, unpackRGBAToDepth(texture2D(uShadowMap, c.xy + spin * vec2(0.35, 0.0) * r)));
  lit += step(c.z - 0.0009, unpackRGBAToDepth(texture2D(uShadowMap, c.xy + spin * vec2(-0.55, 0.45) * r)));
  lit += step(c.z - 0.0009, unpackRGBAToDepth(texture2D(uShadowMap, c.xy + spin * vec2(0.1, -0.9) * r)));
  lit += step(c.z - 0.0009, unpackRGBAToDepth(texture2D(uShadowMap, c.xy + spin * vec2(0.8, 0.75) * r)));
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
  float shade = smoothstep(0.45, 0.62, c);
  return 1.0 - shade * uCloud;
}

vec3 airGlow(vec3 rd) {
  float s = max(dot(rd, uSun), 0.0);
  float s2 = max(dot(normalize(vec3(rd.x, 0.0, rd.z) + 1e-4), normalize(vec3(uSun.x, 0.0, uSun.z))), 0.0);
  return mix(uFogCol, uGlowCol, clamp(pow(s, 6.0) * 0.55 + pow(s2, 3.0) * 0.45, 0.0, 1.0));
}

vec3 breathe(vec3 c, vec3 world) {
  vec3 d = world - cameraPosition;
  float t = length(d);
  vec3 rd = d / max(t, 1e-4);
  float rise = t * rd.y * uFog.y;
  float x = abs(rise);
  float mean = x < 0.01 ? 1.0 - 0.5 * x : (1.0 - exp(-x)) / x;
  float base = max(cameraPosition.y, 0.0);
  float far = max(t - uFog.w, 0.0);
  float od = uFog.x * exp(-base * uFog.y - min(rise, 0.0)) * far * mean + uFog.z * far;
  float keep = exp(-min(od, 6.0));
  return mix(airGlow(rd), c, keep);
}

vec3 develop(vec3 c) {
  c = max(c * uExposure, 0.0);
  float l = max(max(c.r, c.g), c.b) * 0.6 + dot(c, vec3(0.2126, 0.7152, 0.0722)) * 0.4;
  float k = l < 0.55 ? l : 0.55 + 0.45 * (1.0 - exp(-(l - 0.55) / 0.45));
  c *= k / max(l, 1e-4);
  c = mix(c, vec3(k), smoothstep(0.86, 1.0, k) * 0.35);
  c = clamp(c, 0.0, 1.0);
  c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  return c + (ign(gl_FragCoord.xy) - 0.5) / 255.0;
}

vec3 light(vec3 albedo, vec3 n, float ao, float soft, float through) {
  albedo = mix(albedo, vec3(0.50, 0.49, 0.47), uClay);
  vec3 v = normalize(cameraPosition - vWorld);
  float shadow = castShadow(vWorld, n);
  float dark = gloom(vWorld);
  float sunny = max(cloudShade(vWorld), poolLight(vWorld)) * (1.0 - 0.86 * dark);
  ao *= 1.0 - 0.30 * dark;
  float ndl = dot(n, uSun);
  float wrap = clamp((ndl + soft) / ((1.0 + soft) * (1.0 + soft)), 0.0, 1.0);
  float direct = wrap * shadow * sunny;
  float up = n.y * 0.5 + 0.5;
  vec3 ambient = mix(uBounceCol * 0.62, uSkyCol, up) * ao;
  float back = pow(clamp(dot(v, -uSun) * 0.5 + 0.5, 0.0, 1.0), 3.0) * through * (0.35 + 0.65 * shadow) * sunny;
  float rim = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 4.0) * 0.16 * up * sunny;
  vec3 warm = uSunCol * (1.0 + poolLight(vWorld) * 0.34);
  vec3 c = albedo * (ambient + warm * direct);
  c += albedo * albedo * warm * back * 1.25;
  c += uSkyCol * albedo * rim;
  return c;
}

vec4 finish(vec3 c) { return vec4(develop(breathe(c, vWorld)), 1.0); }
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
