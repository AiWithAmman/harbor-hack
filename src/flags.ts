import * as THREE from 'three';
import { eve, wind } from './materials';
import { breezeGLSL } from './nature';

type Draw = (pen: CanvasRenderingContext2D, w: number, h: number) => void;

function star(pen: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  pen.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const d = i % 2 ? r * 0.382 : r;
    pen.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  pen.fill();
}

const unitedStates: Draw = (pen, w, h) => {
  for (let i = 0; i < 13; i++) {
    pen.fillStyle = i % 2 ? '#f4f2ee' : '#b31942';
    pen.fillRect(0, (i * h) / 13, w, h / 13 + 1);
  }
  const cw = w * 0.4;
  const ch = (h * 7) / 13;
  pen.fillStyle = '#0a3161';
  pen.fillRect(0, 0, cw, ch);
  pen.fillStyle = '#ffffff';
  for (let row = 0; row < 9; row++) {
    for (let n = 0; n < (row % 2 ? 5 : 6); n++) star(pen, ((n * 2 + (row % 2 ? 2 : 1)) * cw) / 12, ((row + 1) * ch) / 10, h * 0.0308);
  }
};

const texas: Draw = (pen, w, h) => {
  pen.fillStyle = '#f4f2ee';
  pen.fillRect(0, 0, w, h);
  pen.fillStyle = '#bf0d3e';
  pen.fillRect(0, h / 2, w, h / 2);
  pen.fillStyle = '#00205b';
  pen.fillRect(0, 0, w / 3, h);
  pen.fillStyle = '#ffffff';
  star(pen, w / 6, h / 2, h * 0.19);
};

const harborHack: Draw = (pen, w, h) => {
  pen.fillStyle = '#5c0a17';
  pen.fillRect(0, 0, w, h);
  pen.fillStyle = '#f7f3ee';
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.font = `750 ${h * 0.27}px "Archivo Variable", sans-serif`;
  pen.fillText('Harbor', w * 0.52, h * 0.36);
  pen.fillText('Hack', w * 0.52, h * 0.65);
};

function cloth(draw: Draw, ratio: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.height = 640;
  canvas.width = Math.round(640 * ratio);
  const pen = canvas.getContext('2d')!;
  const { width: w, height: h } = canvas;
  draw(pen, w, h);
  // woven nylon: fine threads, hems and the white heading by the pole
  pen.globalAlpha = 0.05;
  for (let i = 0; i < w; i += 3) { pen.fillStyle = i % 2 ? '#000' : '#fff'; pen.fillRect(i, 0, 1, h); }
  for (let i = 0; i < h; i += 3) { pen.fillStyle = i % 2 ? '#000' : '#fff'; pen.fillRect(0, i, w, 1); }
  pen.globalAlpha = 0.22;
  pen.fillStyle = '#000';
  for (const y of [9, h - 11]) pen.fillRect(0, y, w, 2);
  for (const x of [w - 11, w - 19]) pen.fillRect(x, 0, 2, h);
  pen.globalAlpha = 1;
  pen.fillStyle = '#e9e6de';
  pen.fillRect(0, 0, w * 0.022, h);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/** Ripples start at the pole and grow toward the free edge; the light follows every fold. */
const ripple = `
  uniform float wind, phase, span;
  ${breezeGLSL}
  vec3 billow(vec2 at) {
    float free = pow(at.x, 0.85);
    float t = wind * 5.2 + phase, gust = 0.5 + 0.5 * breeze((modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz, wind); // a flag hangs lower when the wind drops
    float run = at.x * span;
    float side = 0.21 * sin(run * 2.5 - t + at.y * 0.9) + 0.085 * sin(run * 5.1 - t * 1.63 - at.y * 2.1 + phase) + 0.03 * sin(run * 10.5 - t * 2.3 + at.y * 4.0);
    float lift = -0.17 * at.x * at.x * (1.35 - gust) * 2.2 + 0.05 * free * sin(run * 1.8 - t * 0.8);
    float flap = 0.05 * at.x * at.x * at.x * sin(t * 1.9 + at.y * 5.0);
    return vec3(run * (0.955 - 0.03 * gust) + flap, at.y + lift, side * free * gust * 1.25);
  }`;

function flag(draw: Draw, height: number, ratio: number, phase: number, readable: boolean): THREE.Mesh {
  const span = height * ratio;
  const shape = new THREE.PlaneGeometry(1, height, 56, 26).translate(0.5, -height / 2, 0);
  const material = new THREE.MeshStandardMaterial({ map: cloth(draw, ratio), side: THREE.DoubleSide, roughness: 0.68, envMapIntensity: 0.9 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { wind, eve, phase: { value: phase }, span: { value: span } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${ripple}`)
      .replace(
        '#include <beginnormal_vertex>',
        `vec3 here = billow(position.xy);
         vec3 along = billow(position.xy + vec2(0.004, 0.0)) - here, down = billow(position.xy + vec2(0.0, 0.01)) - here;
         vec3 objectNormal = normalize(cross(along, down));`,
      )
      .replace('#include <begin_vertex>', 'vec3 transformed = here;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float eve;')
      .replace('#include <map_fragment>', readable // lettering reads the right way round on both sides
        ? 'vec2 face = gl_FrontFacing ? vMapUv : vec2(1.022 - vMapUv.x, vMapUv.y); diffuseColor *= texture2D(map, face);'
        : '#include <map_fragment>')
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
         // thin nylon glows when the sun is behind it
         reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * max(0.0, -dot(normal, directionalLights[0].direction)) * 0.13;
         totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.88, 0.7) * eve * 0.5 * (0.45 + 0.55 * abs(normal.z)); // flags stay lit after dark`,
      );
  };
  material.customProgramCacheKey = () => `flag${readable}`;
  const mesh = new THREE.Mesh(shape, material);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

/** The three flags on the quad. The United States flag has the place of honor: tallest, on its own right. */
export async function raiseFlags(): Promise<THREE.Group> {
  await document.fonts.load('750 60px "Archivo Variable"').catch(() => undefined);
  const group = new THREE.Group();
  const poles: [Draw, number, number, number, number, number, boolean][] = [
    [unitedStates, 1.9, -22.43, 13.78, -184.388, 0, false],
    [texas, 1.5, -20.775, 12.78, -188.029, 2.1, false],
    [harborHack, 1.6, -19.12, 12.78, -191.671, 4.4, true],
  ];
  for (const [draw, ratio, x, top, z, phase, readable] of poles) {
    const mesh = flag(draw, 2.35, ratio, phase, readable);
    mesh.position.set(x + 0.1, top - 0.28, z);
    mesh.rotation.y = 0.22 + phase * 0.012; // steady breeze off the Gulf
    group.add(mesh);
  }
  return group;
}
