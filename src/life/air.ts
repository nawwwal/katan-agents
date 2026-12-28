import { HIGH, WIDE } from '../painted/frame'

export const AIR = `
const vec2 SUN = vec2(56.0, 78.0);
float scatter(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.547); }
float swell(vec2 p) {
  vec2 cell = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(scatter(cell), scatter(cell + vec2(1, 0)), f.x), mix(scatter(cell + vec2(0, 1)), scatter(cell + vec2(1, 1)), f.x), f.y);
}
float dots(vec2 px, float tone, float soft) {
  vec2 cell = fract(mat2(0.866, 0.5, -0.5, 0.866) * px / 5.4) - 0.5;
  float want = sqrt(clamp(tone, 0.0, 1.0)) * 0.74;
  return smoothstep(want + soft, want - soft, length(cell)) * step(0.004, tone);
}
vec3 mistAt(vec2 px) { return mix(vec3(0.63, 0.47, 0.95), vec3(1.0, 0.60, 0.44), smoothstep(1120.0, 120.0, px.x + px.y * 0.3)); }
vec3 breathe(vec3 colour, vec2 px, float clock, float soft, float hold, float mood) {
  float far = smoothstep(610.0, 92.0, px.y);
  float reach = length((px - SUN) * vec2(1.0, 1.3));
  float glow = exp(-reach / 330.0) * smoothstep(34.0, 96.0, reach);
  float bank = smoothstep(0.42, 0.74, swell(vec2(px.x * 0.0036 - clock * 0.03, px.y * 0.013 + 2.0)));
  float thick = far * far * 0.25 + far * bank * 0.22;
  vec3 mist = mistAt(px);
  colour = mix(colour, mist, thick * hold);
  colour = mix(colour, min(vec3(1.0), mist * 1.12 + 0.04), dots(px, (thick - 0.15) * 1.25, soft) * 0.26 * hold);
  vec2 ray = px - SUN;
  float turn = atan(ray.y, ray.x);
  float shaft = swell(vec2(turn * 9.0 + clock * 0.045, clock * 0.05));
  float beam = smoothstep(0.53, 0.58, shaft) * exp(-reach / 620.0) * smoothstep(40.0, 190.0, reach);
  colour += beam * vec3(0.30, 0.17, 0.05) * hold * (1.0 - 0.7 * mood);
  colour = mix(colour, vec3(1.0, 0.80, 0.50), glow * 0.30 * hold * (1.0 - 0.6 * mood));
  colour = mix(colour, vec3(1.0, 0.90, 0.60), dots(px + 2.7, (glow - 0.12) * 0.9 + beam * 0.12, soft) * 0.30 * hold * (1.0 - 0.8 * mood));
  float under = smoothstep(500.0, 860.0, px.y) * smoothstep(200.0, 1400.0, px.x);
  colour *= mix(vec3(1.0), vec3(0.62, 0.55, 0.88), under * 0.62 * hold);
  vec3 dusk = colour * vec3(0.60, 0.44, 0.92) + vec3(0.05, 0.0, 0.11);
  return mix(colour, dusk, mood * 0.72 * hold);
}`

const smooth = (from: number, to: number, t: number) => { const u = Math.max(0, Math.min(1, (t - from) / (to - from))); return u * u * (3 - 2 * u) }

export const veilOf = () => {
  const [wide, high] = [48, 64]
  const sheet = document.createElement('canvas')
  sheet.width = wide
  sheet.height = high
  const on = sheet.getContext('2d')!
  const page = on.createImageData(wide, high)
  for (let j = 0; j < high; j += 1) for (let i = 0; i < wide; i += 1) {
    const [x, y] = [((i + 0.5) / wide) * WIDE, ((j + 0.5) / high) * HIGH]
    const far = smooth(610, 92, y)
    const warm = smooth(1120, 120, x + y * 0.3)
    page.data.set([[0.63, 1], [0.47, 0.6], [0.95, 0.44]].map(([a, b]) => (a + (b - a) * warm) * 255), (j * wide + i) * 4)
    page.data[(j * wide + i) * 4 + 3] = (far * far * 0.3 + far * 0.08) * 0.8 * 255
  }
  on.putImageData(page, 0, 0)
  return sheet
}
