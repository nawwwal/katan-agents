const HEAD = `#version 300 es
precision highp float;
precision highp int;
`

export const MOVE = `${HEAD}
in vec3 point;
in vec3 seed;
uniform mat4 view;
uniform vec3 shift;
uniform vec3 pivot;
uniform float swing;
uniform float heave;
uniform float nod;
out vec3 rest;
out vec3 here;
void main() {
  rest = seed;
  here = point;
  vec3 p = point - pivot;
  p.xy = mat2(cos(swing), sin(swing), -sin(swing), cos(swing)) * p.xy;
  p += pivot + shift;
  p.y += heave + nod * (point.z - 7.0);
  gl_Position = view * vec4(p, 1.0);
}`

export const NEARBY = `${HEAD}
in vec3 rest;
in vec3 here;
out vec4 ink;
uniform mat4 land;
uniform vec4 crop;
uniform vec2 tile;
uniform vec2 size;
uniform sampler2D atlas;
uniform sampler2D grain;
uniform float smear;
uniform vec3 run;
uniform float bend;
uniform float sway;
uniform float clock;
uniform float gust;
uniform float spin;
uniform float whirl;
uniform float wheels;
uniform float glow;
uniform float open;
vec2 painted(vec3 at) {
  vec4 q = land * vec4(at, 1.0);
  return vec2(q.x / q.w * 0.5 + 0.5, 0.5 - q.y / q.w * 0.5) * vec2(1536.0, 1024.0);
}
vec2 slopeX;
vec2 slopeY;
vec4 dip(vec2 px) {
  if (open > 0.5) px.x = 1536.0 - abs(mod(px.x, 3072.0) - 1536.0);
  if (wheels > 0.5) px = vec2(abs(px.x), 1024.0 - abs(1024.0 - px.y));
  vec2 off = px - crop.xy;
  vec4 held = textureGrad(atlas, (clamp(off, vec2(-2.0), crop.zw + 2.0) + tile) / size, slopeX, slopeY);
  if (open < 0.5 && (any(lessThan(off, vec2(-1.0))) || any(greaterThan(off, crop.zw + 1.0)))) held.a = 0.0;
  return held;
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.547); }
vec3 root;
vec3 scattered() {
  vec2 at = here.zy / vec2(0.62, 0.5) + 0.22 * vec2(sin(here.y * 9.0 + here.z * 3.0), sin(here.z * 11.0));
  vec2 best = vec2(0.0);
  float near = 9.0;
  for (int i = 0; i < 9; i += 1) {
    vec2 cell = floor(at) + vec2(float(i % 3) - 1.0, float(i / 3) - 1.0);
    vec2 off = cell + 0.15 + 0.7 * vec2(hash(cell), hash(cell + 9.0)) - at;
    float far = dot(off, off);
    if (far < near) { near = far; best = cell; }
  }
  float low = 4.98 + 0.93 * max(rest.y, 0.0);
  float slid = rest.z + (hash(best + 3.0) - 0.5) * 3.4;
  slid = low + abs(slid - low);
  return rest + vec3(-0.062, 0.0, 1.0) * (slid - rest.z);
}
vec4 streak(vec4 under, float thick, float seed) {
  bool wall = bend > 0.0;
  float along = wall ? here.z : dot(here.xz, run.xy);
  vec2 way = wall ? run.xy * (mod(floor((bend - here.z) / 12.16), 2.0) < 0.5 ? -1.0 : 1.0) : run.xy;
  float force = wall ? smear * smoothstep(bend - 0.4, bend - 4.0, here.z) : smear;
  float across = run.z > 0.5 ? here.x : here.y;
  float strand = floor(across / thick + seed + 0.35 * sin(along * 0.9 + across * 2.0));
  float span = 1.1 + 2.6 * hash(vec2(strand, seed));
  float k = along / span + hash(vec2(strand, seed + 4.0));
  float cell = floor(k);
  float show = smoothstep(0.0, 0.08, force * 0.9 - hash(vec2(strand + seed, cell)));
  float inner = fract(across / thick + seed + 0.35 * sin(along * 0.9 + across * 2.0));
  float dry = texture(grain, vec2(across * 0.9, along * 0.05)).g;
  float body = smoothstep(0.0, 0.12, inner) * smoothstep(1.0, 0.88, inner) * smoothstep(dry * 0.5, dry * 0.5 + 0.05, min(fract(k), 1.0 - fract(k)) * 2.0);
  float mid = (cell + 0.5 - hash(vec2(strand, seed + 4.0))) * span;
  vec3 from = root;
  from.xz += way * (mid - along);
  from.z = max(from.z, 4.96);
  vec4 held = dip(painted(from));
  return mix(under, held, show * body);
}
vec4 turned(vec2 px, vec2 centre, vec2 reach) {
  vec2 p = (px - centre) / reach;
  vec4 sum = vec4(0.0);
  for (int i = 0; i < 9; i += 1) {
    float a = spin + whirl * (float(i) / 8.0 - 0.5);
    sum += dip(centre + mat2(cos(a), sin(a), -sin(a), cos(a)) * p * reach);
  }
  return sum / 9.0;
}
void main() {
  vec2 px = painted(rest);
  slopeX = clamp(dFdx(px), -24.0, 24.0) / size;
  slopeY = clamp(dFdy(px), -24.0, 24.0) / size;
  root = rest;
  if (sway > 0.0 && rest.x > 0.0 && distance(here, rest) > 0.02) { root = scattered(); px = painted(root); }
  if (sway > 0.0) {
    float up = max(0.0, rest.y - 0.5);
    float roll = sin(clock * 1.5 - rest.x * 0.55 - rest.z * 0.35) * 0.6 + sin(clock * 2.7 + rest.x * 1.3) * 0.25 + sin(clock * 0.43 + rest.z * 0.2) * 0.5;
    px.x -= sway * (up * up * (roll + gust * 3.4)) / max(0.6, rest.z * 0.12);
  }
  vec4 own;
  if (smear > 0.02) {
    own = streak(streak(dip(px), 0.21, 1.0), 0.09, 7.0);
    if (open > 0.5) own.a = dip(px).a;
  } else own = dip(px);
  if (wheels > 0.5 && whirl + abs(spin) > 0.0005) {
    float near = length((px - vec2(179.0, 784.0)) / vec2(55.0, 196.0));
    float far = length((px - vec2(374.0, 742.0)) / vec2(13.0, 88.0));
    if (near < 1.02) own = mix(own, turned(px, vec2(179.0, 784.0), vec2(55.0, 196.0)), smoothstep(1.02, 0.97, near));
    if (far < 1.02) own = mix(own, turned(px, vec2(374.0, 742.0), vec2(13.0, 88.0)), smoothstep(1.02, 0.94, far));
  }
  if (own.a < 0.01) discard;
  vec3 lit = own.rgb * (1.0 + 0.32 * glow) + vec3(0.16, 0.07, 0.0) * glow;
  ink = vec4(clamp(lit, 0.0, 1.0) * own.a, own.a);
}`

