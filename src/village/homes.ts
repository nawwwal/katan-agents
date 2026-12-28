import * as THREE from 'three'
import type { GameDisplayState, PlayerColor } from '../game/types'
import { edgePoints, lanePoint, seeded, vertexPoint, type Land } from './land'
import { paint, type Air } from './light'
import { barn, church, hall, longCottage, smallCottage } from './masonry'

export type HomeKind = 'long' | 'small' | 'barn' | 'hall' | 'church'

export type Home = {
  kind: HomeKind
  vertexId: string
  playerId: string
  color: PlayerColor
  x: number
  y: number
  z: number
  yaw: number
  scale: number
  seed: number
  pivot: { x: number; z: number }
}

export const FOOTPRINT: Record<HomeKind, { length: number; width: number }> = {
  long: { length: 11.6, width: 6 },
  small: { length: 8.6, width: 5.2 },
  barn: { length: 10.5, width: 5.4 },
  hall: { length: 17, width: 7.8 },
  church: { length: 5, width: 5 },
}

export const WASH: Record<PlayerColor, [number, number, number]> = {
  coral: [0.78, 0.235, 0.165],
  blue: [0.130, 0.350, 0.720],
  amber: [0.860, 0.510, 0.105],
  ivory: [0.88, 0.875, 0.84],
}

export const TRIM: Record<PlayerColor, [number, number, number]> = {
  coral: [0.90, 0.88, 0.84],
  blue: [0.90, 0.91, 0.92],
  amber: [0.90, 0.88, 0.82],
  ivory: [0.10, 0.17, 0.20],
}

export type HeightAt = (x: number, z: number) => number

const facing = (dx: number, dz: number) => Math.atan2(dx, dz)

export const settle = (land: Land, heightAt: HeightAt, game: Pick<GameDisplayState, 'buildings' | 'players'>): Home[] => {
  const homes: Home[] = []
  for (const [vertexId, building] of Object.entries(game.buildings)) {
    const color = game.players.find((player) => player.id === building.playerId)?.color ?? 'ivory'
    const pivot = vertexPoint(land.board, vertexId)
    const random = seeded(`homes-${vertexId}`)
    const city = building.type === 'city'
    const put = (kind: HomeKind, x: number, z: number, yaw: number) => {
      const print = FOOTPRINT[kind]
      const corners = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => {
        const lx = (sx * print.length) / 2
        const lz = (sz * print.width) / 2
        return heightAt(x + lx * Math.cos(yaw) + lz * Math.sin(yaw), z - lx * Math.sin(yaw) + lz * Math.cos(yaw))
      }))
      const low = Math.min(...corners)
      const high = Math.max(...corners)
      if (low < 11 || high - low > 3.6) return false
      if (homes.some((home) => Math.hypot(home.x - x, home.z - z) < (FOOTPRINT[home.kind].length + print.length) * 0.44)) return false
      homes.push({ kind, vertexId, playerId: building.playerId, color, x, z, y: Math.max(low + 0.25, high - 1.3), yaw, scale: 0.96 + random() * 0.12, seed: random(), pivot })
      return true
    }
    const lanes = land.board.vertices[vertexId].edges.map((edgeId) => {
      const { a, x, z, length } = edgePoints(land.board, edgeId)
      const forward = Math.hypot(a.x - pivot.x, a.z - pivot.z) < 1
      const dx = ((x - pivot.x) * 2) / length
      const dz = ((z - pivot.z) * 2) / length
      return { edgeId, forward, angle: Math.atan2(dz, dx) }
    })
    const limit = city ? 8 : 5
    let count = 0
    const order = lanes.flatMap((lane) => [-1, 1].map((side) => ({ lane, side }))).sort(() => random() - 0.5)
    const line = (along: number, setback: number, kinds: HomeKind[]) => {
      for (const { lane, side } of order) {
        if (count >= limit) return
        const reach = along + (random() - 0.5) * 2.6
        const t = reach / 72
        const spot = lanePoint(land.board, lane.edgeId, lane.forward ? t : 1 - t)
        const nx = -Math.sin(lane.angle) * side
        const nz = Math.cos(lane.angle) * side
        const kind = kinds[Math.floor(random() * kinds.length)]
        const back = setback + FOOTPRINT[kind].width / 2 + random() * 1.1
        const x = spot.x + nx * back
        const z = spot.z + nz * back
        if (put(kind, x, z, facing(-nx, -nz) + (random() - 0.5) * 0.22)) count += 1
      }
    }
    if (city) {
      const angles = lanes.map((lane) => lane.angle).sort((left, right) => left - right)
      const gaps = angles.map((angle, index) => {
        const next = index + 1 < angles.length ? angles[index + 1] : angles[0] + Math.PI * 2
        return angle + (next - angle) / 2
      }).sort((left, right) => Math.sin(left) - Math.sin(right))
      for (const angle of gaps) if (put('hall', pivot.x + Math.cos(angle) * 14.5, pivot.z + Math.sin(angle) * 14.5, facing(-Math.cos(angle), -Math.sin(angle)))) break
      for (const angle of [...gaps].reverse()) if (put('church', pivot.x + Math.cos(angle) * 8, pivot.z + Math.sin(angle) * 8, facing(-Math.cos(angle), -Math.sin(angle)))) break
      line(16, 4.6, ['long', 'small'])
      line(29, 4.8, ['small', 'long', 'barn'])
    } else {
      line(12.5, 4.0, ['long', 'long', 'small'])
      line(24, 4.4, ['barn', 'small', 'long'])
    }
  }
  return homes
}

