export const EARTH = `
vec3 turfColour(vec2 q, vec3 far) {
  vec3 turf = mix(vec3(0.118, 0.186, 0.046), vec3(0.185, 0.258, 0.064), smoothstep(0.22, 0.78, far.r));
  turf = mix(turf, vec3(0.290, 0.300, 0.112), smoothstep(0.50, 0.72, far.b) * 0.6);
  turf = mix(turf, vec3(0.082, 0.146, 0.040), smoothstep(0.46, 0.30, far.g) * 0.45);
  return turf * vec3(0.76, 1.0, 0.98);
}
vec3 cornColour(vec2 q, float wave) {
  float rows = q.x * 0.94 + q.y * 0.34;
  float tram = smoothstep(0.955, 0.99, sin(rows * 0.275));
  vec3 corn = mix(vec3(0.600, 0.335, 0.075), vec3(0.740, 0.465, 0.125), smoothstep(0.28, 0.76, wave));
  return mix(corn, vec3(0.440, 0.250, 0.060), tram * 0.5);
}
vec3 woodColour(vec3 far) { return mix(vec3(0.064, 0.140, 0.056), vec3(0.096, 0.190, 0.070), smoothstep(0.4, 0.7, far.r)); }
vec3 heathColour(vec3 far, vec3 mid) {
  vec3 heath = mix(vec3(0.190, 0.232, 0.066), vec3(0.290, 0.292, 0.110), smoothstep(0.3, 0.7, far.r));
  return mix(heath, vec3(0.320, 0.165, 0.320), smoothstep(0.50, 0.68, mid.b * 0.5 + far.b * 0.5) * 0.30);
}
`