export const YONDER = `${HEAD}
in vec3 point;
uniform mat4 view;
out vec3 rest;
void main() { rest = point; gl_Position = view * vec4(point, 1.0); }`

export const DISTANCE = `${HEAD}
in vec3 rest;
out vec4 ink;
uniform mat4 land;
uniform vec4 frame;
uniform float zoom;
uniform float clock;
uniform float live;
uniform sampler2D far;
uniform sampler2D sea;
uniform sampler2D grain;
const vec3 SAILS[6] = vec3[6](vec3(456.0, 249.0, 26.0), vec3(1112.0, 566.0, 58.0), vec3(961.0, 535.0, 30.0), vec3(1004.0, 520.0, 34.0), vec3(1300.0, 505.0, 46.0), vec3(168.0, 306.0, 48.0));
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.547); }
void main() {
  vec4 q = land * vec4(rest, 1.0);
  vec2 px = vec2(q.x / q.w * 0.5 + 0.5, 0.5 - q.y / q.w * 0.5) * vec2(1536.0, 1024.0);
  px = (px - vec2(820.0, 203.0)) / zoom + vec2(820.0, 203.0);
  if (live > 0.0) for (int i = 0; i < 6; i += 1) {
    vec3 boat = SAILS[i];
    vec2 off = px - boat.xy;
    float hold = live * (1.0 - smoothstep(boat.z * 0.55, boat.z * 1.15, length(off + vec2(0.0, boat.z * 0.5))));
    float tip = sin(clock * (0.8 + 0.07 * float(i)) + float(i) * 2.1) * 0.045 * hold;
    px = boat.xy + mat2(cos(tip), sin(tip), -sin(tip), cos(tip)) * off - vec2(0.0, sin(clock * 0.9 + float(i) * 1.7) * 1.1 * hold);
  }
  vec2 uv = (px / vec2(1536.0, 1024.0) - frame.xy) / frame.zw;
  vec3 colour = texture(far, uv).rgb;
  vec2 place = live > 0.0 ? texture(sea, uv).rg * live : vec2(0.0);
  float wet = place.r;
  if (place.g > 0.01) {
    vec2 ray = px - vec2(383.0, 192.0);
    float calm = place.g * smoothstep(44.0, 150.0, length(ray));
    float bristle = texture(grain, px * vec2(0.0009, 0.0021)).r;
    float turn = clock / 11.0;
    float one = fract(turn), two = fract(turn + 0.5);
    vec2 slide = ray * 0.17 + vec2(46.0, -9.0);
    vec2 a = (px - slide * (one - 0.5) * calm) / vec2(1536.0, 1024.0);
    vec2 b = (px - slide * (two - 0.5) * calm) / vec2(1536.0, 1024.0);
    vec3 first = texture(far, (a - frame.xy) / frame.zw).rgb;
    vec3 second = texture(far, (b - frame.xy) / frame.zw).rgb;
    float share = abs(one - 0.5) * 2.0;
    vec3 sky = mix(first, second, smoothstep(bristle - 0.10, bristle + 0.10, share * 1.2 - 0.1));
    float wide = atan(ray.y, ray.x);
    float shaft = sin(wide * 17.0 + clock * 0.13) * 0.5 + sin(wide * 29.0 - clock * 0.09) * 0.5;
    sky += vec3(0.13, 0.08, 0.01) * smoothstep(0.35, 0.6, shaft) * exp(-length(ray) / 520.0);
    colour = mix(colour, sky, smoothstep(0.0, 0.5, place.g));
  }
  if (wet > 0.01) {
    float deep = max(0.0, px.y - 203.0);
    float rung = log(1.0 + deep * 0.0058) / 0.014;
    float row = floor(rung);
    float slide = px.x / (9.0 + (exp((row + 0.5) * 0.014) - 1.0) * 9.5) + hash(vec2(row, 3.0)) * 17.0 + clock * (0.18 + 0.2 * hash(vec2(row, 9.0)));
    vec2 id = vec2(floor(slide), row);
    float life = clock * (0.35 + 0.5 * hash(id + 5.0)) + hash(id) * 6.0;
    float pulse = smoothstep(0.72, 1.0, sin(fract(life) * 3.14159)) * step(0.62, hash(id + floor(life)));
    vec2 inner = vec2(fract(slide), fract(rung));
    float rough = texture(grain, vec2(px.x * 0.006 + hash(id), px.y * 0.05)).g;
    float thin = abs(inner.y - 0.5) * 2.0;
    float ends = 1.0 - pow(abs(inner.x * 2.0 - 1.0), 1.6);
    float dab = smoothstep(0.0, 0.14, ends * (0.45 + 0.75 * rough) - thin * 0.62);
    float path = exp(-abs(px.x - 383.0) / (60.0 + deep * 0.5));
    vec3 away = texture(far, uv + vec2((hash(id + 2.0) - 0.5) * 0.03, (hash(id + 7.0) - 0.5) * 0.008)).rgb;
    colour = mix(colour, away, wet * smoothstep(0.45, 0.95, sin(fract(life * 0.7) * 3.14159)) * 0.5 * dab);
    colour = mix(colour, mix(vec3(1.0, 0.58, 0.74), vec3(1.0, 0.9, 0.62), clamp(path * 1.4, 0.0, 1.0)), wet * pulse * dab * (0.3 + 0.7 * path));
  }
  ink = vec4(colour, 1.0);
}`

