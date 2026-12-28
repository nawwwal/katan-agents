const HEAD = `#version 300 es
precision highp float;
precision highp int;
`

export const PLACE = `${HEAD}
in vec3 point;
uniform mat4 view;
uniform float lead;
out vec3 spot;
out vec3 rest;
void main() {
  rest = point;
  spot = point;
  gl_Position = view * vec4(point, 1.0);
  gl_Position.z -= 0.24 * lead / (1.0 - lead);
}`

export const SHADOW = `${HEAD}
in vec3 rest;
uniform mat4 land;
uniform vec4 crop;
uniform vec2 tile;
uniform vec2 size;
uniform float plated;
uniform float beyond;
uniform float trust;
uniform sampler2D atlas;
void main() {
  vec4 q = land * vec4(rest, 1.0);
  vec2 px = vec2(q.x / q.w * 0.5 + 0.5, 0.5 - q.y / q.w * 0.5) * vec2(1536.0, 1024.0);
  if (plated < 0.5) return;
  if (trust > 0.5 && q.w > 0.05) px.x = 1536.0 - abs(mod(px.x, 3072.0) - 1536.0);
  if (q.w > 0.0 && px.x >= 0.0 && px.x <= 1536.0 && px.y >= 0.0 && px.y <= 1024.0) {
    vec2 at = px - crop.xy;
    if (at.x < 0.0 || at.y < 0.0 || at.x > crop.z || at.y > crop.w) discard;
    if (textureLod(atlas, (at + tile) / size, 0.0).a < 0.5) discard;
  } else if (beyond < 0.5) discard;
}`

export const LAY = `${HEAD}
in vec3 spot;
in vec3 rest;
out vec4 ink;
uniform mat4 land;
uniform vec4 crop;
uniform vec2 tile;
uniform vec2 size;
uniform float plated;
uniform float beyond;
uniform float trust;
uniform float loose;
uniform vec3 base;
uniform sampler2D atlas;
uniform sampler2D grain;
uniform mat4 viewA;
uniform mat4 viewB;
uniform sampler2D tintA;
uniform sampler2D tintB;
uniform highp sampler2D deepA;
uniform highp sampler2D deepB;
uniform highp sampler2D deepL;
uniform mat4 viewC;
uniform sampler2D tintC;
uniform highp sampler2D deepC;
uniform float extra;
uniform float lead;
uniform vec2 role;
uniform float turn;
uniform vec2 afar;
const float FAR = 1400.0;
const float NEAR = 0.12;
float line(float d) { return 2.0 * FAR * NEAR / (FAR + NEAR - (d * 2.0 - 1.0) * (FAR - NEAR)); }
float open(sampler2D deep, vec2 uv, float w) {
  float clear = 1.0;
  w *= 1.0 - lead;
  vec2 e = vec2(2.2 / 1536.0, 2.2 / 1024.0);
  for (int i = 0; i < 5; i += 1) {
    vec2 o = i == 0 ? vec2(0.0) : i == 1 ? vec2(e.x, 0.0) : i == 2 ? vec2(-e.x, 0.0) : i == 3 ? vec2(0.0, e.y) : vec2(0.0, -e.y);
    float near = line(textureLod(deep, uv + o, 0.0).r);
    clear = min(clear, 1.0 - smoothstep(near * 1.02 + 0.10, near * 1.04 + 0.22, w));
  }
  return clear;
}
float framed(vec2 uv, float w, float loosely) {
  if (w < 0.05) return 0.0;
  vec2 edge = min(uv, 1.0 - uv);
  float n = textureLod(grain, uv * vec2(2.2, 1.5) + 0.37, 0.0).r * loosely * 0.2;
  return smoothstep(n, n + 0.012, min(edge.x, edge.y));
}
void main() {
  vec4 q = land * vec4(rest, 1.0);
  vec2 luv = vec2(q.x, q.y) / q.w * 0.5 + 0.5;
  vec2 px = vec2(luv.x, 1.0 - luv.y) * vec2(1536.0, 1024.0);
  float outside = 0.0;
  if (trust > 0.5 && q.w > 0.05) { outside = step(px.x, 0.0) + step(1536.0, px.x); px.x = 1536.0 - abs(mod(px.x, 3072.0) - 1536.0); }
  bool within = q.w > 0.05 && px.x >= 0.0 && px.x <= 1536.0 && px.y >= 0.0 && px.y <= 1024.0;
  vec2 at = clamp(px - crop.xy, vec2(-2.0), crop.zw + 2.0);
  vec2 dx = clamp(dFdx(px), -64.0, 64.0) / size;
  vec2 dy = clamp(dFdy(px), -64.0, 64.0) / size;
  vec4 own = textureGrad(atlas, (at + tile) / size, dx, dy);
  bool boxed = all(greaterThanEqual(px - crop.xy, vec2(0.0))) && all(lessThanEqual(px - crop.xy, crop.zw));
  float alpha = 1.0;
  if (plated > 0.5) alpha = within ? (boxed ? own.a : 0.0) : beyond;
  if (alpha < 0.01) discard;
  if (loose > 0.5) { ink = vec4(own.rgb, alpha) * vec4(vec3(alpha), 1.0); return; }
  float seenL = within && plated > 0.5 ? 1.0 : 0.0;
  float goodL = seenL * (1.0 - min(1.0, outside)) * (trust > 0.5 ? 1.0 : open(deepL, luv, q.w));
  vec4 a = viewA * vec4(rest, 1.0);
  vec4 b = viewB * vec4(rest, 1.0);
  vec2 ua = a.xy / a.w * 0.5 + 0.5;
  vec2 ub = b.xy / b.w * 0.5 + 0.5;
  vec3 colourA = textureGrad(tintA, vec2(ua.x, 1.0 - ua.y), dFdx(ua) * vec2(1.0, -1.0), dFdy(ua) * vec2(1.0, -1.0)).rgb;
  vec3 colourB = textureGrad(tintB, vec2(ub.x, 1.0 - ub.y), dFdx(ub) * vec2(1.0, -1.0), dFdy(ub) * vec2(1.0, -1.0)).rgb;
  float goodA = role.x > 0.5 ? framed(ua, a.w, afar.x) * open(deepA, ua, a.w) : goodL;
  float goodB = role.y > 0.5 ? framed(ub, b.w, afar.y) * open(deepB, ub, b.w) : goodL;
  if (role.x < 0.5 && afar.x > 0.0) goodA *= framed(luv, q.w, afar.x);
  if (role.y < 0.5 && afar.y > 0.0) goodB *= framed(luv, q.w, afar.y);
  if (role.x < 0.5) colourA = own.rgb;
  if (role.y < 0.5) colourB = own.rgb;
  vec2 mark = role.y > 0.5 ? ub : luv;
  float n = textureLod(grain, mark * vec2(2.2, 1.5), 0.0).r;
  float k = smoothstep(n - 0.06, n + 0.06, turn * 1.14 - 0.07);
  vec3 rough = base * (0.78 + 0.5 * textureLod(grain, rest.xz * 0.05 + rest.y * 0.09, 0.0).r);
  vec3 colour = mix(rough, own.rgb, seenL);
  if (extra > 0.5) {
    vec4 c = viewC * vec4(rest, 1.0);
    vec2 uc = c.xy / c.w * 0.5 + 0.5;
    colour = mix(colour, textureLod(tintC, vec2(uc.x, 1.0 - uc.y), 0.0).rgb, framed(uc, c.w, 1.0) * open(deepC, uc, c.w));
  }
  colour = mix(colour, colourB, goodB);
  colour = mix(colour, colourA, goodA);
  colour = mix(colour, colourB, goodB * k);
  ink = vec4(colour * alpha, alpha);
}`

