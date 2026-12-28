import * as THREE from 'three'

type Tone = [number, number, number]

export const DAYLIGHT = {
  sun: { from: [-0.78, 0.52, 0.35] as Tone, colour: [4.15, 3.20, 2.10] as Tone, aloft: [0.93, 1.05, 1.30] as Tone },
  fill: { sky: [0.330, 0.400, 0.520] as Tone, bounce: [0.560, 0.430, 0.270] as Tone },
  sky: { zenith: [0.050, 0.190, 0.620] as Tone, middle: [0.185, 0.440, 0.900] as Tone, horizon: [0.430, 0.680, 1.080] as Tone, sunward: [0.780, 0.840, 0.900] as Tone },
  cloud: { lit: [2.90, 2.84, 2.76] as Tone, shade: [0.620, 0.800, 1.250] as Tone, crown: [1.050, 1.250, 1.700] as Tone, cover: 0.46 },
  haze: { near: 0.00022, falloff: 0.0040, far: 0.000050 },
  shade: { tint: [0.46, 0.50, 0.66] as Tone, reach: 0.030, strength: 1 },
  glow: { from: 1.15, strength: 0.42, tint: [1.0, 0.93, 0.80] as Tone },
  shaft: { colour: [1.0, 0.90, 0.72] as Tone, strength: 0.55 },
  grade: { exposure: 0.94, contrast: 1.28, shoulder: 0.965, middle: 0.18, middleOut: 0.185, brightest: 7, saturation: 1.10, crisp: 0.30, body: 0.22, cool: [0.96, 1.0, 1.07] as Tone, warm: [1.03, 1.0, 0.95] as Tone, corners: 0.20 },
}

export const vector = (tone: Tone) => new THREE.Vector3(...tone)
export const colour = (tone: Tone) => new THREE.Color(...tone)
