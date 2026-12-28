import * as THREE from 'three'
import { paint, type Air } from './light'
import { NUMERALS } from './numerals'

export const RATE_CELL: Record<string, number> = { any: 0, brick: 1, lumber: 2, ore: 3, grain: 4, wool: 5 }

const CELL = 256
const COLUMNS = 6

const drawGoods = (context: CanvasRenderingContext2D, kind: string) => {
  const oval = (x: number, y: number, rx: number, ry: number, turn = 0) => { context.beginPath(); context.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2); context.fill() }
  if (kind === 'brick') {
    context.fillStyle = '#a8412c'
    for (const [x, y] of [[-46, 6], [2, 6], [-22, -22]]) context.fillRect(x, y, 44, 24)
  } else if (kind === 'lumber') {
    context.fillStyle = '#6d4526'
    for (const [x, y] of [[-26, 16], [26, 16], [0, -26]]) oval(x, y, 25, 25)
    context.fillStyle = '#dcb27c'
    for (const [x, y] of [[-26, 16], [26, 16], [0, -26]]) oval(x, y, 18, 18)
  } else if (kind === 'ore') {
    context.fillStyle = '#5d6f86'
    context.beginPath(); context.moveTo(-46, 32); context.lineTo(-30, -12); context.lineTo(2, -36); context.lineTo(34, -16); context.lineTo(48, 32); context.fill()
    context.fillStyle = '#8ea1b8'
    context.beginPath(); context.moveTo(-30, -12); context.lineTo(2, -36); context.lineTo(6, 4); context.lineTo(-14, 32); context.fill()
  } else if (kind === 'grain') {
    context.fillStyle = '#d99a1c'
    for (let ear = -2; ear <= 2; ear += 1) for (let seed = 0; seed < 4; seed += 1) oval(ear * 17 + ear * seed * 2.6, 4 - seed * 14, 7, 11, ear * 0.18)
    context.strokeStyle = '#d99a1c'; context.lineWidth = 6
    for (let ear = -2; ear <= 2; ear += 1) { context.beginPath(); context.moveTo(ear * 17, 6); context.lineTo(ear * 5, 40); context.stroke() }
  } else if (kind === 'wool') {
    context.fillStyle = '#7f8c93'
    for (const [x, y, r] of [[-26, 4, 24], [4, -12, 28], [30, 6, 22], [2, 14, 26]]) oval(x, y, r, r)
    context.fillStyle = '#f7f4ea'
    for (const [x, y, r] of [[-26, 2, 19], [4, -14, 23], [30, 4, 17], [2, 12, 21]]) oval(x, y, r, r)
  }
}