export const SMOKE = `${HEAD}
in vec3 rest;
out vec4 ink;
uniform vec3 foot;
uniform vec2 tall;
uniform float beat;
uniform float alive;
uniform sampler2D grain;
void main() {
  vec2 at = (rest.xy - foot.xy) / tall;
  float veil = 0.0;
  vec3 colour = vec3(0.0);
  for (int i = 0; i < 6; i += 1) {
    float age = fract(float(i) / 6.0 + beat * 0.11);
    vec2 heart = vec2(0.16 * sin(age * 5.0 + float(i) * 1.7) * age + age * age * 0.42, age * 0.92);
    vec2 away = (at - heart) * vec2(1.0, tall.y / tall.x);
    float wide = 0.11 + age * 0.26;
    float turn = atan(away.y, away.x) + float(i) * 1.3;
    float facet = 3.14159 / 3.5;
    float edge = length(away) * cos(mod(turn, facet) - facet * 0.5) / wide;
    float n = texture(grain, at * vec2(1.6, 0.9) + float(i) * 0.31).r;
    float seen = (1.0 - smoothstep(0.94, 1.0, edge + (n - 0.5) * 0.35)) * smoothstep(0.0, 0.1, n + 0.95 - age * 1.5) * smoothstep(0.0, 0.08, age);
    vec3 tone = away.x + away.y * 0.4 < -0.1 * wide ? vec3(1.0, 0.87, 0.62) : n > 0.5 ? vec3(0.98, 0.62, 0.66) : vec3(0.68, 0.45, 0.82);
    colour = mix(colour, tone, seen);
    veil = max(veil, seen * 0.72 * (1.0 - age * 0.5));
  }
  veil *= alive;
  if (veil < 0.02) discard;
  ink = vec4(colour * veil, veil);
}`

export const BACKDROP = `${HEAD}
in vec3 rest;
out vec4 ink;
uniform mat4 land;
uniform sampler2D atlas;
void main() {
  vec4 q = land * vec4(rest, 1.0);
  vec2 uv = vec2(q.x / q.w * 0.5 + 0.5, 0.5 - q.y / q.w * 0.5);
  ink = vec4(texture(atlas, uv).rgb, 1.0);
}`

