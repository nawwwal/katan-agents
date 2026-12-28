const HEAD = `#version 300 es
precision highp float;
precision highp int;`

export const LAND_VERTEX = `${HEAD}
in vec3 point;
void main() { gl_Position = vec4(point, 1.0); }`

export const LAND_FRAGMENT = `${HEAD}
out vec4 ink;
uniform vec4 view;
uniform vec2 span;
uniform float clock;
uniform float kinds[20];
uniform sampler2D land;
uniform sampler2D map;
uniform sampler2D fields;
uniform sampler2D grain;
const vec2 PAGE = vec2(1536.0, 1024.0);
const vec3 SHADE = vec3(0.7, 0.62, 0.9);
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.547); }
float drift(vec2 p) {
  vec2 cell = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(cell), hash(cell + vec2(1, 0)), f.x), mix(hash(cell + vec2(0, 1)), hash(cell + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec2 px = (vec2(gl_FragCoord.x, span.y - gl_FragCoord.y) - view.xy) / view.z;
  vec2 at = px / PAGE;
  vec3 mask = texture(map, at).rgb;
  float wet = smoothstep(0.55, 0.95, mask.g);
  float isle = smoothstep(0.42, 0.08, mask.g);
  int id = clamp(int(texture(fields, at).r * 255.0 + 0.5), 0, 19);
  float kind = kinds[id];
  vec4 mark = texture(grain, px * vec2(0.0017, 0.0021));
  float beat = floor(clock * 12.0) / 12.0;
  float breeze = drift(vec2(px.x * 0.0046 - clock * 0.2, px.y * 0.0085 - clock * 0.03));
  float gust = smoothstep(0.46, 0.8, breeze);
  vec2 from = px;

  if (mask.r > 0.01) {
    float phase = drift(px * 0.022) * 7.0 + px.x * 0.02;
    float bend = sin(beat * 1.5 + phase) * 0.6 + gust * (1.5 + 0.7 * sin(beat * 5.2 + phase * 1.7));
    from.x -= mask.r * mask.r * bend * 4.2;
    from.y += mask.r * bend * 0.5;
    from += mask.r * vec2(sin(beat * 3.1 + px.y * 0.3), cos(beat * 2.7 + px.x * 0.24)) * (0.3 + 0.5 * gust);
  }
  if (kind > 2.5 && kind < 3.5) {
    float phase = drift(px * 0.045) * 11.0;
    from += mask.b * vec2(sin(beat * 1.7 + phase) * 0.9 + gust * (1.8 + sin(beat * 5.0 + phase)), cos(beat * 1.3 + phase * 1.3) * 0.5) * -1.0;
  }
  if (kind > 0.5 && kind < 1.5) from.x -= mask.b * (sin(px.x * 0.05 + px.y * 0.11 - beat * 2.6) * 0.8 + gust * 2.6);

  vec3 colour = texture(land, from / PAGE).rgb;
  if (px.y < 108.0 && id == 0 && mask.b > 0.02) {
    vec2 away = px - vec2(57.0, 108.0);
    vec2 along = normalize(mix(normalize(away), normalize(vec2(1.0, -0.2)), smoothstep(200.0, 900.0, px.x)));
    float hair = texture(grain, vec2(dot(px, along) * 0.0011, dot(px, vec2(-along.y, along.x)) * 0.006)).r;
    float pace = 0.075 + 0.03 * drift(vec2(px.y * 0.03, 2.0));
    for (int i = 0; i < 2; i += 1) {
      float turn = clock * pace + float(i) * 0.5;
      float part = fract(turn);
      vec2 back = px - along * (part - 0.5) * (44.0 + 30.0 * hair) + vec2(0.0, (hash(vec2(floor(turn), float(i))) - 0.5) * 8.0);
      vec4 there = vec4(texture(map, back / PAGE).rgb, 1.0);
      vec3 shard = texture(land, back / PAGE).rgb;
      if (back.y > 104.0 || back.y < 1.0 || there.b < 0.6) shard = colour;
      if (i == 0) colour = mix(colour, shard, mask.b);
      else { float w = 1.0 - abs(part * 2.0 - 1.0); colour = mix(colour, shard, mask.b * smoothstep(hair - 0.07, hair + 0.07, w * 1.3 - 0.15)); }
    }
  }
  if (wet > 0.0) {
    float deep = max(0.0, px.y - 112.0);
    float rung = log(1.0 + deep * 0.0058) / 0.014;
    float row = floor(rung);
    float slide = px.x / (9.0 + (exp((row + 0.5) * 0.014) - 1.0) * 9.5) + hash(vec2(row, 3.0)) * 17.0 + clock * (0.2 + 0.24 * hash(vec2(row, 9.0)));
    vec2 cell = vec2(floor(slide), row);
    float life = clock * (0.35 + 0.5 * hash(cell + 5.0)) + hash(cell) * 6.0;
    vec2 inner = vec2(fract(slide), fract(rung));
    float rough = texture(grain, vec2(px.x * 0.006 + hash(cell), px.y * 0.05)).g;
    float ends = 1.0 - pow(abs(inner.x * 2.0 - 1.0), 1.6);
    float dab = smoothstep(0.0, 0.14, ends * (0.45 + 0.75 * rough) - abs(inner.y - 0.5) * (2.6 + deep * 0.004));
    float path = exp(-abs(px.x - 58.0) / (46.0 + deep * 0.32));
    float pulse = smoothstep(0.7, 1.0, sin(fract(life) * 3.14159)) * step(0.6, hash(cell + floor(life)));
    vec3 away = texture(land, at + vec2((hash(cell + 2.0) - 0.5) * 0.024, (hash(cell + 7.0) - 0.5) * 0.008)).rgb;
    colour = mix(colour, away, wet * smoothstep(0.4, 0.95, sin(fract(life * 0.7) * 3.14159)) * 0.6 * dab);
    vec3 spark = mix(vec3(0.5, 0.82, 1.0), vec3(1.0, 0.9, 0.62), clamp(path * 1.6, 0.0, 1.0));
    colour = mix(colour, spark, wet * pulse * dab * (0.24 + 0.7 * path));
  } else if (px.y < 790.0) {
    float edge = breeze + (mark.g - 0.5) * 0.2;
    float sweep = smoothstep(0.55, 0.6, edge) * (1.0 - smoothstep(0.68, 0.76, edge)) * mask.b;
    colour *= 1.0 + sweep * (kind < 0.5 ? 0.0 : kind < 1.5 ? 0.2 : kind < 2.5 ? 0.13 : kind < 3.5 ? 0.12 : 0.0) * vec3(1.0, 0.94, 0.6);
    float cover = drift(vec2(px.x * 0.0026 - clock * 0.021, px.y * 0.0056 + 4.0)) + (mark.r - 0.5) * 0.2;
    colour *= mix(vec3(1.0), SHADE, smoothstep(0.54, 0.72, cover) * 0.6 * isle * smoothstep(780.0, 720.0, px.y));
  }
  ink = vec4(colour, 1.0);
}`

