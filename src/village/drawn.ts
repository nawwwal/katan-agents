import * as THREE from 'three'

const asked = new URLSearchParams(typeof location === 'undefined' ? '' : location.search)
const dial = (name: string, usual: number) => (asked.has(name) ? Math.min(3, Math.max(0, Number(asked.get(name)) || 0)) : usual)

export const DRAWN = !asked.has('painted')
export const LINE = dial('ink', 0)
export const SLIP = dial('slip', 0.28)
export const DOTS = dial('dots', 0)

export const FLAG = `#define DRAWN ${DRAWN ? 1 : 0}\n#define LOUD ${DRAWN ? 1 : 0}\n#define DOTS ${DOTS.toFixed(3)}`

const CELL = 256
const SHEET = CELL * 8
const GREY = 0.25

const dice = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}

export const drawTrees = (list: readonly { cellHeight: number; plantHeight: number }[]) => {
  const sheet = () => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = SHEET
    return canvas.getContext('2d', { willReadFrequently: true })!
  }
  const colour = sheet()
  const facing = sheet()
  facing.fillStyle = 'rgb(128,128,210)'
  facing.fillRect(0, 0, SHEET, SHEET)
  for (let row = 0; row < 6; row += 1) for (let turn = 0; turn < 8; turn += 1) {
    const random = dice(row * 97 + (turn % 4) * 31 + 7)
    const base = (row + 0.955) * CELL
    const middle = (turn + 0.5) * CELL
    const tall = (list[row].plantHeight / list[row].cellHeight) * CELL * 0.93
    const fir = row > 2
    for (const context of [colour, facing]) {
      context.save()
      context.beginPath()
      context.rect(turn * CELL + 2, row * CELL + 2, CELL - 4, CELL - 4)
      context.clip()
    }
    colour.fillStyle = 'rgb(74,66,70)'
    colour.beginPath()
    colour.moveTo(middle - tall * 0.028, base)
    colour.lineTo(middle - tall * 0.012, base - tall * 0.62)
    colour.lineTo(middle + tall * 0.012, base - tall * 0.62)
    colour.lineTo(middle + tall * 0.028, base)
    colour.fill()
    const dab = (x: number, y: number, long: number, wide: number, angle: number, nx: number, ny: number, tone: number) => {
      const grey = Math.round(78 + tone * 96)
      colour.fillStyle = `rgb(${grey},${grey},${grey})`
      facing.fillStyle = `rgb(${Math.round(128 + nx * 116)},${Math.round(128 + ny * 116)},${Math.round(130 + tone * 125)})`
      for (const context of [colour, facing]) {
        context.beginPath()
        context.ellipse(x, y, long, wide, angle, 0, Math.PI * 2)
        context.fill()
      }
    }
    if (fir) {
      const tiers = 13
      for (let tier = 0; tier < tiers; tier += 1) {
        const up = 0.12 + (tier / tiers) * 0.86
        const reach = tall * 0.25 * Math.pow(1 - up * 0.97, 0.78) * (0.86 + random() * 0.28) * (row === 5 ? 1.25 : 1)
        const y = base - tall * up
        for (let index = 0; index < 34; index += 1) {
          const side = random() * 2 - 1
          const x = middle + side * reach
          const drop = Math.abs(side) * tall * 0.055 + random() * tall * 0.035
          dab(x, y + drop, 9 + random() * 5, 2.6 + random() * 1.5, Math.PI / 2 - side * 0.85 + (random() - 0.5) * 0.4, side * 0.85, 0.35 - drop / (tall * 0.10), Math.min(1, Math.max(0, 0.75 - (drop / (tall * 0.09)) * 0.7 + (random() - 0.5) * 0.35)))
        }
      }
    } else {
      const clumps = Array.from({ length: 15 }, () => {
        const angle = random() * Math.PI * 2
        const far = Math.sqrt(random())
        return { x: Math.cos(angle) * far * tall * 0.27, y: tall * 0.64 + Math.sin(angle) * far * tall * 0.23, r: tall * (0.085 + random() * 0.055) }
      }).sort((left, right) => right.y - left.y)
      for (const clump of clumps) for (let index = 0; index < 46; index += 1) {
        const angle = random() * Math.PI * 2
        const far = Math.sqrt(random())
        const nx = Math.cos(angle) * far
        const ny = Math.sin(angle) * far
        dab(middle + clump.x + nx * clump.r, base - clump.y - ny * clump.r, 6 + random() * 3.5, 3.4 + random() * 1.6, angle + (random() - 0.5), nx * 0.7 + (clump.x / tall) * 1.2, ny * 0.8, Math.min(1, Math.max(0, 0.45 + ny * 0.5 + (random() - 0.5) * 0.3)))
      }
    }
    colour.restore()
    facing.restore()
  }
  const finish = (context: CanvasRenderingContext2D, space: THREE.ColorSpace) => {
    const { data } = context.getImageData(0, 0, SHEET, SHEET)
    for (let at = 0; at < data.length; at += 4) if (data[at + 3] < 8) data[at] = data[at + 1] = data[at + 2] = 118
    const texture = new THREE.DataTexture(new Uint8Array(data.buffer), SHEET, SHEET, THREE.RGBAFormat)
    texture.colorSpace = space
    texture.magFilter = THREE.LinearFilter
    texture.minFilter = THREE.LinearMipmapLinearFilter
    texture.generateMipmaps = true
    texture.anisotropy = 4
    texture.needsUpdate = true
    return texture
  }
  return { colour: finish(colour, THREE.SRGBColorSpace), facing: finish(facing, THREE.NoColorSpace), mean: new THREE.Vector3(GREY, GREY, GREY) }
}