export const ISLAND = `${HEAD}
in vec3 rest;
out vec4 ink;
uniform mat4 land;
uniform float truck;
uniform sampler2D isle;
uniform sampler2D goods;
uniform sampler2D under;
uniform sampler2D mask;
void main() {
  vec4 q = land * vec4(rest, 1.0);
  vec2 uv = vec2(q.x / q.w * 0.5 + 0.5, 0.5 - q.y / q.w * 0.5);
  if (truck < 0.5 && (uv.x < 0.0 || uv.x > 1.0)) discard;
  vec3 m = texture(mask, clamp(uv, 0.001, 0.999)).rgb;
  vec3 c = texture(isle, uv).rgb;
  if (truck > 0.5) {
    vec4 g = texture(goods, uv);
    float alpha = max(m.g, g.a);
    if (alpha < 0.01) discard;
    ink = vec4(mix(c, g.rgb / max(g.a, 0.001), g.a) * alpha, alpha);
  } else {
    if (m.r < 0.01) discard;
    vec3 u = texture(under, vec2(uv.x, clamp((uv.y * 1024.0 - 640.0) / 260.0, 0.0, 1.0))).rgb;
    ink = vec4(mix(c, u, smoothstep(0.0, 0.3, m.g)) * m.r, m.r);
  }
}`

export const EAR_PLACE = `${HEAD}
in vec3 point;
in vec4 seed;
uniform mat4 view;
uniform float gust;
out vec2 uv;
out float lit;
void main() {
  vec3 p = vec3(seed.x + point.x * seed.w * 1.5, seed.y + point.y * seed.w, seed.z);
  p.x += point.y * point.y * (0.10 + 0.12 * sin(gust * 2.1 + seed.x * 0.5 + seed.z * 0.35));
  uv = vec2(point.x + 0.5, 1.0 - point.y);
  lit = 0.86 + 0.28 * fract(seed.x * 3.7 + seed.z * 1.3);
  gl_Position = view * vec4(p, 1.0);
}`

export const EAR = `${HEAD}
in vec2 uv;
in float lit;
out vec4 ink;
uniform sampler2D atlas;
void main() {
  vec4 c = texture(atlas, uv);
  c.a *= smoothstep(1.0, 0.8, uv.y);
  if (c.a < 0.04) discard;
  ink = vec4(c.rgb * lit * c.a, c.a);
}`

export const COVER = `${HEAD}
in vec3 point;
out vec2 uv;
void main() { uv = point.xy * 0.5 + 0.5; gl_Position = vec4(point.xy, 0.0, 1.0); }`

export const FINISH = `${HEAD}
in vec2 uv;
out vec4 ink;
uniform sampler2D now;
uniform sampler2D next;
uniform sampler2D grain;
uniform float tear;
uniform float rush;
uniform vec2 heart;
uniform float ratio;
vec3 swept(sampler2D scene, vec2 at) {
  vec3 clear = texture(scene, at).rgb;
  if (rush < 0.002) return clear;
  vec2 away = at - heart;
  float far = length(away * vec2(ratio, 1.0));
  float round = atan(away.y, away.x * ratio) * 0.15915;
  float bristle = texture(grain, vec2(round * 3.0, 0.31)).g * 0.6 + texture(grain, vec2(round * 9.0, 0.77)).g * 0.4;
  float reach = rush * smoothstep(0.22, 1.0, far) * (0.35 + 1.1 * bristle);
  float band = far * 5.0 + texture(grain, vec2(round * 5.0, 0.13)).r * 3.0;
  float hair = texture(grain, vec2(round * 7.0, floor(band) * 0.173)).r;
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 4; i += 1) sum += texture(scene, at - away * reach * (hair * 0.62 + float(i) * 0.035)).rgb;
  return mix(clear, sum * 0.25, smoothstep(0.03, 0.12, reach) * smoothstep(0.0, 0.12, fract(band)) * smoothstep(1.0, 0.7, fract(band)));
}
void main() {
  if (tear <= 0.0) { ink = vec4(swept(now, uv), 1.0); return; }
  vec2 cell = uv * vec2(0.62 * ratio, 0.62);
  vec4 mark = texture(grain, cell);
  float gate = tear * 1.24 - 0.12;
  float lead = smoothstep(mark.r - 0.012, mark.r + 0.012, gate);
  float drag = smoothstep(0.32, 0.0, mark.r - gate) * (1.0 - lead);
  vec2 along = normalize(vec2(1.0, 0.24));
  vec3 before = swept(now, uv - along * drag * 0.10 * (0.4 + mark.g));
  float land = smoothstep(0.26, 0.0, gate - mark.r) * lead;
  vec3 after = swept(next, uv + along * land * 0.08 * (0.4 + mark.g));
  float lip = smoothstep(0.045, 0.0, abs(mark.r - gate)) * step(0.45, mark.g);
  vec3 colour = mix(before, after, lead);
  ink = vec4(mix(colour, vec3(1.0, 0.86, 0.56), lip * 0.75), 1.0);
}`