export const SPRITE_VERTEX = `${HEAD}
in vec3 point;
layout(location = 2) in vec4 box;
layout(location = 3) in vec4 axes;
layout(location = 4) in vec4 place;
layout(location = 5) in vec4 tint;
uniform vec4 view;
uniform vec2 span;
out vec2 uv;
out vec2 spot;
flat out vec4 dye;
flat out vec2 state;
void main() {
  vec2 own = point.xy * box.zw;
  uv = box.xy + own;
  spot = own;
  dye = tint;
  state = place.zw;
  vec2 px = place.xy + axes.xy * own.x + axes.zw * own.y;
  vec2 on = (px * view.z + view.xy) / span;
  gl_Position = vec4(on.x * 2.0 - 1.0, 1.0 - on.y * 2.0, 0.0, 1.0);
}`

export const SPRITE_FRAGMENT = `${HEAD}
in vec2 uv;
in vec2 spot;
flat in vec4 dye;
flat in vec2 state;
out vec4 ink;
uniform sampler2D art;
uniform sampler2D grain;
void main() {
  vec4 c = texture(art, uv / vec2(textureSize(art, 0)));
  float hold = dye.a;
  if (state.x < 1.0) {
    float mark = texture(grain, spot * vec2(0.0016, 0.0032)).r;
    hold *= smoothstep(mark - 0.05, mark + 0.05, state.x * 1.2 - 0.1);
  }
  ink = state.y > 0.5 ? vec4(dye.rgb, 1.0) * c.a * hold : vec4(c.rgb * dye.rgb, c.a) * hold;
}`
