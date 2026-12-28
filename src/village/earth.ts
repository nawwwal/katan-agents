export const EARTH = `
vec3 turfColour(vec2 q, vec3 far) {
  vec3 turf = mix(vec3(0.125, 0.240, 0.050), vec3(0.205, 0.318, 0.066), smoothstep(0.22, 0.78, far.r));
  turf = mix(turf, vec3(0.330, 0.375, 0.125), smoothstep(0.50, 0.70, far.b) * 0.72);
  turf = mix(turf, vec3(0.088, 0.190, 0.045), smoothstep(0.46, 0.30, far.g) * 0.45);
  return turf;
}
vec3 cornColour(vec2 q, float wave) {
  float rows = q.x * 0.94 + q.y * 0.34;
  float tram = smoothstep(0.955, 0.99, sin(rows * 0.275));
  vec3 corn = mix(vec3(0.640, 0.415, 0.110), vec3(0.770, 0.560, 0.180), smoothstep(0.28, 0.76, wave));
  return mix(corn, vec3(0.500, 0.340, 0.105), tram * 0.5);
}
vec3 woodColour(vec3 far) { return mix(vec3(0.052, 0.115, 0.032), vec3(0.085, 0.165, 0.045), smoothstep(0.4, 0.7, far.r)); }
vec3 heathColour(vec3 far, vec3 mid) {
  vec3 heath = mix(vec3(0.300, 0.320, 0.130), vec3(0.400, 0.385, 0.190), smoothstep(0.3, 0.7, far.r));
  return mix(heath, vec3(0.320, 0.165, 0.320), smoothstep(0.50, 0.68, mid.b * 0.5 + far.b * 0.5) * 0.62);
}
`