const buildAtlas = () => {
  const canvas = document.createElement('canvas')
  canvas.width = CELL * COLUMNS
  canvas.height = CELL * 3
  const context = canvas.getContext('2d')!
  const cell = (index: number, body: () => void) => {
    context.save()
    context.translate((index % COLUMNS) * CELL, Math.floor(index / COLUMNS) * CELL)
    context.beginPath(); context.rect(0, 0, CELL, CELL); context.clip()
    body()
    context.restore()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.flipY = false
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  const draw = () => {
    context.clearRect(0, 0, canvas.width, canvas.height)
    Object.entries(RATE_CELL).forEach(([kind, index]) => cell(index, () => {
      context.textAlign = 'center'
      context.fillStyle = '#22424d'
      if (kind === 'any') {
        context.font = '800 176px Besley, Georgia, serif'
        context.fillText('3', CELL / 2, 164)
        context.font = '800 66px Besley, Georgia, serif'
        context.fillText('for 1', CELL / 2, 236, 244)
      } else {
        context.font = '800 146px Besley, Georgia, serif'
        context.fillText('2', CELL / 2, 182)
        context.font = '800 66px Besley, Georgia, serif'
        context.fillText('for 1', CELL / 2, 244, 244)
        context.save(); context.translate(CELL / 2, 40); context.scale(1.12, 1.12); drawGoods(context, kind); context.restore()
      }
    }))
    for (const [value, glyph] of Object.entries(NUMERALS)) cell(4 + Number(value), () => {
      context.fillStyle = '#23483c'
      context.beginPath(); context.roundRect(6, 28, CELL - 12, 200, 30); context.fill()
      context.strokeStyle = '#f5f2e8'
      context.lineWidth = 6
      context.beginPath(); context.roundRect(18, 40, CELL - 36, 176, 22); context.stroke()
      const count = 6 - Math.abs(7 - Number(value))
      context.fillStyle = '#f5f2e8'
      for (let index = 0; index < count; index += 1) { context.beginPath(); context.arc(CELL / 2 + (index - (count - 1) / 2) * 20, 196, 6.4, 0, Math.PI * 2); context.fill() }
      context.translate(CELL / 2, CELL / 2 - 13)
      const fit = Math.min(0.122, 164 / glyph.wide)
      context.scale(fit, fit)
      context.fillStyle = '#f5f2e8'
      context.fill(new Path2D(glyph.path))
    })
    cell(17, () => { context.fillStyle = '#f3efe4'; context.fillRect(CELL / 2 - 9, 0, 18, CELL) })
    texture.needsUpdate = true
  }
  draw()
  document.fonts?.load('800 60px Besley').then(draw, () => undefined)
  return texture
}

const SIGN_VERTEX = `
attribute vec4 aSpot;
attribute vec4 aSign;
attribute vec4 aShift;
varying vec2 vUv;
varying float vSail;
varying float vFlat;
varying vec2 vFace;
uniform float uBar;
uniform float uFloor;
void main() {
  float cell = floor(aSign.z + 0.5);
  vUv = (vec2(mod(cell, 6.0), floor(cell / 6.0)) + vec2(uv.x, 1.0 - uv.y)) / vec2(6.0, 3.0);
  vSail = step(cell, 5.5);
  vec3 p = vec3(position.x * aSign.x, position.y * aSign.y, 0.0) + aShift.xyz;
  if (vSail > 0.5) {
    float roll = sin(uTime * 0.7 + aShift.w * 6.0) * 0.045;
    p.y += sin(uTime * 0.9 + aShift.w * 6.0) * 0.12;
    p.yz = vec2(p.y * cos(roll) - p.z * sin(roll), p.y * sin(roll) + p.z * cos(roll));
  }
  p *= 1.0 + uRise * max(aSign.w, 0.0);
  float turn = aSpot.w;
  if (aSign.w < 0.0) {
    vec2 to = cameraPosition.xz - aSpot.xz;
    float away = length(cameraPosition - aSpot.xyz);
    turn = atan(to.x, to.y);
    float grow = clamp(away * 0.0135, 0.8, 4.6) * (1.0 - smoothstep(0.34, 0.80, uRise)) * smoothstep(26.0, 50.0, away);
    p = vec3(position.x * aSign.x * grow, (position.y * aSign.y + aShift.y) * mix(1.0, grow, step(cell, 16.5)) , 0.0);
    if (cell < 16.5) p.y = aShift.y + position.y * aSign.y * grow + aSign.y * grow * 0.36;
    p.y = p.y * step(0.01, grow);
    float crownTop = cell < 16.5 ? aShift.y + aSign.y * grow * 0.90 : aSign.y + 3.6 * grow * 0.90;
    vec4 foot = projectionMatrix * viewMatrix * vec4(aSpot.xyz, 1.0);
    vec4 crown = projectionMatrix * viewMatrix * vec4(aSpot.xyz + vec3(0.0, crownTop, 0.0), 1.0);
    float footY = foot.y / foot.w;
    float crownY = crown.y / crown.w;
    float keep = clamp((uBar - footY) / max(crownY - footY, 0.0001), 0.0, 1.0);
    if (cell < 16.5) p.y -= crownTop * (1.0 - keep);
    else p.y *= keep;
    float edge = abs(crown.x / crown.w) + aSign.x * grow * 0.62 * projectionMatrix[0][0] / crown.w;
    vec4 sill = projectionMatrix * viewMatrix * vec4(aSpot.xyz + vec3(0.0, (crownTop - 3.6 * grow) * keep, 0.0), 1.0);
    p *= step(0.42, keep) * step(edge, 0.985) * step(uFloor, sill.y / sill.w);
  }
  float c = cos(turn), s = sin(turn);
  vWorld = aSpot.xyz + vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
  vNormalW = vec3(s, 0.12, c);
  vFlat = vSail * smoothstep(0.54, 0.62, normalize(cameraPosition - aSpot.xyz).y) * smoothstep(440.0, 560.0, cameraPosition.y);
  vFace = position.xy * 2.0;
  if (vFlat > 0.0) {
    float swell = (1.0 + uRise * aSign.w) * 1.6;
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 facing = aSpot.xyz + normalize(cameraPosition - aSpot.xyz) * 64.0 + right * position.x * aSign.x * swell + up * (position.y + 0.42) * aSign.y * swell * 0.94;
    vWorld = mix(vWorld, facing, vFlat);
    vNormalW = mix(vNormalW, vec3(0.0, 1.0, 0.0), vFlat);
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`

const SIGN_FRAGMENT = `
uniform sampler2D uSigns;
varying vec2 vUv;
varying float vSail;
varying float vFlat;
varying vec2 vFace;
void main() {
  vec4 ink = texture2D(uSigns, vUv);
  if (vFlat > 0.5) {
    vec2 corner = max(abs(vFace) - 0.80, 0.0);
    if (length(corner) > 0.19) discard;
    ink = vec4(mix(vec3(0.94, 0.92, 0.85), ink.rgb, ink.a), 1.0);
  }
  if (ink.a < 0.4) discard;
  gl_FragColor = finish(light(ink.rgb * (vSail > 0.5 ? 0.8 : 1.0), normalize(vNormalW), 1.0, 0.5, vSail * 0.4));
}`

export type Sign = { x: number; y: number; z: number; yaw: number; width: number; height: number; cell: number; swell: number; shift: [number, number, number]; seed: number }

export const createSigns = (air: Air, capacity = 320) => {
  const atlas = buildAtlas()
  const bar = { value: 2 }
  const floor = { value: -2 }
  const { surface, depth } = paint({ air, vertex: SIGN_VERTEX, fragment: SIGN_FRAGMENT, uniforms: { uSigns: { value: atlas }, uBar: bar, uFloor: floor }, side: THREE.DoubleSide })
  depth.dispose()
  const source = new THREE.PlaneGeometry(1, 1)
  const geometry = new THREE.InstancedBufferGeometry()
  for (const name of Object.keys(source.attributes)) geometry.setAttribute(name, source.attributes[name])
  geometry.setIndex(source.index)
  const attribute = () => new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage)
  const spot = attribute()
  const sign = attribute()
  const shift = attribute()
  geometry.setAttribute('aSpot', spot)
  geometry.setAttribute('aSign', sign)
  geometry.setAttribute('aShift', shift)
  geometry.instanceCount = 0
  const mesh = new THREE.Mesh(geometry, surface)
  mesh.frustumCulled = false
  return {
    mesh,
    between: (low: number, high: number) => { floor.value = low; bar.value = high },
    fill: (signs: Sign[]) => {
      const count = Math.min(capacity, signs.length)
      for (let index = 0; index < count; index += 1) {
        const item = signs[index]
        spot.setXYZW(index, item.x, item.y, item.z, item.yaw)
        sign.setXYZW(index, item.width, item.height, item.cell, item.swell)
        shift.setXYZW(index, ...item.shift, item.seed)
      }
      geometry.instanceCount = count
      spot.needsUpdate = sign.needsUpdate = shift.needsUpdate = true
    },
    dispose: () => { geometry.dispose(); source.dispose(); surface.dispose(); atlas.dispose() },
  }
}
