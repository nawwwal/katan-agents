import * as THREE from 'three'

type Tone = [number, number, number]

export const DAYLIGHT = {
  sun: { from: [-0.74, 0.60, 0.30] as Tone, colour: [3.25, 2.84, 2.20] as Tone },
  fill: { sky: [0.275, 0.365, 0.520] as Tone, bounce: [0.330, 0.290, 0.200] as Tone },
  sky: { zenith: [0.050, 0.190, 0.620] as Tone, middle: [0.185, 0.440, 0.900] as Tone, horizon: [0.500, 0.700, 0.920] as Tone, sunward: [0.780, 0.840, 0.900] as Tone },
  cloud: { lit: [1.55, 1.50, 1.42] as Tone, shade: [0.400, 0.510, 0.700] as Tone, crown: [0.640, 0.760, 0.960] as Tone, cover: 0.46 },
  haze: { near: 0.00034, falloff: 0.0040, far: 0.000085 },
  shade: { tint: [0.46, 0.50, 0.66] as Tone, reach: 0.030, strength: 1 },
  glow: { from: 1.15, strength: 0.42, tint: [1.0, 0.93, 0.80] as Tone },
  shaft: { colour: [1.0, 0.90, 0.72] as Tone, strength: 0.55 },
  grade: { exposure: 0.94, contrast: 1.28, shoulder: 0.965, middle: 0.18, middleOut: 0.185, brightest: 7, saturation: 1.10, crisp: 0.30, body: 0.22, cool: [0.94, 1.0, 1.09] as Tone, warm: [1.035, 1.0, 0.955] as Tone, corners: 0.20 },
}

export const vector = (tone: Tone) => new THREE.Vector3(...tone)
export const colour = (tone: Tone) => new THREE.Color(...tone)
