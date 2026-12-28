import * as THREE from 'three'

const asked = new URLSearchParams(typeof location === 'undefined' ? '' : location.search)
const dial = (name: string, usual: number) => (asked.has(name) ? Math.min(3, Math.max(0, Number(asked.get(name)) || 0)) : usual)

export const DRAWN = !asked.has('painted')
export const LINE = dial('ink', 0.3)
export const SLIP = dial('slip', 0.2)
export const DOTS = dial('dots', 0)
export const LOUD = dial('sky', 0) > 0

export const FLAG = `#define DRAWN ${DRAWN ? 1 : 0}\n#define LOUD ${DRAWN && LOUD ? 1 : 0}\n#define DOTS ${DOTS.toFixed(3)}`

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
vec3 drawnLight(vec3 albedo, vec3 n, float ao, float soft, float through, float shadow, float sunny) {
  vec3 hue = flatten(albedo, 7.0);
  float leafy = smoothstep(1.12, 1.6, albedo.g / max(albedo.r, 0.004)) * step(albedo.b, albedo.g);
  hue *= mix(vec3(1.0), vec3(1.10, 1.75, 0.90), leafy * (1.0 - 0.35 * uRise));
  float ndl = dot(n, uSun);
  float wrap = (ndl + soft + through * 0.12) / (1.0 + soft);
  float lit = cutAt(0.13, wrap) * cutAt(0.5, shadow) * cutAt(0.24, ao);
  float full = cutAt(0.33, wrap);
  float open = mix(0.62, 1.0, cutAt(0.74, sunny));
  float nook = mix(0.68, 1.0, cutAt(0.58, ao));
  vec3 warm = vec3(3.10, 2.20, 1.36);
  vec3 sunlit = hue * warm * mix(0.66, 1.0, full) * open;
  vec3 shade = hue * mix(vec3(0.50, 0.37, 0.92), vec3(0.42, 0.74, 1.50), leafy) * mix(0.82, 1.0, cutAt(0.62, n.y * 0.5 + 0.5)) + vec3(0.020, 0.010, 0.052);
  if (DOTS > 0.0) {
    float mark = mix(dots(gl_FragCoord.xy, 0.27), hatch(gl_FragCoord.xy, 0.15), cutAt(-0.10, -ndl - 0.30));
    shade *= 1.0 - (1.0 - gPlain) * mix(0.30, 0.10, uRise) * min(DOTS, 2.0) * mark;
  }
  return mix(shade, sunlit, lit) * nook;
}
`

export const DRAWN_SKY = `
vec3 printSky(vec3 rd, float h, float turn, vec2 screen) {
  vec3 low = normalize(vec3(-0.545, 0.115, -0.838));
  float s = max(dot(rd, low), 0.0);
  float streak = texture2D(uNoise, vec2(turn * 0.42 + h * 0.9, h * 3.1 - turn * 0.22)).r - 0.5;
  float finer = texture2D(uNoise, vec2(turn * 1.1 + h * 1.6, h * 9.0 - turn * 0.5)).g - 0.5;
  float x = h * 6.6 + (streak * 2.6 + finer * 0.9) * smoothstep(0.02, 0.22, h) - pow(s, 3.0) * 1.4 + 0.35;
  x = clamp(x, 0.0, 4.999);
  vec3 band[6];
  band[0] = vec3(1.000, 0.480, 0.055);
  band[1] = vec3(0.980, 0.200, 0.085);
  band[2] = vec3(0.900, 0.070, 0.170);
  band[3] = vec3(0.480, 0.048, 0.330);
  band[4] = vec3(0.150, 0.045, 0.330);
  band[5] = vec3(0.060, 0.030, 0.230);
  int at = int(floor(x));
  float part = fract(x);
  float grow = smoothstep(0.52, 1.0, part);
  float on = grow <= 0.001 ? 0.0 : dots(screen, grow * 0.72);
  vec3 c = mix(band[at], band[at + 1], on);
  float ray = step(0.62, texture2D(uNoise, vec2(atan(rd.y - low.y, turn - atan(low.x, -low.z)) * 0.9, 0.3)).g) * smoothstep(0.80, 0.97, s);
  c = mix(c, vec3(1.0, 0.62, 0.10), ray * 0.55);
  c = mix(c, vec3(1.0, 0.66, 0.12), cutAt(0.9945, s));
  c = mix(c, vec3(1.0, 0.97, 0.86), cutAt(0.9986, s));
  return c;
}
vec3 printCloud(float lit) {
  vec3 c = mix(vec3(0.560, 0.060, 0.300), vec3(0.960, 0.160, 0.170), cutAt(0.36, lit));
  return mix(c, vec3(1.000, 0.480, 0.130), cutAt(0.70, lit));
}
`
