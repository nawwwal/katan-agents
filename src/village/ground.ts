import * as THREE from 'three'
import { EARTH } from './earth'
import { INK_SPAN } from './ink'
import { BAY, fbm2, smooth, type Land } from './land'
import { paint, type Air } from './light'
import { STUFF, type Scans } from './scans'

export const createGiant = () => ({
  uGiant: { value: new THREE.Vector4(0, 0, 0, 0) },
  uGiantJoint: { value: Array.from({ length: 12 }, () => new THREE.Vector2()) },
})

export type Giant = ReturnType<typeof createGiant>

const GROUND_VERTEX = `
attribute vec4 aKind;
attribute vec4 aMore;
varying vec4 vKind;
varying vec4 vMore;
void main() {
  vKind = aKind;
  vMore = aMore;
  vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
  vNormalW = normal;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`

const GROUND_FRAGMENT = `
uniform sampler2D uInk;
uniform vec4 uGiant;
uniform vec4 uLay;
uniform vec4 uQuay;
uniform float uHand;
uniform float uLaid;
uniform vec2 uGiantJoint[12];
varying vec4 vKind;
varying vec4 vMore;

float bone(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / max(dot(ba, ba), 1e-3), 0.0, 1.0));
}

float giantLine(vec2 world) {
  if (uGiant.w <= 0.001) return 0.0;
  float turned = atan(uGiant.x, 820.0 - uGiant.y);
  vec2 away = world - uGiant.xy;
  vec2 p = vec2(away.x * cos(turned) - away.y * sin(turned), away.x * sin(turned) + away.y * cos(turned)) / uGiant.z * mix(vec2(1.12, 0.92), vec2(0.98, 1.08), uRise);
  p.y -= 0.21 * uRise;
  p.x *= 1.0 - 0.34 * uRise * smoothstep(0.02, 0.36, p.y) * smoothstep(0.34, 0.24, abs(p.x));
  if (dot(p, p) > 0.72) return 0.0;
  float d = abs(length(p - uGiantJoint[0]) - 0.058);
  float body = min(bone(p, uGiantJoint[1], uGiantJoint[2]) - mix(0.075, 0.052, uRise), 1.0);
  float limbs = min(min(bone(p, uGiantJoint[1], uGiantJoint[3]), bone(p, uGiantJoint[3], uGiantJoint[4])), min(bone(p, uGiantJoint[1], uGiantJoint[5]), bone(p, uGiantJoint[5], uGiantJoint[6])));
  float legs = min(min(bone(p, uGiantJoint[2], uGiantJoint[7]), bone(p, uGiantJoint[7], uGiantJoint[8])), min(bone(p, uGiantJoint[2], uGiantJoint[9]), bone(p, uGiantJoint[9], uGiantJoint[10])));
  float solid = min(body, min(limbs - mix(0.032, 0.022, uRise), legs - mix(0.040, 0.030, uRise)));
  d = min(d, abs(solid));
  vec2 above = vec2(0.015, mix(0.42, 0.12, uRise)), under = vec2(0.01, mix(0.40, 0.66, uRise));
  float staves = min(bone(p, uGiantJoint[4] - above, uGiantJoint[4] + under), bone(p, uGiantJoint[6] + vec2(above.x, -above.y), uGiantJoint[6] + vec2(-under.x, under.y)));
  vec2 crownAt = p - uGiantJoint[0];
  solid = min(solid, min(length(crownAt) - 0.052, bone(crownAt, vec2(-0.085, -0.045), vec2(0.085, -0.045)) - 0.012));
  d = min(d, staves);
  float w = 1.0 / uGiant.z;
  return max(1.0 - smoothstep((0.7 + uRise * 0.55) * w, (1.15 + uRise * 0.75) * w, d), uRise * smoothstep(0.012, 0.0, solid)) * uGiant.w;
}

vec3 skin(int kind, vec2 q, float chroma, float need) {
  float near = need * (1.0 - smoothstep(280.0, 420.0, length(cameraPosition - vWorld)));
  return near < 0.01 ? vec3(1.0) : mix(vec3(1.0), stuff(kind, q, chroma), near);
}

vec3 wallStuff(int kind, vec3 n, float scale, float chroma) {
  float side = smoothstep(0.35, 0.65, abs(n.x) / (abs(n.x) + abs(n.z) + 0.001));
  vec3 wall = mix(stuff(kind, vec2(vWorld.x, -vWorld.y) * scale, chroma), stuff(kind, vec2(vWorld.z, -vWorld.y) * scale, chroma), side);
  return mix(wall, stuff(kind, vWorld.xz * scale, chroma), smoothstep(0.62, 0.86, n.y));
}
vec3 wallRelief(int kind, vec3 n, float scale) {
  float side = smoothstep(0.35, 0.65, abs(n.x) / (abs(n.x) + abs(n.z) + 0.001));
  vec3 a = relief(kind, vec2(vWorld.x, -vWorld.y) * scale);
  vec3 b = relief(kind, vec2(vWorld.z, -vWorld.y) * scale);
  vec3 top = relief(kind, vWorld.xz * scale);
  return mix(mix(vec3(a.x, a.y, 0.0), vec3(0.0, b.y, b.x), side), vec3(top.x, 0.0, -top.y), smoothstep(0.62, 0.86, n.y));
}

void main() {
  vec2 q = vWorld.xz;
  vec3 far = texture2D(uNoise, q * 0.0041).rgb;
  vec3 mid = texture2D(uNoise, q * 0.027).rgb;
  float dist = length(cameraPosition - vWorld);
  float close = 1.0 - smoothstep(18.0, 90.0, dist);
  vec3 fine = close > 0.0 ? texture2D(uNoise, q * 0.31).rgb : vec3(0.5);
  vec3 grit = close > 0.0 ? texture2D(uNoise, q * 1.7).rgb : vec3(0.5);
  vec3 ink = texture2D(uInk, q / ${INK_SPAN.toFixed(1)} + 0.5).rgb;
  if (uLaid < 1.0) {
    vec2 lay = uLay.zw - uLay.xy;
    float t = dot(q - uLay.xy, lay) / dot(lay, lay);
    float off = length(q - uLay.xy - lay * clamp(t, 0.0, 1.0));
    ink.r *= 1.0 - 0.72 * step(uLaid, t) * step(t, 0.97) * smoothstep(13.0, 9.0, off);
  }
  ink.g *= 1.0 - 0.55 * gloom(vWorld);

  float grain = vKind.x, wood = vKind.y, clay = vKind.z, rock = vKind.w;
  float bare = vMore.x;
  float edge = (mid.g - 0.5) * 0.28;
  grain = smoothstep(0.42, 0.58, grain + edge * 0.35);
  wood = smoothstep(0.32, 0.68, wood + edge * 0.6);
  clay = smoothstep(0.34, 0.66, clay + edge * 0.6);
  rock = smoothstep(0.30, 0.70, rock + edge * 0.6);
  bare = smoothstep(0.30, 0.70, bare + edge * 0.6);

  vec3 n = normalize(vNormalW);
  float steep = 1.0 - n.y;
  float upright = smoothstep(0.14, 0.34, steep);
  float facing = smoothstep(0.35, 0.65, abs(n.x) / (abs(n.x) + abs(n.z) + 0.001));
  vec2 eastWall = vec2(vWorld.x, vWorld.y * 1.15);
  vec2 northWall = vec2(vWorld.z + 31.0, vWorld.y * 1.15);
  float broad = mix(texture2D(uNoise, q * 0.052).g, mix(texture2D(uNoise, eastWall * 0.052).g, texture2D(uNoise, northWall * 0.052).g, facing), upright);
  float small = mix(texture2D(uNoise, q * 0.21 + 0.37).r, mix(texture2D(uNoise, eastWall * 0.21 + 0.37).r, texture2D(uNoise, northWall * 0.21 + 0.37).r, facing), upright);
  float handy = 1.0 - smoothstep(300.0, 440.0, dist);
  float torn = (broad - 0.5) * 0.62 + (small - 0.5) * 0.44 * (1.0 - smoothstep(140.0, 420.0, dist) * 0.8);

  vec3 turf = turfColour(q, far);
  turf *= mix(1.0, 0.88 + 0.24 * fine.g, close * 0.5) * skin(0, q, 0.4, 1.0);
  float ranging = smoothstep(14.0, 60.0, dist) * (1.0 - smoothstep(200.0, 480.0, dist));
  if (ranging > 0.0) {
    float rank = smoothstep(0.40, 0.62, texture2D(uNoise, q * 0.013 + 0.21).b);
    vec2 askew = vec2(q.x * 0.83 + q.y * 0.56, q.y * 0.83 - q.x * 0.56);
    float here = texture2D(uNoise, q * 0.067).g * 0.5 + texture2D(uNoise, askew * 0.109 + 0.3).r * 0.5;
    vec2 lean = vec2(-0.55, 0.42);
    float sunward = texture2D(uNoise, (q + lean) * 0.067).g * 0.5 + texture2D(uNoise, (askew + lean) * 0.109 + 0.3).r * 0.5;
    float tuft = smoothstep(0.49, 0.60, here) * (0.35 + 0.65 * rank);
    turf *= 1.0 + ranging * (-0.26 * tuft + clamp((here - sunward) * 2.6, -0.16, 0.26) * (0.4 + 0.6 * rank));
    float bloom = smoothstep(0.69, 0.75, texture2D(uNoise, askew * 0.93 + 0.13).r) * smoothstep(0.55, 0.66, texture2D(uNoise, q * 0.019 + 0.7).g);
    turf = mix(turf, vec3(0.72, 0.70, 0.52), bloom * 0.34 * ranging);
  }
  float tread = smoothstep(0.55, 0.98, sin(vWorld.y * 4.4 + mid.r * 7.0 + far.g * 9.0)) * smoothstep(0.018, 0.07, steep) * (1.0 - smoothstep(120.0, 420.0, dist));
  turf *= 1.0 - 0.13 * tread * smoothstep(0.42, 0.60, fine.r * 0.4 + mid.b * 0.6);
  float drill = sin((q.x * 0.94 + q.y * 0.34) * 1.65);
  float wave = texture2D(uNoise, q * 0.009 - uWind.xy * uTime * 0.07).r;
  vec3 corn = cornColour(q, wave);
  corn *= 1.0 + drill * 0.05 * (1.0 - smoothstep(160.0, 900.0, dist));
#if DRAWN
  corn *= 1.0 - 0.30 * cutAt(0.55, sin((q.x * 0.94 + q.y * 0.34) * 2.1 + mid.r * 5.0) * 0.5 + 0.5) * step(0.40, texture2D(uNoise, q * vec2(0.09, 0.05)).g) * (1.0 - smoothstep(150.0, 420.0, dist));
  turf *= 1.0 - 0.34 * cutAt(0.62, texture2D(uNoise, vec2(q.x * 0.62, q.y * 0.20)).g) * (1.0 - smoothstep(40.0, 260.0, dist));
#endif
  corn *= skin(3, q * 0.7, 0.2, step(0.01, grain));
  float straw = 1.0 - smoothstep(40.0, 260.0, dist);
  if (straw > 0.0) corn *= 1.0 + (texture2D(uNoise, vec2(q.x * 0.94 + q.y * 0.34, q.x * -0.34 + q.y * 0.94) * vec2(0.42, 0.11)).g - 0.5) * 0.55 * straw;

  vec3 floorWood = woodColour(far);
  floorWood *= mix(1.0, 0.8 + 0.4 * fine.g, close * 0.6) * skin(3, q, 0.4, step(0.01, wood));

  vec3 pit = mix(vec3(0.300, 0.072, 0.054), vec3(0.385, 0.110, 0.084), smoothstep(0.3, 0.75, far.r));
  pit = mix(pit, vec3(0.270, 0.066, 0.040), smoothstep(0.10, 0.45, steep) * 0.7);
  float layer = vWorld.y * 0.62 + (mid.r - 0.5) * 0.9;
  layer = mix(layer, vWorld.y * 0.19 + (mid.r - 0.5) * 0.35, uRise);
  float seams = smoothstep(0.62, 0.95, fract(layer)) * smoothstep(0.06, 0.24, steep);
  pit = mix(pit, pit * vec3(1.42, 1.62, 1.70), (1.0 - smoothstep(0.10, 0.34, fract(layer))) * smoothstep(0.06, 0.24, steep) * 0.45);
  pit *= 1.0 - 0.38 * seams;
  float ruts = (1.0 - uRise) * smoothstep(0.70, 0.96, abs(sin((q.x * 0.36 + q.y * 0.93) * 0.62 + far.r * 5.0))) * (1.0 - smoothstep(0.04, 0.16, steep));
  pit *= 1.0 - 0.16 * ruts;
  pit *= mix(1.0, 0.94 + 0.12 * fine.g, close) * skin(1, q * 0.3, 0.1, 0.5 * step(0.01, clay));

  float beds = texture2D(uNoise, vec2((q.x - q.y * 0.4) * 0.021, vWorld.y * 0.009 + q.y * 0.006)).r * 0.6 + texture2D(uNoise, vec2((q.x + q.y) * 0.07, vWorld.y * 0.028)).g * 0.4;
  vec3 crag = mix(vec3(0.200, 0.205, 0.225), vec3(0.440, 0.430, 0.415), smoothstep(0.32, 0.66, beds));
  crag *= (0.86 + 0.28 * mid.g);
  float stony = rock * (1.0 - smoothstep(0.735, 0.815, n.y + torn * 0.42) * smoothstep(78.0, 60.0, vWorld.y + torn * 16.0) * 0.96) * mix(1.0, smoothstep(45.0, 51.0, vWorld.y + torn * 8.0), uRise);
  if (stony > 0.01 && handy > 0.01) crag *= mix(vec3(1.0), wallStuff(2, n, 0.8, 0.15), 0.9 * handy);
  crag = mix(crag, turf * 0.92, 1.0 - stony / max(rock, 0.001));
  
  vec3 shingle = heathColour(far, mid);

  vec3 c = mix(turf, floorWood, wood);
  c = mix(c, pit, clay);
  c = mix(c, crag, rock);
  c = mix(c, shingle, bare);
  c = mix(c, corn, grain);

  float headland = smoothstep(0.0, 1.0, vMore.y);
  c = mix(c, turf * 1.05, headland * (1.0 - rock) * (1.0 - wood * 0.4));

  vec3 chalk = vec3(0.800, 0.795, 0.775);
  float cliff = vMore.z * smoothstep(0.365, 0.415, steep - torn * mix(0.42, 0.20, uRise));
  float fold = texture2D(uNoise, vec2((q.x - q.y) * 0.016, vWorld.y * 0.004)).r;
  vec3 face = vec3(0.880, 0.915, 0.960) * (0.86 + 0.18 * fold);
  if (cliff > 0.01) {
    if (handy > 0.01) face *= mix(vec3(1.0), wallStuff(2, n, 0.62, 0.10), 0.44 * handy);
    float streak = texture2D(uNoise, vec2((q.x - q.y) * 0.061, vWorld.y * 0.011)).r * 0.5 + texture2D(uNoise, vec2((q.x + q.y) * 0.11, vWorld.y * 0.05)).g * 0.5;
    face *= mix(1.0, 0.93 + 0.10 * smoothstep(0.30, 0.66, streak), uRise);
    float shelfy = texture2D(uNoise, vec2((q.x + q.y) * 0.012, vWorld.y * 0.075)).b;
    face *= mix(1.0, 0.95 + 0.06 * smoothstep(0.36, 0.60, shelfy), uRise);
    float bed2 = vWorld.y + (mid.r - 0.5) * 1.1 + (q.x + q.y) * 0.006;
    float seam = smoothstep(0.90, 0.985, sin(bed2 * 2.35)) * smoothstep(0.42, 0.62, fine.r * 0.4 + mid.b * 0.6);
    face = mix(face, vec3(0.36, 0.36, 0.38), seam * 0.62 * (1.0 - smoothstep(120.0, 500.0, dist) * 0.92));
    float weep = texture2D(uNoise, vec2((q.x - q.y) * 0.05, vWorld.y * 0.006)).g;
    face = mix(face, vec3(0.62, 0.60, 0.50), smoothstep(0.56, 0.78, weep) * mix(0.40, 0.16, uRise));
    float lobes = texture2D(uNoise, vec2((q.x - q.y) * 0.019, vWorld.y * 0.012 + 0.3)).r;
    float cleft = smoothstep(0.50, 0.30, texture2D(uNoise, vec2((q.x - q.y) * 0.034 + 0.2, vWorld.y * 0.009)).g);
    face *= mix(vec3(1.0), vec3(0.62, 0.68, 0.80), cleft * mix(0.45, 0.85, uRise));
    float sod = vWorld.y + mix(torn * 4.5 + (weep - 0.5) * 4.0, (lobes - 0.42) * 15.0 + (small - 0.5) * 1.6, uRise);
    face *= 1.0 - 0.34 * smoothstep(31.6, 34.0, sod);
    face = mix(face, turf * 0.90, smoothstep(33.4, 34.2, sod));
  }
  face = mix(face, vec3(0.42, 0.47, 0.36), smoothstep(3.4, 0.6, vWorld.y + (mid.g - 0.5) * 1.8) * 0.72);
  c = mix(c, face, cliff);
  float strand = max(vMore.z, vMore.w) * smoothstep(mix(6.4, 11.0, vMore.w), mix(3.6, 6.0, vMore.w), vWorld.y + (mid.r - 0.5) * 3.0) * (1.0 - cliff);
  c = mix(c, mix(vec3(0.66, 0.565, 0.40), vec3(0.42, 0.39, 0.30), smoothstep(1.3, 0.1, vWorld.y)) * skin(4, q, 0.35, step(0.01, strand)), strand);

  vec2 basin = vec2(dot(q - uQuay.xy, uQuay.zw), dot(q - uQuay.xy, vec2(-uQuay.w, uQuay.z)) * uHand) - vec2(${BAY.along.toFixed(1)}, 0.0);
  float ringed = length(basin) - ${BAY.wall.toFixed(1)};
  float swung = atan(basin.y, basin.x);
  float stone = smoothstep(5.6, 5.0, abs(ringed)) * step(${BAY.from.toFixed(2)}, swung) * step(swung, ${BAY.to.toFixed(2)}) * step(vWorld.y, ${(BAY.top + 0.7).toFixed(1)});
  if (stone > 0.0) {
    float paved = smoothstep(0.75, 0.92, n.y);
    vec2 course = vec2(swung * 26.0 / 2.6, mix(vWorld.y * 0.9, ringed * 0.62, paved));
    course.x += 0.5 * mod(floor(course.y), 2.0);
    vec2 gaps = abs(fract(course) - 0.5);
    float joint = smoothstep(0.40, 0.48, max(gaps.x, gaps.y));
    float block = fract(sin(dot(floor(course), vec2(12.9, 78.2))) * 43758.5);
    vec3 laid = mix(vec3(0.360, 0.325, 0.275), vec3(0.560, 0.510, 0.430), paved * 0.7 + block * 0.3) * (1.0 - 0.34 * joint);
    laid = mix(laid, vec3(0.16, 0.18, 0.12), smoothstep(1.6, 0.2, vWorld.y) * 0.7);
    laid *= mix(1.0, 1.25, smoothstep(2.4, 3.2, abs(ringed)) * paved);
    c = mix(c, laid, stone);
  }
  float roughCut = (mid.g - 0.5) * 0.05 + ((fine.g - 0.5) * 0.34 + (grit.g - 0.5) * 0.30) * close;
  float lofty = smoothstep(15.0, 30.0, dist);
  float track = smoothstep(mix(mix(0.44, 0.30, lofty), 0.24, uRise), mix(mix(0.56, 0.42, lofty), 0.36, uRise), ink.r + roughCut * (1.0 - 0.6 * lofty));
  float worn = smoothstep(0.10, 0.36, ink.r + roughCut);
  c = mix(c, mix(turf, vec3(0.56, 0.52, 0.38), 0.5), worn * 0.8 * (1.0 - cliff));
  float crown = smoothstep(0.872, 0.900, ink.r + (fine.g - 0.5) * 0.030 + (grit.g - 0.5) * 0.030) * close * (1.0 - lofty);
  float wheel = smoothstep(0.82, 0.845, ink.r) * (1.0 - smoothstep(0.858, 0.88, ink.r)) * close;
  vec3 way = mix(vec3(0.755, 0.738, 0.690), vec3(0.670, 0.645, 0.590), smoothstep(0.35, 0.7, far.r));
  float near = 1.0 - smoothstep(5.0, 34.0, dist);
  float pebble = near > 0.0 ? texture2D(uNoise, q * 4.3).g : 0.5;
  float flint = near > 0.0 ? texture2D(uNoise, q * 0.93 + 0.37).b : 0.5;
  way *= mix(1.0, 0.86 + 0.28 * fine.g, close);
  way *= mix(1.0, 0.86 + 0.28 * pebble, near) * mix(vec3(1.0), skin(1, q * 1.1, 0.3, 0.42 * step(0.01, track)), 0.55);
  way *= 1.0 - 0.13 * wheel;
  way = mix(way, vec3(0.80, 0.78, 0.73), smoothstep(0.62, 0.72, pebble * 0.5 + flint * 0.5) * near * (0.8 - 0.4 * uReal));
  way = mix(way, way * vec3(0.74, 0.70, 0.62), smoothstep(0.60, 0.78, ink.r) * (1.0 - smoothstep(0.80, 0.92, ink.r)) * close * 0.35);
  way = mix(way, vec3(0.900, 0.845, 0.735) * (0.92 + 0.16 * fine.g), lofty * 0.8);
  way = mix(way, turf, crown * 0.94);
#if DRAWN
  float sweep1 = texture2D(uNoise, vec2(q.x * 0.34 + q.y * 0.10, q.y * 0.075 - q.x * 0.02)).g;
  float sweep2 = texture2D(uNoise, vec2(q.x * 0.11 + 0.4, q.y * 0.52)).r;
  way = mix(vec3(0.800, 0.720, 0.630), vec3(0.690, 0.585, 0.510), cutAt(0.57, sweep1));
  way = mix(way, vec3(0.880, 0.815, 0.720), cutAt(0.64, sweep2) * (1.0 - smoothstep(30.0, 90.0, dist)));
  way = mix(way, turf, crown * 0.94);
#endif
  c = mix(c, way, track);
  c = mix(c, turf * 1.12, smoothstep(0.12, 0.34, ink.b) * 0.8 * (1.0 - track));

  float creep = (mid.g - 0.5) * 0.16 + (fine.g - 0.5) * 0.30 * close + (grit.g - 0.5) * 0.16 * close;
  float cut = smoothstep(0.46, 0.60, ink.g + creep);
  float lip = smoothstep(0.08, 0.40, ink.g + creep * 0.5) * (1.0 - cut);
  float overgrown = 1.0 - 0.80 * smoothstep(0.15, 0.7, gloom(vWorld));
  c = mix(c, mix(c * 0.62, vec3(0.34, 0.29, 0.19), 0.35), lip * 0.9 * overgrown);
  vec3 bed = mix(vec3(0.695, 0.715, 0.735), vec3(0.830, 0.860, 0.900), smoothstep(0.28, 0.66, mid.r * 0.6 + far.b * 0.4));
  float tuft = smoothstep(0.66, 0.76, fine.b * 0.6 + mid.b * 0.4) * close;
  bed *= skin(4, q * 1.4, 0.1, 0.42 * step(0.01, cut));
  vec2 lean = normalize(uSun.xz) * mix(0.75, 2.5, uRise);
  float bank = texture2D(uInk, (q + lean) / 800.0 + 0.5).g;
  float shadeCut = cut * (1.0 - smoothstep(0.22, 0.62, bank));
  float litBank = (1.0 - cut) * smoothstep(0.30, 0.62, bank) ;
  bed = mix(bed, vec3(0.290, 0.350, 0.430), shadeCut * 0.80);
  bed = mix(bed, bed * vec3(0.86, 0.88, 0.82), smoothstep(0.42, 0.70, mid.g * 0.5 + far.r * 0.5) * 0.55);
  c = mix(c, c * 0.60, litBank * 0.75 * overgrown);
  c = mix(c, mix(bed, turf, tuft * 0.8), cut * overgrown);

  float old = giantLine(q + (mid.rg - 0.5) * 0.5);
  c = mix(c, chalk * 1.02, old);

  float ao = 1.0 - 0.34 * wood - 0.20 * clay * smoothstep(0.0, 0.4, steep);
  ao *= 1.0 - smoothstep(0.08, 0.5, ink.b) * 0.12;
  vec3 bump = vec3((mid.r - 0.5) * 0.05 + (fine.r - 0.5) * 0.3 * close, 0.0, (mid.b - 0.5) * 0.05 + (fine.b - 0.5) * 0.3 * close);
  bump += vec3(far.r - 0.5, 0.0, far.b - 0.5) * 0.7 * max(rock * 0.9, cliff * (1.0 - 0.8 * uRise));
  vec2 texel = vec2(1.6 / 2048.0, 0.0);
  float slopeX = texture2D(uInk, q / 800.0 + 0.5 + texel.xy).g - texture2D(uInk, q / 800.0 + 0.5 - texel.xy).g;
  float slopeZ = texture2D(uInk, q / 800.0 + 0.5 + texel.yx).g - texture2D(uInk, q / 800.0 + 0.5 - texel.yx).g;
  bump += vec3(slopeX, 0.0, slopeZ) * 0.55;
  if (uReal > 0.0 && dist < 190.0) {
    float hold = 1.0 - smoothstep(60.0, 190.0, dist);
    int kind = track > 0.5 ? 1 : cut > 0.5 || strand > 0.5 ? 4 : max(max(wood, clay), grain) > 0.5 ? 3 : 0;
    float zoom = kind == 1 ? 0.55 : kind == 4 && cut > 0.5 ? 1.4 : kind == 3 && clay > 0.5 ? 0.6 : 1.0;
    vec3 grown = relief(kind, q * zoom);
    float flatly = 1.0 - max(cliff, stony);
    bump += vec3(grown.x, 0.0, -grown.y) * 0.85 * hold * flatly * (1.0 - 0.72 * clay);
    ao *= mix(1.0, clamp(0.72 + grown.z * 1.3, 0.45, 1.12), hold * flatly);
  }
  if (uReal > 0.0 && handy > 0.01 && max(cliff, stony) > 0.02) bump += wallRelief(2, n, cliff > stony ? 0.62 : 0.8) * 1.1 * max(cliff, stony) * handy;
  c *= 1.0 + vec3(0.55, 0.65, 0.95) * smoothstep(0.10, -0.30, dot(n, uSun)) * (1.0 - cliff) * (1.0 - rock) * (1.0 - track);
  n = normalize(n + bump);
  gPlain = max(cut, old);
  gl_FragColor = finish(light(c, n, ao, 0.18, 0.0) * mix(vec3(1.0), vec3(1.45, 1.50, 1.62), cut * uRise));
#if DRAWN
  gl_FragColor.a = 1.0 - max(cut, old);
#endif
}`