const HOME_VERTEX = `
attribute float aPart;
attribute vec2 aCoord;
attribute float aShade;
attribute vec4 aSpot;
attribute vec4 aHome;
attribute vec3 aWash;
attribute vec3 aTrim;
attribute float aBorn;
varying vec3 vLocal;
varying vec2 vCoord;
varying float vPart;
varying float vAo;
varying float vSeed;
varying vec3 vWash;
varying vec3 vTrim;
varying float vRaise;
void main() {
  float c = cos(aSpot.w), s = sin(aSpot.w);
  float size = aHome.z * (1.0 + uRise * 1.0);
  vec2 base = aHome.xy + (aSpot.xz - aHome.xy) * (1.0 + uRise * 0.42);
  float grown = aBorn < 0.0 ? 1.0 : clamp((uTime - aBorn) / 2.6, 0.0, 1.0);
  grown = 1.0 - pow(1.0 - grown, 3.0);
  vec3 p = position;
  p.y = p.y < 0.0 ? p.y : p.y * grown - (1.0 - grown) * 0.6;
  vec3 local = p * size;
  vWorld = vec3(base.x + local.x * c + local.z * s, aSpot.y + local.y, base.y - local.x * s + local.z * c);
  vNormalW = vec3(normal.x * c + normal.z * s, normal.y, -normal.x * s + normal.z * c);
  vLocal = position;
  vCoord = aCoord;
  vPart = aPart;
  vAo = aShade;
  vSeed = aHome.w;
  vWash = aWash;
  vTrim = aTrim;
  vRaise = grown;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`

