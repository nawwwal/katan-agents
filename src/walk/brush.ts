import { PAINT_NAMES, paintId } from './paints'
import { KNOTS, REACH } from './chart'
import { SPAN } from './survey'

const ROWS = (PAINT_NAMES.length * 2).toFixed(1)
const id = (name: keyof typeof paintId) => paintId[name].toFixed(1)

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D paints;
uniform sampler2D near;
uniform sampler2D wide;
uniform mat4 nearSun;
uniform mat4 wideSun;
uniform vec3 sun;
uniform vec3 eye;
uniform float beat;
vec3 tube(float row, float shade, float v) { return textureLod(paints, vec2(clamp(v, 0.004, 0.996), (row * 2.0 + shade + 0.5) / ${ROWS}), 0.0).rgb; }
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.547); }
float sunlit(vec3 at, float slack) {
  vec3 n = (nearSun * vec4(at, 1.0)).xyz;
  if (max(abs(n.x), abs(n.y)) < 0.96) return step(n.z * 0.5 + 0.5 - 0.0012 - slack, textureLod(near, n.xy * 0.5 + 0.5, 0.0).r);
  vec3 w = (wideSun * vec4(at, 1.0)).xyz;
  if (max(abs(w.x), abs(w.y)) > 0.99) return 1.0;
  return step(w.z * 0.5 + 0.5 - 0.0016 - slack, textureLod(wide, w.xy * 0.5 + 0.5, 0.0).r);
}
vec3 haze(vec3 tone, vec3 at) {
  vec3 ray = at - eye;
  float far = length(ray);
  float toward = dot(ray / far, sun) * 0.5 + 0.5;
  vec3 air = mix(vec3(0.42, 0.26, 0.74), vec3(0.98, 0.50, 0.36), toward * toward * toward);
  return mix(tone, air, 0.62 * (1.0 - exp(-max(0.0, far - 26.0) / 230.0)) * mix(1.0, 0.16, smoothstep(30.0, 420.0, eye.y)));
}
`
const GRAIN = `
uniform sampler2D grain;
vec2 bristle(vec2 at, float scale) { return textureGrad(grain, at / scale, dFdx(at) / scale, dFdy(at) / scale).rg; }
vec2 brush(vec2 at, float far, float tile) {
  float octave = log2(max(far, 3.0) / 9.0);
  float low = floor(octave);
  float s = tile * exp2(low);
  vec2 a = bristle(at + low * 3.7, s);
  vec2 b = bristle(at + (low + 1.0) * 3.7, s * 2.0);
  return b.g < octave - low ? b : a;
}
`

const MORPH = `
uniform sampler2D shift;
uniform float swell;
vec2 slide(vec2 p) {
  vec2 q = clamp(p / ${(REACH / (KNOTS - 1)).toFixed(3)} + ${((KNOTS - 1) / 2).toFixed(1)}, vec2(0.0), vec2(${(KNOTS - 1.001).toFixed(3)}));
  ivec2 k = ivec2(floor(q));
  vec2 f = q - floor(q);
  return mix(mix(texelFetch(shift, k, 0).rg, texelFetch(shift, k + ivec2(1, 0), 0).rg, f.x), mix(texelFetch(shift, k + ivec2(0, 1), 0).rg, texelFetch(shift, k + ivec2(1, 1), 0).rg, f.x), f.y);
}
vec3 morph(vec3 p, vec4 root) {
  if (swell <= 0.0) return p;
  if (root.w > 0.0) {
    float wall = clamp(p.y - root.y, 0.0, 3.4) * step(0.01, root.w);
    p = root.xyz + (p - root.xyz) * (1.0 + root.w * swell);
    p.z -= (p.y - root.y) * 0.25 * swell * step(0.01, root.w);
    p.y += wall * (1.0 + root.w) * 0.8 * swell;
    p.y += min(root.w, 1.8) * 1.5 * swell * step(0.01, root.w);
  }
  p.xz += slide(root.w > 0.0 ? root.xz : p.xz) * swell;
  return p;
}
`

const LEVEL = `
float level(vec2 p) {
  vec2 q = p / 2.0 + 200.0;
  vec2 i = floor(q), f = q - i;
  ivec2 k = clamp(ivec2(i), ivec2(0), ivec2(399));
  return mix(mix(texelFetch(heights, k, 0).r, texelFetch(heights, k + ivec2(1, 0), 0).r, f.x), mix(texelFetch(heights, k + ivec2(0, 1), 0).r, texelFetch(heights, k + ivec2(1, 1), 0).r, f.x), f.y);
}
vec3 fallen(vec3 p) {
  float high = max(0.0, p.y - level(p.xz));
  vec2 q = p.xz - sun.xz / sun.y * high;
  q = p.xz - sun.xz / sun.y * max(0.0, p.y - level(q));
  return vec3(q.x, level(q) + 0.035 + 0.0012 * length(eye - p), q.y);
}
`

export const LAND_AT = `${HEAD}${MORPH}
in vec3 point;
in vec3 seed;
uniform mat4 view;
out vec3 world;
out vec3 slope;
void main() { world = point; slope = seed; gl_Position = view * vec4(morph(point, vec4(0.0)), 1.0); }`

export const LAND = `${HEAD}${GRAIN}
in vec3 world;
in vec3 slope;
uniform sampler2D fields;
uniform sampler2D map;
out vec4 ink;
void main() {
  float far = length(world - eye);
  vec3 n = normalize(slope);
  vec2 ground = brush(world.xz * vec2(1.0, 1.35), far, 7.0);
  vec2 edge = bristle(world.xz, 11.0);
  vec2 side = brush(vec2(world.y * 1.2, abs(n.x) > abs(n.z) ? world.z : world.x), far, 9.0);
  float bank = 1.0 - n.y;
  float row = floor(texture(fields, (world.xz + (edge - 0.5) * 7.0) / ${SPAN.toFixed(1)} + 0.5).r * 255.0 + 0.5);
  vec4 marks = texture(map, (world.xz + (ground.rg - 0.5) * 0.9) / ${SPAN.toFixed(1)} + 0.5);
  float stroke = ground.r;
  float inland = step(row, ${id('heath')}) ;
  if (row == ${id('ore')}) {
    float bare = smoothstep(0.10, 0.22, bank + (ground.g - 0.5) * 0.12);
    if (bare < 0.5) row = ${id('pasture')};
    else {
      n = normalize(cross(dFdx(world), dFdy(world)));
      if (n.y < 0.0) n = -n;
      stroke = side.r;
    }
  } else if (row == ${id('clay')} && bank > 0.2) stroke = side.r;
  else if (bank > 0.30 + (edge.r - 0.5) * 0.18 && row == ${id('pasture')}) { row = ${id('cliff')}; stroke = side.r; }
  if (world.y < 3.2 + edge.r * 1.6) row = bank > 0.36 ? ${id('cliff')} : ${id('sand')};
  float track = marks.r;
  if (track > 0.30 + 0.42 * ground.g && world.y > 3.0) {
    row = ${id('lane')};
    float rut = smoothstep(0.80, 1.0, track);
    if (rut * step(0.72, ground.g) > 0.5) row = ${id('pasture')};
  }
  if (marks.g > 0.42 + (ground.g - 0.5) * 0.3) row = ${id('white')};
  float facing = dot(n, sun);
  bool chalk = row == ${id('white')};
  float lit = chalk && eye.y > 60.0 ? 1.0 : step(0.10 + (stroke - 0.5) * 0.24, facing) * sunlit(world + n * 0.25 + vec3((ground.r - 0.5), 0.0, (ground.g - 0.5)) * min(1.4, 0.35 + far * 0.01), 0.0);
  vec3 tone = tube(row, 1.0 - lit, stroke * 0.86 + 0.07 + (facing - 0.3) * 0.16 * lit);
  tone *= 0.97 + 0.06 * ground.g;
  ink = vec4(haze(tone, world), 1.0);
}`

export const SOLID_AT = `${HEAD}
layout(location = 0) in vec3 point;
layout(location = 1) in vec3 seed;
layout(location = 2) in vec3 skin;
layout(location = 3) in vec4 root;
uniform mat4 view;
uniform mat4 move;
uniform float drop;
uniform vec4 lean;
uniform float rise;
uniform sampler2D heights;
out vec3 world;
out vec3 slope;
out vec2 at;
flat out float row;
flat out float ground;
${MORPH}${LEVEL}
void main() {
  world = (move * vec4(point, 1.0)).xyz;
  slope = mat3(move) * seed;
  at = skin.xy;
  row = skin.z;
  world += lean.xyz * smoothstep(0.05, rise, world.y - lean.w);
  if (drop > 0.5) world = fallen(world);
  ground = root.w > 0.0 ? 0.0 : 1.0;
  gl_Position = view * vec4(morph(world, root), 1.0);
}`

export const SOLID = `${HEAD}${GRAIN}
uniform float drop;
uniform float figure;
uniform sampler2D fields;
uniform sampler2D map;
in vec3 world;
in vec3 slope;
in vec2 at;
flat in float row;
flat in float ground;
out vec4 ink;
void main() {
  vec3 n = normalize(slope);
  float far = length(world - eye);
  if (drop > 0.5) {
    vec2 uv = world.xz / ${SPAN.toFixed(1)} + 0.5;
    vec2 ground = brush(world.xz * vec2(1.0, 1.35), far, 7.0);
    vec4 marks = texture(map, uv);
    float under = marks.g > 0.5 ? ${id('white')} : marks.r > 0.5 ? ${id('lane')} : floor(texture(fields, uv).r * 255.0 + 0.5);
    vec3 cool = tube(under, 1.0, ground.r * 0.86 + 0.07);
    if (figure > 0.5 && sunlit(world + vec3(0.0, 0.3, 0.0), 0.0) < 0.5) cool *= vec3(0.62, 0.60, 0.74);
    ink = vec4(haze(cool, world), ground);
    return;
  }
  bool straw = row == ${id('thatch')};
  vec2 g = brush(straw ? at * vec2(1.0, 1.7) : at, far, straw ? 2.6 : 3.4);
  vec2 torn = bristle(at + 5.0, 4.0);
  float facing = dot(n, sun);
  float edge = figure * smoothstep(0.52, 0.86, 1.0 - abs(dot(n, normalize(eye - world))));
  float lit = step(0.05 + (g.r - 0.5) * 0.3 - edge * 0.62, facing);
  if (lit > 0.5) lit = sunlit(world + n * 0.09 + (vec3(torn.r, torn.g, g.g) - 0.5) * mix(0.5, 0.16, figure), 0.0);
  lit = max(lit, step(0.3 + g.g * 0.3, edge) * step(-0.62, facing));
  float v = g.r * 0.9 + 0.05;
  if (row == ${id('glass')}) {
    vec3 ray = normalize(world - eye);
    vec3 back = reflect(ray, n);
    float flare = dot(normalize(back.xz), normalize(sun.xz));
    lit = step(0.35 + (g.r - 0.5) * 0.7, flare);
    v = lit > 0.5 ? clamp((flare - 0.3) * 1.2 + (g.g - 0.5) * 0.3, 0.0, 1.0) : g.r;
  }
  vec3 tone = tube(row, 1.0 - lit, v);
  tone *= 0.96 + 0.08 * g.g;
  ink = vec4(haze(tone, world), ground);
}`

export const LEAF_AT = `${HEAD}
layout(location = 0) in vec2 corner;
layout(location = 1) in vec4 place;
layout(location = 2) in vec4 face;
layout(location = 3) in vec4 make;
layout(location = 4) in vec4 root;
uniform mat4 view;
uniform vec3 right;
uniform vec3 up;
uniform float share;
uniform float total;
uniform float gust;
uniform mat4 move;
uniform float drop;
uniform sampler2D heights;
out vec2 at;
out vec3 world;
flat out vec3 tone;
flat out float key;
flat out float ground;
${MORPH}${LEVEL}
void main() {
  float big = length(move[1].xyz);
  vec3 stand = (move * vec4(place.xyz, 1.0)).xyz;
  vec3 turned = mat3(move) * face.xyz / max(big, 1e-4);
  float rank = float(gl_InstanceID) / total;
  float keep = share >= 1.0 ? 1.0 : 1.0 - smoothstep(share * 0.8, share, rank);
  float seed = face.w;
  key = seed;
  vec2 jag = vec2(hash(vec2(seed * 91.0, corner.x + corner.y * 3.0)), hash(vec2(corner.y - corner.x * 5.0, seed * 57.0))) - 0.5;
  vec2 c = corner * (1.0 + jag * 0.62) + jag.yx * 0.2;
  at = corner;
  float turn = make.z;
  c = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * (c * vec2(1.0, make.y));
  float clear = smoothstep(0.5, 3.0 + place.w * 1.6, length(stand - eye));
  float petal = step(0.01, root.w) * step(${id('red')}, make.x) * step(make.x, ${id('white')});
  float grow = clear * big * place.w * 0.5 * keep * (1.0 + petal * swell * 0.8) / sqrt(max(share, 0.08));
  float sway = make.w * gust * (sin(beat * 1.7 + place.x * 0.21 + place.z * 0.13) + 0.5 * sin(beat * 3.1 + seed * 6.3));
  vec3 middle = stand + vec3(sway, sway * 0.2, sway * 0.6);
  world = middle + (right * c.x + up * c.y) * grow + turned * grow * 0.12;
  ground = root.w > 0.0 ? 0.0 : 1.0;
  float facing = dot(normalize(turned + 1e-4), sun);
  float lit = step(0.02 + (seed - 0.5) * 0.3, facing) * step(0.1, length(turned));
  if (lit > 0.5) lit = sunlit(middle + turned * place.w * 0.35 + sun * place.w * 0.7, 0.0);
  float v = fract(seed * 7.13);
  if (lit < 0.5 && (face.y > 0.45 || make.x == ${id('pine')}) && fract(seed * 31.7) < 0.15) { lit = 1.0; facing = 0.0; v *= 0.6; }
  v = lit > 0.5 ? clamp(v * 0.72 + facing * 0.30, 0.0, 1.0) : v * 0.9;
  tone = haze(tube(make.x, 1.0 - lit, v), middle);
  gl_Position = view * vec4(morph(world, root), 1.0);
}`

export const MEADOW_AT = `${HEAD}
layout(location = 0) in vec2 corner;
uniform mat4 view;
uniform vec3 right;
uniform sampler2D fields;
uniform sampler2D map;
uniform sampler2D heights;
uniform float side;
uniform float gap;
out vec2 at;
out vec3 world;
flat out vec3 tone;
flat out float key;
flat out float ground;
${LEVEL}
void main() {
  float id = float(gl_InstanceID);
  vec2 cell = vec2(mod(id, side), floor(id / side));
  vec2 home = floor(eye.xz / gap);
  cell = home + mod(cell - home, side) - side * 0.5;
  key = hash(cell * 0.13 + 3.0);
  float other = hash(cell * 0.31 + 11.0);
  vec2 p = (cell + 0.5 + vec2(key, other) - 0.5) * gap;
  vec2 uv = p / ${SPAN.toFixed(1)} + 0.5;
  float row = floor(textureLod(fields, uv, 0.0).r * 255.0 + 0.5);
  vec4 marks = textureLod(map, uv, 0.0);
  float far = length(p - eye.xz) / (side * gap * 0.5);
  float fade = smoothstep(1.0, 0.72, far);
  vec2 shape = vec2(0.0);
  if (row == ${id('pasture')}) shape = vec2(0.052, 0.17 + 0.28 * other * other);
  if (row == ${id('wheat')}) shape = vec2(0.062, 0.72 + 0.26 * other);
  if (row == ${id('heath')}) shape = vec2(0.085, 0.24 + 0.3 * other);
  if (row == ${id('floor')}) shape = vec2(0.08, 0.2 + 0.3 * other * other);
  if (marks.r > 0.42 || marks.g > 0.2) shape *= 0.0;
  else if (marks.r > 0.05) shape.y = min(shape.y, 0.34);
  float y = level(p);
  if (abs(level(p + vec2(1.0, 0.0)) - y) + abs(level(p + vec2(0.0, 1.0)) - y) > 0.9 || y < 5.0) shape *= 0.0;
  float patchy = 0.45 + 1.1 * hash(floor(p / 1.1 + hash(floor(p / 2.3)) * 2.0));
  if (row != ${id('wheat')}) shape *= vec2(1.0, patchy);
  shape *= fade;
  float gust = sin(beat * 1.3 - p.x * 0.16 - p.y * 0.07) * 0.6 + 0.4 * sin(beat * 2.3 + p.y * 0.4 + key * 4.0);
  at = corner;
  ground = 1.0;
  float up = corner.y * 0.5 + 0.5;
  vec2 c = corner * vec2(1.25 - up * 1.05, 1.0);
  vec3 foot = vec3(p.x, y - 0.04, p.y);
  world = foot + right * c.x * shape.x + vec3(0.0, up * shape.y, 0.0) + (vec3(0.7, 0.0, 0.35) * gust + right * (other - 0.5) * 2.6) * up * up * shape.y * 0.32;
  float lit = sunlit(foot + vec3(0.0, 0.35, 0.0), 0.0);
  float v = clamp(fract(key * 9.7) * 0.8 + 0.18 * gust, 0.0, 1.0);
  tone = haze(tube(row, 1.0 - lit, v), foot);
  gl_Position = view * vec4(world, 1.0);
}`

export const LEAF = `${HEAD}
uniform sampler2D grain;
in vec2 at;
in vec3 world;
flat in vec3 tone;
flat in float key;
flat in float ground;
out vec4 ink;
void main() {
  vec2 hair = texture(grain, vec2(at.y * 0.16, at.x * 0.11) + key * 7.0).rg;
  if (abs(at.y) > 0.66 + hair.g * 0.5) discard;
  ink = vec4(tone * (0.94 + 0.12 * hair.r), ground);
}`

export const CROOK_AT = `#version 300 es
in vec3 point;
uniform mat4 view;
uniform vec3 right;
uniform vec4 stand;
uniform float pose;
out vec2 uv;
out vec3 world;
void main() {
  vec2 cell = vec2(point.x * 0.5 + 0.5, point.y * 0.5 + 0.5);
  uv = vec2((mod(pose, 4.0) + cell.x) / 4.0, (floor(pose / 4.0) + 1.0 - cell.y) / 2.0);
  float metre = stand.w / 440.0;
  vec3 flat_right = normalize(vec3(right.x, 0.0, right.z));
  world = stand.xyz + flat_right * point.x * 192.0 * metre + vec3(0.0, (cell.y * 512.0 - 14.0) * metre, 0.0);
  gl_Position = view * vec4(world, 1.0);
}`

export const CROOK = `${HEAD}
uniform sampler2D figure;
in vec2 uv;
in vec3 world;
out vec4 ink;
void main() {
  vec4 c = texture(figure, uv);
  if (c.a < 0.5) discard;
  ink = vec4(haze(min(vec3(1.0), c.rgb / c.a), world), 0.0);
}`

export const SKY_AT = `#version 300 es
in vec3 point;
uniform vec3 right;
uniform vec3 up;
uniform vec3 ahead;
uniform vec3 lens;
out vec3 ray;
void main() { ray = ahead + right * point.x * lens.x + up * (point.y + lens.z) * lens.y; gl_Position = vec4(point.xy, 1.0, 1.0); }`

export const SKY = `${HEAD}
uniform sampler2D sky;
uniform vec3 disc;
uniform sampler2D grain;
in vec3 ray;
out vec4 ink;
const float TURN = 6.2831853;
void main() {
  vec3 d = normalize(ray);
  float az = atan(d.x, -d.z);
  float home = atan(disc.x, -disc.z);
  float high = asin(clamp(d.y, -1.0, 1.0)) + max(0.0, eye.y) / 4900.0;
  vec2 g = texture(grain, vec2(az, high) * vec2(2.6, 3.0)).rg - 0.5;
  vec2 fine = texture(grain, vec2(high, az) * vec2(3.0, 5.0)).rg - 0.5;
  float calm = smoothstep(0.0, 0.10, high);
  float u = 0.2224 + (az - home + (g.x * 0.007 + fine.x * 0.004) * calm) / TURN;
  float v = 1.0 - (high + (g.y * 0.004 + fine.y * 0.003) * calm) / (TURN * 986.0 / 3072.0);
  u = fract(u);
  float seam = smoothstep(0.03, 0.0, u) ;
  vec3 tone = textureLod(sky, vec2(u, clamp(v, 0.0, 0.998)), 0.0).rgb;
  vec3 wrap = textureLod(sky, vec2(0.998 - u * 0.2, clamp(v, 0.0, 0.998)), 0.0).rgb;
  tone = mix(tone, wrap, step(fine.x + 0.5, seam));
  ink = vec4(tone, 1.0);
}`

export const PRINT = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D page;
uniform sampler2D isle;
uniform sampler2D bare;
uniform sampler2D deep;
uniform sampler2D first;
uniform sampler2D goods;
uniform sampler2D grain;
uniform mat4 home;
uniform vec3 eye;
uniform vec3 crop;
uniform float hold;
uniform float whole;
uniform float close;
uniform float drop;
uniform vec2 size;
uniform vec3 sun;
uniform float grade;
in vec3 ray;
const vec2 WINGED = vec2(1536.0 / 2048.0, 1.0);
vec2 winged(vec2 at) { return (at - 0.5) * WINGED + 0.5; }
${MORPH}
float away(float d, float near) { return 2.0 * 5200.0 * near / (5200.0 + near - (d * 2.0 - 1.0) * (5200.0 - near)); }
float dots(vec2 px, float tone) {
  vec2 cell = fract(mat2(0.866, 0.5, -0.5, 0.866) * px / 5.4) - 0.5;
  float want = sqrt(clamp(tone, 0.0, 1.0)) * 0.74;
  float soft = 0.62 * 1440.0 / (5.4 * size.x);
  return smoothstep(want + soft, want - soft, length(cell)) * step(0.004, tone);
}
out vec4 ink;
void main() {
  vec2 uv = gl_FragCoord.xy / size;
  vec4 seen = texture(page, uv);
  vec3 tone = seen.rgb;
  if (grade > 0.0) {
    vec2 px = gl_FragCoord.xy * 1440.0 / size.x;
    float toward = max(0.0, dot(normalize(ray), sun));
    float glow = pow(toward, 7.0);
    float light = dot(tone, vec3(0.3, 0.55, 0.15));
    float core = smoothstep(0.985, 0.94, toward);
    tone = mix(tone, vec3(1.0, 0.66, 0.36), glow * 0.26 * core * grade);
    tone = mix(tone, vec3(1.0, 0.80, 0.46), dots(px, (glow - 0.12) * 0.75) * 0.24 * core * grade);
    float under = smoothstep(0.42, 0.0, uv.y) * 0.5 + smoothstep(0.30, 0.0, min(uv.x, 1.0 - uv.x)) * 0.32;
    tone *= mix(vec3(1.0), vec3(0.56, 0.48, 0.84), clamp(under, 0.0, 1.0) * grade * (1.0 - 0.55 * smoothstep(0.5, 0.9, light)));
    tone = mix(tone, vec3(0.13, 0.05, 0.34), dots(px + 2.7, (under - 0.30) * 0.55 * (1.0 - light)) * 0.34 * grade);
  }
  if (hold > 0.0) {
    float d = texture(deep, uv).r;
    vec3 p = eye + ray * (d >= 1.0 ? (ray.y < -0.001 ? min(9000.0, -eye.y / ray.y) : 9000.0) : away(d, close));
    vec3 o = p;
    if (d < 1.0) for (int i = 0; i < 4; i += 1) o.xz = p.xz - slide(o.xz) * swell;
    if (d < 1.0) p.xz += slide(o.xz) * (1.0 - swell);
    vec4 q = home * vec4(p, 1.0);
    vec2 at = vec2(q.x / q.w * 0.5 + 0.5, 0.5 - q.y / q.w * 0.5);
    if (at.y < 0.004) at.y = 0.004 + 0.044 * abs(fract((0.004 - at.y) / 0.088 + 0.5) * 2.0 - 1.0);
    float g = texture(grain, o.xz / 90.0).r;
    float there = step(max(abs(at.x - 0.5), abs(at.y - 0.5)), 0.499) * step(0.0, q.w);
    float hidden = d >= 1.0 || p.y < 0.8 ? 0.0 : smoothstep(26.0, 70.0, q.w - away(texture(first, vec2(at.x, 1.0 - at.y)).r, 20.0));
    float keep = smoothstep(g * 0.55, g * 0.55 + 0.45, hold) * there * (1.0 - hidden * (1.0 - whole));
    vec3 painted = mix(texture(bare, at).rgb, texture(isle, at).rgb, whole);
    tone = mix(tone, painted, keep * mix(whole, 1.0, seen.a));
  }
  if (drop < 1.0) {
    vec2 at = vec2((uv.x - 0.5) * crop.x + 0.5, 1.0 - uv.y * crop.y);
    at = (at - vec2(0.5, 1.0)) / (1.0 + drop * 0.7) + vec2(0.5, 1.0);
    at.y -= drop * drop * 0.6;
    at = winged(at);
    if (all(greaterThan(at, vec2(0.0))) && all(lessThan(at, vec2(1.0)))) { vec4 near = texture(goods, at); tone = tone * (1.0 - near.a) + near.rgb; }
  }
  ink = vec4(tone, 1.0);
}`

