const HEAD = `#version 300 es
precision highp float;
precision highp int;
`

export const COVER = `${HEAD}
in vec3 point;
out vec2 uv;
void main() { uv = point.xy * 0.5 + 0.5; gl_Position = vec4(point.xy, 0.0, 1.0); }`
