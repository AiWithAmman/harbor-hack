import * as THREE from 'three';

/*
 * One wind and one sea for the whole scene. Shaders and moving objects read the same functions,
 * so a gust that darkens the water also reaches the trees and flags, and boats ride the waves that are drawn.
 */

const G = 9.81;
/** Where the breeze blows to (x east, z south), and its speed in metres per second. */
export const WIND = new THREE.Vector2(0.976, -0.218);
const SPEED = 7;

/** Strength of the wind from about 0.1 to 1. Gusts travel downwind at the speed of the wind. */
export const breezeGLSL = `
  const vec2 WIND = vec2(${WIND.x}, ${WIND.y});
  float breeze(vec2 p, float t){ vec2 q = p - WIND * ${SPEED.toFixed(1)} * t;
    return clamp(0.55 + 0.24 * sin(dot(q, vec2(0.045, 0.021))) + 0.16 * sin(dot(q, vec2(-0.027, 0.071)) + 1.7) + 0.12 * sin(dot(q, vec2(0.13, -0.05)) + 4.1), 0.08, 1.05); }`;

/** Swell: angle from the wind, wavelength and height in metres. */
const waves = ([[0.12, 14, 0.06], [0.55, 8.6, 0.036], [-0.48, 5.3, 0.02]] as const).map(([turn, length, height]) => {
  const angle = Math.atan2(WIND.y, WIND.x) + turn;
  const k = (2 * Math.PI) / length;
  return { x: Math.cos(angle) * k, z: Math.sin(angle) * k, rate: Math.sqrt(G * k), height }; // deep water: long waves run faster
});

/** Returns the slope east, the slope south and the height of the water. */
export const swellGLSL = `
  vec3 swell(vec2 p, float t){ vec3 s = vec3(0.0); float a;
    ${waves.map((w) => `a = dot(p, vec2(${w.x.toFixed(5)}, ${w.z.toFixed(5)})) - ${w.rate.toFixed(5)} * t; s += vec3(vec2(${w.x.toFixed(5)}, ${w.z.toFixed(5)}) * cos(a), sin(a)) * ${w.height.toFixed(4)};`).join('\n    ')}
    return s; }`;

/** The speed of a deep-water wave of this length. */
export const waveSpeed = (length: number) => Math.sqrt((G * length) / (2 * Math.PI));

const up = new THREE.Vector3(0, 1, 0);
const normal = new THREE.Vector3();
const tilt = new THREE.Quaternion();

/** Floats an object on the swell. Big hulls average the waves out, so they take a smaller share. */
export function float(node: THREE.Object3D, rest: THREE.Quaternion, time: number, share: number, lean = share): void {
  let h = 0;
  let sx = 0;
  let sz = 0;
  for (const w of waves) {
    const a = node.position.x * w.x + node.position.z * w.z - w.rate * time;
    h += Math.sin(a) * w.height;
    sx += Math.cos(a) * w.height * w.x;
    sz += Math.cos(a) * w.height * w.z;
  }
  node.position.y = h * share;
  tilt.setFromUnitVectors(up, normal.set(-sx * lean, 1, -sz * lean).normalize());
  node.quaternion.copy(tilt).multiply(rest);
}