export const createGround = (land: Land, air: Air, ink: THREE.Texture, giant: Giant, step: number, scans: Scans) => {
  const half = 376
  const count = Math.round((half * 2) / step) + 1
  const positions: number[] = []
  const normals: number[] = []
  const kinds: number[] = []
  const more: number[] = []
  const indices: number[] = []
  const slots = new Int32Array(count * count).fill(-1)
  const heights = new Float32Array(count * count)
  const field = new Uint16Array(count * count * 4)
  const pack = THREE.DataUtils.toHalfFloat
  const at = (i: number) => -half + i * step
  for (let j = 0; j < count; j += 1) for (let i = 0; i < count; i += 1) {
    heights[j * count + i] = land.height(at(i), at(j))
    field[(j * count + i) * 4] = pack(heights[j * count + i])
  }

  for (let j = 0; j < count; j += 1) for (let i = 0; i < count; i += 1) {
    const x = at(i)
    const z = at(j)
    const { plot, depth } = land.nearest(x, z)
    if (depth < -78) continue
    const h = heights[j * count + i]
    const left = heights[j * count + Math.max(0, i - 1)]
    const right = heights[j * count + Math.min(count - 1, i + 1)]
    const up = heights[Math.max(0, j - 1) * count + i]
    const down = heights[Math.min(count - 1, j + 1) * count + i]
    const nx = left - right
    const nz = up - down
    const ny = 2 * step
    const length = Math.hypot(nx, ny, nz)
    slots[j * count + i] = positions.length / 3
    positions.push(x, h, z)
    normals.push(nx / length, ny / length, nz / length)
    const wobble = (fbm2(x * 0.05 + 11, z * 0.05 + 5, 3) - 0.5) * 9
    const settledGround = smooth(4.5, 9.5, depth + wobble * (plot.terrain === 'grain' ? 0.18 : 0.8))
    const k = settledGround
    const terrain = plot.terrain
    const flat = smooth(0.80, 0.93, ny / length)
    const cell = (j * count + i) * 4
    const hush = smooth(-10, -4, depth) * flat
    field[cell + 1] = pack(terrain === 'grain' ? smooth(5, 7, depth) : 0)
    field[cell + 2] = pack(terrain === 'lumber' ? k : 0)
    field[cell + 3] = pack(hush * (terrain === 'desert' ? 1 + k : terrain === 'wool' ? 1 : terrain === 'ore' ? flat : 1 - k))
    kinds.push(terrain === 'grain' ? k : 0, terrain === 'lumber' ? k : 0, terrain === 'brick' ? smooth(13, 18, depth + wobble * 0.8) : 0, terrain === 'ore' ? k : 0)
    more.push(terrain === 'desert' ? k : 0, 1 - smooth(5, 12, depth + wobble * 0.4), smooth(-4, -9, depth) * (1 - smooth(0.1, 0.6, land.coveAt(x, z).strength)), smooth(0.3, 0.8, land.coveAt(x, z).strength) * smooth(-4, -9, depth))
  }
  for (let j = 0; j < count - 1; j += 1) for (let i = 0; i < count - 1; i += 1) {
    const a = slots[j * count + i]
    const b = slots[j * count + i + 1]
    const c = slots[(j + 1) * count + i]
    const d = slots[(j + 1) * count + i + 1]
    if (a < 0 || b < 0 || c < 0 || d < 0) continue
    if ((i + j) % 2) indices.push(a, c, b, b, c, d)
    else indices.push(a, c, d, a, d, b)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('aKind', new THREE.Float32BufferAttribute(kinds, 4))
  geometry.setAttribute('aMore', new THREE.Float32BufferAttribute(more, 4))
  geometry.setIndex(indices)
  const quay = land.coves.find((cove) => cove.quay)
  const { surface, depth } = paint({ air, vertex: GROUND_VERTEX, fragment: `${EARTH}\n${STUFF}\n${GROUND_FRAGMENT}`, uniforms: { uInk: { value: ink }, uQuay: { value: new THREE.Vector4(quay?.x ?? 1e5, quay?.z ?? 1e5, quay?.ox ?? 1, quay?.oz ?? 0) }, uHand: { value: quay?.hand ?? 1 }, ...giant, ...scans.surfaces } })
  const mesh = new THREE.Mesh(geometry, surface)
  mesh.customDepthMaterial = depth
  mesh.castShadow = true
  mesh.matrixAutoUpdate = false
  const texture = new THREE.DataTexture(field, count, count, THREE.RGBAFormat, THREE.HalfFloatType)
  texture.magFilter = texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  mesh.userData.field = texture
  mesh.userData.half = half
  mesh.userData.heightAt = (x: number, z: number) => {
    const fx = Math.min(count - 1.001, Math.max(0, (x + half) / step))
    const fz = Math.min(count - 1.001, Math.max(0, (z + half) / step))
    const i = Math.floor(fx)
    const j = Math.floor(fz)
    const u = fx - i
    const v = fz - j
    const at0 = j * count + i
    return (heights[at0] * (1 - u) + heights[at0 + 1] * u) * (1 - v) + (heights[at0 + count] * (1 - u) + heights[at0 + count + 1] * u) * v
  }
  return mesh
}