export const CLOSE = `${HEAD}
in vec2 uv;
out vec4 ink;
uniform sampler2D now;
uniform sampler2D next;
uniform sampler2D grain;
uniform float tear;
uniform float ratio;
uniform vec2 solid;
uniform float flash;
vec3 struck(vec3 c) {
  float light = dot(c, vec3(0.3, 0.55, 0.15));
  vec3 low = flash > 1.5 ? vec3(0.16, 0.05, 0.42) : vec3(0.10, 0.05, 0.40);
  vec3 high = flash > 1.5 ? vec3(1.0, 0.80, 0.30) : vec3(1.0, 0.24, 0.42);
  return mix(low, light > 0.66 ? vec3(1.0, 0.95, 0.80) : high, step(0.40, light));
}
void main() {
  if (tear <= 0.0) { vec3 only = texture(now, uv).rgb; ink = vec4(flash > 0.5 ? struck(only) : only, 1.0) * solid.x; return; }
  vec4 mark = texture(grain, uv * vec2(0.62 * ratio, 0.62));
  float gate = tear * 1.24 - 0.12;
  float lead = smoothstep(mark.r - 0.012, mark.r + 0.012, gate);
  float drag = smoothstep(0.32, 0.0, mark.r - gate) * (1.0 - lead);
  vec2 along = normalize(vec2(1.0, 0.24));
  vec4 before = vec4(texture(now, uv - along * drag * 0.10 * (0.4 + mark.g)).rgb, 1.0) * solid.x;
  float fresh = smoothstep(0.26, 0.0, gate - mark.r) * lead;
  vec4 after = vec4(texture(next, uv + along * fresh * 0.08 * (0.4 + mark.g)).rgb, 1.0) * solid.y;
  float lip = smoothstep(0.045, 0.0, abs(mark.r - gate)) * step(0.45, mark.g) * 0.75;
  ink = mix(mix(before, after, lead), vec4(1.0, 0.86, 0.56, 1.0), lip * max(solid.x, solid.y));
}`