const HOME_FRAGMENT = `
varying vec3 vLocal;
varying vec2 vCoord;
varying float vPart;
varying float vAo;
varying float vSeed;
varying vec3 vWash;
varying vec3 vTrim;
varying float vRaise;
void main() {
  int part = int(vPart + 0.5);
  vec3 n = normalize(vNormalW);
  float dist = length(cameraPosition - vWorld);
  float close = 1.0 - smoothstep(16.0, 70.0, dist);
  vec2 q = vCoord + vSeed * 37.0;
  vec3 broad = texture2D(uNoise, q * 0.045).rgb;
  vec3 fine = texture2D(uNoise, q * 0.33).rgb;
  vec3 grit = close > 0.0 ? texture2D(uNoise, q * 1.9).rgb : vec3(0.5);
  vec3 c = vec3(0.5);
  float ao = vAo;
  float soft = 0.12;
  vec3 glow = vec3(0.0);
  vec3 bump = vec3(0.0);
  if (part == 0 || part == 10) {
    vec3 lime = part == 10 ? vec3(0.86, 0.86, 0.84) : vWash;
    lime *= 0.95 + 0.10 * broad.r;
    float low = 1.0 - smoothstep(0.05, 0.75, vCoord.y + (fine.r - 0.5) * 0.4);
    c = mix(lime, lime * vec3(0.76, 0.75, 0.72), low * 0.5);
    bump = (fine - 0.5) * 0.10 + (grit - 0.5) * 0.08 * close;
  } else if (part == 1) {
    float strand = texture2D(uNoise, vec2(q.x * 1.3, q.y * 0.07)).g;
    float reed = close > 0.0 ? texture2D(uNoise, vec2(q.x * 5.1, q.y * 0.22)).g : 0.5;
    c = mix(vec3(0.440, 0.285, 0.130), vec3(0.340, 0.235, 0.130), smoothstep(0.3, 0.7, broad.r * 0.6 + fract(vSeed * 7.7) * 0.4));
    c *= 0.90 + 0.20 * strand;
    c *= mix(1.0, 0.86 + 0.28 * reed, close);
    c = mix(c, vWash * 0.62, 0.10 + 0.26 * uRise);
    bump = vec3((strand - 0.5) * 0.35 + (reed - 0.5) * 0.3 * close, 0.0, (strand - 0.5) * 0.35);
    soft = 0.3;
  } else if (part == 2) {
    float board = fract(vCoord.x * 5.2);
    float gap = smoothstep(0.0, 0.06, board) * smoothstep(1.0, 0.94, board);
    float tone = fract(sin(floor(vCoord.x * 5.2) * 12.9) * 4375.5);
    c = mix(vec3(0.360, 0.275, 0.190), vec3(0.455, 0.360, 0.255), tone * 0.7 + fine.g * 0.3);
    c *= mix(1.0, 0.55 + 0.45 * gap, close);
  } else if (part == 3) {
    vec3 v = normalize(vWorld - cameraPosition);
    vec3 r = reflect(v, n);
    float f = 0.16 + 0.84 * pow(1.0 - max(dot(-v, n), 0.0), 4.0);
    c = mix(vec3(0.045, 0.062, 0.075), vec3(0.16, 0.13, 0.10), smoothstep(1.4, 0.2, vCoord.y) * 0.5);
    glow = mix(uFogCol, uSkyCol * 0.75, smoothstep(0.0, 0.5, abs(r.y))) * f * (0.75 + 0.3 * broad.r);
    ao = 1.0;
  } else if (part == 4) {
    c = vec3(0.470, 0.205, 0.120) * (0.9 + 0.2 * fine.g);
  } else if (part == 5) {
    c = vTrim * (0.94 + 0.12 * fine.g);
  } else if (part == 6) {
    c = vec3(0.600, 0.585, 0.545) * (0.92 + 0.16 * broad.r);
  } else if (part == 7) {
    c = vec3(0.045, 0.050, 0.055);
  } else if (part == 9) {
    float seam = abs(fract(vCoord.x * 1.9) - 0.5);
    float rib = smoothstep(0.42, 0.47, seam);
    c = mix(vec3(0.120, 0.145, 0.170), vec3(0.150, 0.178, 0.205), broad.r);
    c = mix(c, c * 1.35, rib * (0.3 + 0.7 * close));
    c = mix(c, vWash * 0.7, 0.10 + 0.26 * uRise);
  } else if (part == 11) {
    vec2 cell = abs(fract(vCoord * vec2(1.08, 1.0)) - 0.5);
    float line = smoothstep(0.455, 0.485, max(cell.x, cell.y));
    c = mix(vec3(0.022, 0.040, 0.085), vec3(0.28, 0.31, 0.35), line * (0.3 + 0.7 * close));
    vec3 v = normalize(vWorld - cameraPosition);
    glow = uSkyCol * (0.05 + 0.6 * pow(1.0 - max(dot(-v, n), 0.0), 4.0));
  }
  n = normalize(n + bump * (0.35 + 0.35 * close));
  vec3 lit = light(c, n, ao, soft, 0.0);
  lit = mix(lit, lit + glow, 1.0 - uClay);
  gl_FragColor = finish(lit);
}`

