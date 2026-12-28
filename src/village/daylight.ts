import * as THREE from 'three'

type Tone = [number, number, number]

export const DAYLIGHT = {
  sun: { from: [-0.84, 0.42, -0.32] as Tone, colour: [4.10, 2.15, 0.84] as Tone, aloft: [1.02, 1.04, 1.14] as Tone },
  fill: { sky: [0.235, 0.270, 0.430] as Tone, bounce: [0.340, 0.215, 0.150] as Tone },
  sky: { zenith: [0.050, 0.125, 0.420] as Tone, middle: [0.190, 0.270, 0.600] as Tone, horizon: [0.880, 0.480, 0.390] as Tone, sunward: [2.300, 1.000, 0.340] as Tone },
  cloud: { lit: [2.50, 1.08, 0.66] as Tone, shade: [0.330, 0.270, 0.480] as Tone, crown: [0.900, 0.500, 0.560] as Tone, cover: 0.34 },
  haze: { near: 0.00026, falloff: 0.0040, far: 0.000060 },
  shade: { tint: [0.44, 0.44, 0.66] as Tone, reach: 0.030, strength: 1 },
  glow: { from: 0.95, strength: 0.46, tint: [1.0, 0.74, 0.46] as Tone },
  shaft: { colour: [1.0, 0.68, 0.36] as Tone, strength: 0.80 },
  grade: { exposure: 0.90, contrast: 1.34, shoulder: 0.965, middle: 0.18, middleOut: 0.170, brightest: 6, saturation: 1.20, crisp: 0.34, body: 0.26, cool: [0.95, 0.98, 1.12] as Tone, warm: [1.04, 1.0, 0.94] as Tone, corners: 0.28 },
}

export const vector = (tone: Tone) => new THREE.Vector3(...tone)
export const colour = (tone: Tone) => new THREE.Color(...tone)