export const swatch = (tone: readonly number[], normal: boolean) => {
  const bytes = normal ? [128, 128, 255] : tone.map((part) => Math.round(Math.pow(part, 1 / 2.2) * 255))
  const texture = new THREE.DataTexture(new Uint8Array([...bytes, 255]), 1, 1)
  texture.needsUpdate = true
  return texture
}

export const DRAW_LIGHT = `
uniform float uLine;
uniform float uDot;
float gPlain = 0.0;
float cutAt(float edge, float x) { float w = clamp(fwidth(x), 0.0015, 0.5) * 0.75; return smoothstep(edge - w, edge + w, x); }
vec3 flatten(vec3 a, float steps) {
  float l = max(dot(a, vec3(0.2126, 0.7152, 0.0722)), 1e-4);
  float k = pow(l, 0.4545) * steps;
  float w = clamp(fwidth(k), 0.02, 1.0) * 0.5;
  float s = floor(k) + smoothstep(0.5 - w, 0.5 + w, fract(k));
  return a * pow(max(s, 0.6) / steps, 2.2) / l;
}
float dots(vec2 p, float size) {
  vec2 g = mat2(0.906, 0.423, -0.423, 0.906) * p / uDot;
  float w = 0.7 / uDot;
  return 1.0 - smoothstep(size - w, size + w, length(fract(g) - 0.5));
}
float hatch(vec2 p, float size) {
  float w = 0.7 / uDot;
  return 1.0 - smoothstep(size - w, size + w, abs(fract((p.x * 0.80 + p.y * 0.60) / (uDot * 1.25)) - 0.5));
}
vec3 brushed(vec3 world) {
  vec2 along = normalize(uSun.xz);
  vec2 q = vec2(dot(world.xz, along), dot(world.xz, vec2(-along.y, along.x)));
  float size = mix(1.0, 7.0, uRise);
  float comb = texture2D(uNoise, vec2(q.x * 0.035, q.y * 0.85) / size).g + texture2D(uNoise, vec2(q.x * 0.09 + 0.3, q.y * 0.27) / size).r - 1.0;
  return vec3(along.x, 0.0, along.y) * comb * 1.5 * size;
}
vec3 drawnLight(vec3 albedo, vec3 n, float ao, float soft, float through, float shadow, float sunny) {
  vec3 hue = flatten(albedo, 6.0);
  float l = dot(hue, vec3(0.2126, 0.7152, 0.0722));
  float leafy = smoothstep(1.12, 1.6, albedo.g / max(albedo.r, 0.004)) * step(albedo.b, albedo.g);
  float wrap = (dot(n, uSun) + soft + through * 0.12) / (1.0 + soft);
  float lit = cutAt(0.13, wrap) * cutAt(0.5, shadow) * cutAt(0.24, ao) * cutAt(0.70, sunny + 0.02);
  float full = cutAt(0.33, wrap) * cutAt(0.50, ao);
  hue = mix(hue, hue * vec3(1.42, 1.12, 0.52), leafy);
  vec3 sunlit = hue * mix(vec3(3.10, 1.38, 0.72), vec3(3.05, 2.46, 1.62), full);
  vec3 violet = mix(vec3(0.250, 0.085, 1.02), vec3(0.060, 0.090, 0.80), 1.0 - cutAt(0.56, ao));
  vec3 cool = mix(violet, mix(vec3(0.030, 0.330, 0.520), vec3(0.090, 0.090, 0.560), cutAt(0.50, -n.y * 0.5 + 0.5)), leafy);
  float strong = (1.0 - leafy) * smoothstep(0.55, 0.92, 1.0 - min(hue.r, min(hue.g, hue.b)) / max(max(hue.r, max(hue.g, hue.b)), 1e-4));
  vec3 shade = cool * pow(l, 0.62) * 0.92 + hue * vec3(0.34, 0.14, 0.26);
  shade = mix(shade, hue * vec3(0.92, 0.42, 0.90) + cool * pow(l, 0.62) * 0.26, strong * 0.85) + vec3(0.010, 0.004, 0.040);
  if (DOTS > 0.0) shade *= 1.0 - (1.0 - gPlain) * mix(0.30, 0.10, uRise) * min(DOTS, 2.0) * dots(gl_FragCoord.xy, 0.27);
  shade = mix(shade, mix(shade, hue * vec3(1.05, 0.92, 1.25), 0.72), gPlain);
  return mix(shade, sunlit, lit);
}
`