const CAPACITY: Record<HomeKind, number> = { long: 180, small: 220, barn: 70, hall: 20, church: 20 }

export type Homes = ReturnType<typeof createHomes>

export const createHomes = (air: Air) => {
  const group = new THREE.Group()
  const { surface, depth } = paint({ air, vertex: HOME_VERTEX, fragment: HOME_FRAGMENT })
  const shapes: Record<HomeKind, THREE.BufferGeometry> = { long: longCottage(), small: smallCottage(), barn: barn(), hall: hall(), church: church() }
  const sets = (Object.keys(shapes) as HomeKind[]).map((kind) => {
    const source = shapes[kind]
    const geometry = new THREE.InstancedBufferGeometry()
    for (const name of Object.keys(source.attributes)) geometry.setAttribute(name, source.attributes[name])
    geometry.setIndex(source.index)
    const attribute = (size: number) => new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY[kind] * size), size).setUsage(THREE.DynamicDrawUsage)
    const spot = attribute(4)
    const home = attribute(4)
    const wash = attribute(3)
    const trim = attribute(3)
    const born = attribute(1)
    geometry.setAttribute('aSpot', spot)
    geometry.setAttribute('aHome', home)
    geometry.setAttribute('aWash', wash)
    geometry.setAttribute('aTrim', trim)
    geometry.setAttribute('aBorn', born)
    geometry.instanceCount = 0
    const mesh = new THREE.Mesh(geometry, surface)
    mesh.customDepthMaterial = depth
    mesh.castShadow = true
    mesh.frustumCulled = false
    group.add(mesh)
    return { kind, mesh, geometry, spot, home, wash, trim, born }
  })
  const seen = new Map<string, number>()
  let first = true

  const sync = (homes: Home[], now: number) => {
    const keys = new Set<string>()
    for (const set of sets) {
      const members = homes.filter((home) => home.kind === set.kind).slice(0, CAPACITY[set.kind])
      members.forEach((home, index) => {
        const key = `${home.vertexId}-${home.playerId}-${home.kind}-${home.x.toFixed(1)}`
        keys.add(key)
        if (!seen.has(key)) seen.set(key, first ? -1 : now + (keys.size % 9) * 0.16)
        set.spot.setXYZW(index, home.x, home.y, home.z, home.yaw)
        set.home.setXYZW(index, home.pivot.x, home.pivot.z, home.scale, home.seed)
        const wash = WASH[home.color]
        const lift = 0.9 + home.seed * 0.2
        set.wash.setXYZ(index, wash[0] * lift, wash[1] * lift, wash[2] * lift)
        set.trim.setXYZ(index, ...TRIM[home.color])
        set.born.setX(index, seen.get(key)!)
      })
      set.geometry.instanceCount = members.length
      set.mesh.visible = members.length > 0
      for (const item of [set.spot, set.home, set.wash, set.trim, set.born]) item.needsUpdate = true
    }
    for (const key of seen.keys()) if (!keys.has(key)) seen.delete(key)
    first = false
  }

  return {
    group,
    sync,
    reset: () => { seen.clear(); first = true },
    dispose: () => {
      for (const set of sets) set.geometry.dispose()
      for (const shape of Object.values(shapes)) shape.dispose()
      surface.dispose()
      depth.dispose()
    },
  }
}