export const SEA_AT = `${HEAD}
in vec3 point;
uniform mat4 view;
out vec3 world;
void main() { world = vec3(eye.x + point.x, 0.0, eye.z + point.z); gl_Position = view * vec4(world, 1.0); }`

export const SEA = `${HEAD}${GRAIN}
in vec3 world;
uniform vec3 disc;
out vec4 ink;
void main() {
  float far = length(world - eye);
  vec2 ray = normalize(world.xz - eye.xz);
  vec2 home = normalize(disc.xz);
  vec2 side = vec2(-home.y, home.x);
  float turned = abs(dot(ray, side)) + (hash(floor(world.xz / 26.0)) - 0.5) * 0.12;
  vec2 across = vec2(dot(world.xz, side), dot(world.xz, home) * 1.3);
  vec2 flow = (turned > 0.71 ? across.yx * vec2(1.0, 1.3) + 31.0 : across) + vec2(beat * 0.5, beat * 0.22);
  vec2 g = brush(flow, far * 1.1, 30.0);
  float toward = dot(ray, home);
  float aloft = smoothstep(30.0, 420.0, eye.y);
  float warm = (smoothstep(0.35, 1.0, toward) * 0.86 + 0.10) * mix(1.0, smoothstep(0.55, 0.0, abs(ray.x * home.y - ray.y * home.x)) * 0.8 + 0.06, aloft);
  float lit = step(g.r, warm * 0.82);
  float row = ${id('sea')};
  float v = fract(g.r * 3.7 + g.g * 0.12);
  float column = abs(ray.x * home.y - ray.y * home.x);
  float gleam = smoothstep(mix(0.17, 0.09, aloft), 0.0, column) * step(0.0, toward);
  if (g.r < gleam * 0.86) { row = ${id('glint')}; lit = 1.0; }
  vec3 tone = tube(row, 1.0 - lit, v);
  ink = vec4(mix(tone, haze(tone, world), 0.55), 1.0);
}`