export const LOW_SUN = 'vec3(-0.4400, 0.0920, -0.8930)'

export const DRAWN_SKY = `
float slash(float a) { return fract(a) - 0.5; }
vec3 printSky(vec3 rd, float h, float turn) {
  float s = dot(rd, normalize(${LOW_SUN}));
  float t = turn / 6.2831853;
  float dry = texture2D(uNoise, vec2(t * 3.0 + h * 0.9, h * 21.0 - t * 22.0)).g - 0.5;
  float rag = texture2D(uNoise, vec2(t * 2.0 + h * 0.4, h * 7.0 - t * 9.0 + 0.4)).r - 0.5;
  float brush = (dry * 0.55 + rag * 0.45) * smoothstep(0.0, 0.06, h);
  float x = h * 6.4 + 0.75;
  x += 1.75 * slash(t * 7.0 - h * 2.9 + 0.62 + brush * 0.16);
  x += 1.15 * slash(t * -5.0 - h * 4.6 + 0.20 + brush * 0.22);
  x += 0.80 * slash(t * 16.0 - h * 1.7 + 0.35);
  x -= pow(max(s, 0.0), 14.0) * 2.4;
  x = clamp(x + brush * 0.5, 0.0, 6.99);
  vec3 plane[7];
  plane[0] = vec3(1.000, 0.500, 0.085);
  plane[1] = vec3(1.000, 0.255, 0.030);
  plane[2] = vec3(0.930, 0.075, 0.120);
  plane[3] = vec3(1.000, 0.240, 0.150);
  plane[4] = vec3(0.700, 0.035, 0.250);
  plane[5] = vec3(0.280, 0.045, 0.420);
  plane[6] = vec3(0.130, 0.050, 0.420);
  int at = int(floor(x));
  vec3 c = plane[at];
  if (at < 6) c = mix(c, plane[at + 1], smoothstep(1.0 - clamp(fwidth(x), 0.0, 0.5), 1.0, fract(x)) * 0.5);
  if (at > 4) {
    vec2 g = mat2(0.906, 0.423, -0.423, 0.906) * vec2(turn, h) * 150.0;
    float w = fwidth(g.x) + 0.02;
    c = mix(c, vec3(0.900, 0.110, 0.330), (1.0 - smoothstep(0.24 - w, 0.24 + w, length(fract(g) - 0.5))) * 0.55 * smoothstep(0.5, 0.1, w));
  }
  return mix(c, vec3(1.0, 0.870, 0.560), smoothstep(0.99900, 0.99906, s));
}
`
