import * as THREE from 'three'
import book from './scans.json'
import { DRAWN, drawTrees } from './drawn'

export const SURFACES = ['turf', 'path', 'chalk', 'soil', 'shore'] as const
type Surface = (typeof SURFACES)[number]
export const TREES = book.trees.list

export const SHELF = () => (matchMedia('(pointer: coarse)').matches ? '/village/small/' : '/village/')

const picture = async (name: string, width: number) => {
  const answer = await fetch(`${SHELF()}${name}.webp`)
  if (!answer.ok) throw new Error(name)
  return createImageBitmap(await answer.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeWidth: width, resizeQuality: 'high' })
}

const sheet = (bitmap: ImageBitmap, colour: boolean) => {
  const texture = new THREE.Texture(bitmap)
  texture.flipY = false
  texture.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.anisotropy = 16
  texture.needsUpdate = true
  return texture
}

const blank = () => {
  const texture = new THREE.DataArrayTexture(new Uint8Array(SURFACES.length * 4).fill(128), 1, 1, SURFACES.length)
  texture.needsUpdate = true
  return texture
}

const pile = (size: number, colour: boolean) => {
  const texture = new THREE.DataArrayTexture(new Uint8Array(size * size * 4 * SURFACES.length), size, size, SURFACES.length)
  texture.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 16
  return texture
}

export type Scans = ReturnType<typeof createScans>

export const createScans = (renderer: THREE.WebGLRenderer, phone: boolean) => {
  const uniforms = {
    uStuff: { value: blank() as THREE.DataArrayTexture },
    uStuffN: { value: blank() as THREE.DataArrayTexture },
    uStuffMean: { value: SURFACES.map((name) => new THREE.Vector3(...book.surfaces[name as Surface].meanAlbedoLinear)) },
    uStuffSize: { value: SURFACES.map((name) => book.surfaces[name as Surface].sizeMetres) },
    uReal: { value: 0 },
  }
  const trees = { uTrees: { value: null as THREE.Texture | null }, uTreesN: { value: null as THREE.Texture | null }, uTreeMean: { value: TREES.map((tree) => new THREE.Vector3(...tree.meanAlbedoLinear)) } }
  const sprays = { uSprays: { value: null as THREE.Texture | null }, uSprayed: { value: 0 }, uSprayMean: { value: book.sprays.list.map((spray) => new THREE.Vector3(...spray.meanAlbedoLinear)) } }
  const held: THREE.Texture[] = []
  const ready = { trees: false, sprays: false, surfaces: false }
  let alive = true
  let started = false
  const pause = () => new Promise((resolve) => requestAnimationFrame(resolve))
  const keep = async (texture: THREE.Texture) => {
    await pause()
    if (alive) { renderer.initTexture(texture); held.push(texture) }
    return texture
  }

  const loadTrees = async () => {
    const width = phone ? 1536 : 3072
    const [colour, normal] = await Promise.all([picture('trees', width), picture('trees-n', width)])
    trees.uTrees.value = await keep(sheet(colour, true))
    trees.uTreesN.value = await keep(sheet(normal, false))
    ready.trees = alive
  }
  const loadSprays = async () => {
    sprays.uSprays.value = await keep(sheet(await picture('sprays', phone ? 1024 : 2048), true))
    ready.sprays = alive
  }
  const loadSurfaces = async () => {
    const size = phone ? 512 : 1024
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const context = canvas.getContext('2d', { willReadFrequently: true })!
    const stacks = [pile(size, true), pile(size, false)]
    const pictures = await Promise.all(SURFACES.flatMap((name) => [picture(`surface-${name}`, size), picture(`surface-${name}-n`, size)]))
    for (let index = 0; index < pictures.length; index += 1) {
      await pause()
      if (!alive) return
      context.drawImage(pictures[index], 0, 0, size, size)
      ;(stacks[index % 2].image.data as Uint8Array).set(context.getImageData(0, 0, size, size).data, Math.floor(index / 2) * size * size * 4)
      pictures[index].close()
    }
    for (const stack of stacks) { stack.needsUpdate = true; await keep(stack) }
    uniforms.uStuff.value = stacks[0]
    uniforms.uStuffN.value = stacks[1]
    ready.surfaces = alive
  }

  return {
    surfaces: uniforms,
    trees,
    sprays,
    ready,
    start: () => {
      if (started) return
      started = true
      if (DRAWN) {
        const sheet = drawTrees(TREES)
        trees.uTrees.value = sheet.colour
        trees.uTreesN.value = sheet.facing
        trees.uTreeMean.value.forEach((mean) => mean.copy(sheet.mean))
        held.push(sheet.colour, sheet.facing)
        Object.assign(ready, { trees: true, sprays: true, surfaces: true })
        return
      }
      void loadTrees().then(loadSurfaces).then(loadSprays).catch(() => undefined)
    },
    step: (dt: number) => {
      if (DRAWN) return
      if (ready.surfaces) uniforms.uReal.value = Math.min(1, uniforms.uReal.value + dt * 1.4)
      if (ready.sprays) sprays.uSprayed.value = 1
    },
    dispose: () => { alive = false; for (const texture of held) texture.dispose() },
  }
}

export const STUFF = `
uniform sampler2DArray uStuff;
uniform sampler2DArray uStuffN;
uniform vec3 uStuffMean[${SURFACES.length}];
uniform float uStuffSize[${SURFACES.length}];
uniform float uReal;
vec3 stuff(int kind, vec2 q, float chroma) {
  vec2 uv = q / uStuffSize[kind];
  vec3 a = texture(uStuff, vec3(uv, float(kind))).rgb;
  vec3 b = texture(uStuff, vec3(mat2(0.82, 0.57, -0.57, 0.82) * uv * 0.31 + 0.37, float(kind))).rgb;
  vec3 r = mix(a, b, 0.42) / uStuffMean[kind];
  r = mix(vec3(dot(r, vec3(0.3, 0.5, 0.2))), r, chroma);
  return mix(vec3(1.0), r, uReal);
}
vec3 relief(int kind, vec2 q) {
  vec3 t = texture(uStuffN, vec3(q / uStuffSize[kind], float(kind))).rgb;
  return vec3((t.rg * 2.0 - 1.0), t.b - 0.5) * uReal;
}
`
