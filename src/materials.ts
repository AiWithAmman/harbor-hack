import * as THREE from 'three';
import { causticGLSL, mist } from './air';
import { breezeGLSL } from './nature';

export const REGION = new THREE.Vector4(-560, -560, 1200, 890); // west, north edge (z), width, depth
export const HAZE = new THREE.Color(0.62, 0.5, 0.44); // changes with the hour
/** Street lamps, rooms and floodlights: 0 off, 1 on. */
export const eve = { value: 0 };
export const wind = { value: 0 };
/** Filled by the harbor's mirror pass and shared with the flooded road. */
export const mirror = { reflection: { value: null as THREE.Texture | null }, project: { value: new THREE.Matrix4() }, onRoad: { value: 0 } };

const base = `${import.meta.env.BASE_URL}textures/`;
const loader = new THREE.TextureLoader();
const pending: Promise<unknown>[] = [];

/** Resolves once every texture requested so far has arrived. */
export const texturesReady = () => Promise.all(pending);

const kept = new Map<string, THREE.Texture>();

/** Materials may be compiled several times, so shared maps are kept and never requested twice. */
function shared(name: string, color = false, repeat = true): THREE.Texture {
  if (!kept.has(name)) kept.set(name, texture(name, color, repeat));
  return kept.get(name)!;
}

export function texture(name: string, color = false, repeat = true): THREE.Texture {
  let done = () => {};
  pending.push(new Promise<void>((resolve) => (done = resolve)));
  const map = loader.load(`${base}${name}.webp?v=${STAMP}`, done, undefined, done);
  if (repeat) map.wrapS = map.wrapT = THREE.RepeatWrapping;
  if (color) map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

export const noise = () => shared('noise');

/** Light that lamps, floodlights and lit rooms throw on a surface, read from the map made in blender/night.py. */
const lampPars = `
  uniform sampler2D glowMap; uniform vec4 glowArea; uniform float eve;
  vec3 lampLight(vec3 p, vec3 n) {
    vec2 at = (p.xz - glowArea.xy) / glowArea.zw;
    if (eve <= 0.0 || at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0) return vec3(0.0);
    vec3 g = texture2D(glowMap, vec2(at.x, 1.0 - at.y)).rgb; g *= g;
    float h = max(0.0, p.y - 1.7), up = n.y;
    float pool = g.r * smoothstep(9.0, 3.0, h) * (0.4 + 0.6 * max(0.0, up));
    float wash = g.g * (1.0 - 0.82 * abs(up)) * exp(-h * 0.055);
    float spill = g.b * exp(-h * 0.3) * (0.35 + 0.65 * max(0.0, up));
    return eve * (pool * vec3(1.75, 1.28, 0.8) + wash * vec3(0.86, 0.68, 0.48) + spill * vec3(1.4, 0.92, 0.5));
  }`;
const lampUniforms = (shader: Shader) => Object.assign(shader.uniforms, { eve, glowMap: { value: shared('glow', false, false) }, glowArea: { value: REGION } });
const lampAdd = (extra = '') => `#include <lights_fragment_end>
  totalEmissiveRadiance += diffuseColor.rgb * lampLight(vSpot, inverseTransformDirection(normal, viewMatrix)); ${extra}`;
const SPOT = `
  #ifdef USE_INSTANCING
  vSpot = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
  #else
  vSpot = (modelMatrix * vec4(transformed, 1.0)).xyz;
  #endif`;

interface Look {
  lit?: number; // glows by itself after dark
  set?: string; // Poly Haven texture set
  metres?: number; // size of one texture repeat
  normal?: number;
  rough?: number;
  metal?: number;
  panel?: [number, number]; // facade joints in metres
  macro?: number; // large-scale weathering
  tint?: number;
  env?: number;
  ripple?: number; // light thrown up by the water plays on it, up to this height in metres
  stain?: number; // rust and dirt that has run down the surface
}

const looks: Record<string, Look> = {
  limestone: { set: 'limestone', metres: 3, panel: [1.5, 0.75], macro: 0.16, tint: 1.25 },
  stucco: { set: 'stucco', metres: 2.4, macro: 0.2, tint: 1.25, normal: 0.8 },
  brick: { set: 'brick', metres: 2.2, macro: 0.16, tint: 1.25 },
  redbrick: { set: 'redbrick', metres: 1.7, macro: 0.2, tint: 1.6 },
  concrete: { ripple: 1.7, set: 'concrete', metres: 4, macro: 0.32, tint: 1.05 },
  asphalt: { set: 'asphalt', metres: 9, macro: 0.4, tint: 0.62, normal: 0.7 },
  parking: { set: 'parking', metres: 5, macro: 0.5, tint: 0.5, normal: 0.6 },
  paver: { set: 'paver', metres: 2.2, macro: 0.25, tint: 0.7 },
  corrugated: { set: 'corrugated', metres: 2.6, macro: 0.25, tint: 1.3, metal: 0.15, rough: 0.8 },
  seam: { set: 'corrugated', metres: 5, tint: 1.6, metal: 0.2, rough: 0.7 },
  wood: { ripple: 1.7, set: 'wood', metres: 2, macro: 0.25, tint: 1.1 },
  roofgravel: { set: 'roof', metres: 3.5, macro: 0.35, tint: 0.8 },
  palmtrunk: { set: 'palmbark', metres: 1.2, tint: 0.8 },
  paint: { set: 'metal', metres: 5, normal: 0.16, rough: 0.68, macro: 0.09, stain: 0.2 },
  hull: { ripple: 8, set: 'metal', metres: 9, normal: 0.6, rough: 0.78, macro: 0.38, stain: 0.44 },
  deck: { rough: 0.85, macro: 0.3 },
  frame: { rough: 0.42, metal: 0.55, tint: 0.2 },
  blind: { rough: 0.9, tint: 0.55, lit: 0.55 },
  towertime: { rough: 0.55 },
  towertext: { rough: 0.6 },
  signwhite: { rough: 0.6, lit: 0.85 },
  lampglow: { rough: 0.4, lit: 2.1 },
  line: { rough: 0.75, tint: 0.72 },
  yellow: { rough: 0.75 },
  court: { rough: 0.85, macro: 0.15 },
  tilewhite: { rough: 0.6, tint: 0.7 },
  cloth: { rough: 0.95 },
  carpaint: { rough: 0.32, metal: 0.25, env: 1.1 },
  trim: { rough: 0.5 },
};

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];

/** Adds world-space weathering and facade joints so repeats never show. */
function weather(material: THREE.MeshStandardMaterial, look: Look): void {
  material.customProgramCacheKey = () => `weather${look.panel}${look.macro}${look.lit}${look.stain}${look.ripple}`; // each look needs its own shader
  material.onBeforeCompile = (shader: Shader) => {
    shader.uniforms.grain = { value: noise() };
    lampUniforms(shader);
    if (look.ripple) Object.assign(shader.uniforms, { wind, sunGlow: { value: mist.glow } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSpot; varying vec2 vMetres;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMetres = uv;')
      .replace('#include <project_vertex>', `#include <project_vertex>\n${SPOT}`);
    const joints = look.panel
      ? `vec2 size = vec2(${look.panel[0].toFixed(2)}, ${look.panel[1].toFixed(2)}); vec2 cell = vMetres / size; cell.x += 0.5 * mod(floor(cell.y), 2.0);
         vec2 edge = abs(fract(cell) - 0.5) * size; vec2 wide = fwidth(vMetres) + 0.012;
         vec2 seam = smoothstep(size * 0.5 - wide, size * 0.5, edge) * min(vec2(1.0), 0.024 / wide);
         diffuseColor.rgb *= 1.0 - 0.6 * max(seam.x, seam.y);
         diffuseColor.rgb *= 0.94 + 0.1 * fract(sin(dot(floor(cell), vec2(12.99, 78.23))) * 437.5);`
      : '';
    const stains = look.stain
      ? `float along = dot(vSpot.xz, vec2(0.81, -0.59)), across = dot(vSpot.xz, vec2(0.59, 0.81));
         float run = texture2D(grain, vec2(along * 0.21 + across * 0.13, vSpot.y * 0.012)).r * 0.65 + texture2D(grain, vec2(along * 0.83 + across * 0.4, vSpot.y * 0.03)).r * 0.35;
         float patch_ = texture2D(grain, vec2(along * 0.017, vSpot.y * 0.05 + across * 0.02)).r;
         float stain = smoothstep(0.5, 0.74, run) * smoothstep(0.3, 0.66, patch_) * ${look.stain.toFixed(2)};
         diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.17, 0.075, 0.035), diffuseColor.rgb * vec3(0.62, 0.52, 0.42), step(0.5, diffuseColor.g)), stain);
         ${look.stain > 0.4 ? 'float tide = smoothstep(2.3, 0.5, vSpot.y + (run - 0.5) * 1.4); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.1, 0.07), tide * 0.5); diffuseColor.rgb += 0.045 * smoothstep(0.55, 0.8, patch_ * 0.6 + run * 0.4);' : ''}`
      : '';
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D grain; varying vec3 vSpot; varying vec2 vMetres; ${lampPars} ${look.ripple ? `uniform float wind; uniform vec3 sunGlow; ${causticGLSL}` : ''}`)
      .replace('#include <lights_fragment_end>', lampAdd((look.ripple ? `
         float low = smoothstep(${look.ripple.toFixed(1)}, ${(look.ripple * 0.4).toFixed(1)}, vSpot.y) * (1.0 - abs(inverseTransformDirection(normal, viewMatrix).y)) * smoothstep(260.0, 90.0, distance(vSpot, cameraPosition));
         if (low > 0.0) totalEmissiveRadiance += (diffuseColor.rgb + 0.02) * (sunGlow * 2.6 + eve * vec3(0.62, 0.48, 0.3)) * low * caustic(vec2(dot(vSpot.xz, vec2(0.81, -0.59)), vSpot.y * 1.7) * 0.75, wind);` : '') + (look.lit ? `totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.8, 0.54) * eve * ${look.lit.toFixed(2)};` : '')))
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         float g1 = texture2D(grain, vSpot.xz * 0.011 + vSpot.y * 0.017).r; float g2 = texture2D(grain, vec2(vSpot.x + vSpot.z, vSpot.y) * vec2(0.09, 0.045) + vSpot.xz * 0.06).r;
         diffuseColor.rgb *= 1.0 + ${(look.macro ?? 0).toFixed(2)} * ((g1 - 0.5) * 1.5 + (g2 - 0.5) * 1.3);
         ${joints}
         ${stains}`,
      );
  };
}

const cache = new Map<string, THREE.Material>();

export function material(name: string): THREE.Material {
  const known = cache.get(name);
  if (known) return known;
  let made: THREE.Material;
  if (name === 'terrain') made = terrain();
  else if (name === 'turf') made = turf();
  else if (name === 'glass' || name === 'carglass') {
    made = new THREE.MeshStandardMaterial({ color: name === 'glass' ? 0x6f8ea0 : 0x20262b, vertexColors: true, roughness: 0.07, metalness: 0.72, envMapIntensity: 1.15 });
    if (name === 'glass') panes(made as THREE.MeshStandardMaterial);
  } else if (name === 'poolwater') made = new THREE.MeshStandardMaterial({ color: 0x1d8fae, roughness: 0.08, envMapIntensity: 1.2 });
  else if (name.startsWith('guide') || name === 'signblue') {
    made = new THREE.MeshBasicMaterial({ color: { guide: 0xffb81f, guidefill: 0xffc845, guidewhite: 0xffffff, signblue: 0x0a4fc4 }[name], transparent: true, fog: false, depthWrite: name !== 'guidefill', side: name === 'guide' ? THREE.DoubleSide : THREE.FrontSide });
  } else if (name === 'puddle') made = puddle();
  else if (name === 'amber') made = new THREE.MeshStandardMaterial({ color: 0x6b3a05, emissive: 0xffa21a, emissiveIntensity: 1.4 });
  else if (name === 'clockface') made = new THREE.MeshStandardMaterial({ color: 0xf4efe2, roughness: 0.4 }),
    weather(made as THREE.MeshStandardMaterial, { lit: 0.6 });
  else if (name === 'redlamp') made = new THREE.MeshStandardMaterial({ color: 0x551008, emissive: 0xff2a12, emissiveIntensity: 1.6 });
  else if (name === 'frond' || name === 'reed') made = foliage(null, name === 'reed' ? 0x8a8a3e : 0x55702f, name === 'reed' ? 0.2 : 0.1);
  else {
    const look = looks[name] ?? {};
    const std = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: look.rough ?? 1, metalness: look.metal ?? 0, envMapIntensity: look.env ?? 1 });
    std.color.setScalar(2 * (look.tint ?? 1)); // vertex tints are stored at half strength
    if (name === 'towertime') std.color.setRGB(0.3, 0.012, 0.03);
    if (name === 'towertext') std.color.setRGB(0.035, 0.04, 0.05);
    if (name === 'yellow') std.color.setRGB(1.1, 0.62, 0.08);
    if (look.set) {
      const repeat = 1 / (look.metres ?? 1);
      const load = (kind: string, color = false) => {
        const map = texture(`${look.set}_${kind}`, color);
        map.repeat.setScalar(repeat);
        return map;
      };
      if (look.set !== 'metal') std.map = load('color', true);
      std.normalMap = load('normal');
      std.normalScale.setScalar(look.normal ?? 1);
      std.roughnessMap = load('arm');
    }
    weather(std, look);
    made = std;
  }
  cache.set(name, made);
  return made;
}

/** Each pane sits at a slightly different angle, and after dark you look into lit rooms with depth. */
function panes(glass: THREE.MeshStandardMaterial): void {
  glass.customProgramCacheKey = () => 'panes';
  glass.onBeforeCompile = (shader: Shader) => {
    shader.uniforms.eve = eve;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vMetres; varying vec3 vSpot;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMetres = uv;')
      .replace('#include <project_vertex>', `#include <project_vertex>\n${SPOT}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
         uniform float eve; varying vec2 vMetres; varying vec3 vSpot;
         float dice(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5); }
         vec3 indoors(vec3 n){
           vec3 t = normalize(vec3(n.z, 0.0, -n.x)), ray = normalize(vSpot - cameraPosition);
           vec3 dir = vec3(dot(ray, t), ray.y, max(0.06, -dot(ray, n))), size = vec3(5.4, 4.5, 6.5);
           dir.xy = mix(vec2(-1.0), vec2(1.0), step(0.0, dir.xy)) * max(abs(dir.xy), 0.002); // a ray along a wall would never reach it
           vec2 at = vec2(dot(vSpot, t), vSpot.y - 1.78), room = floor(at / size.xy); vec3 o = vec3(at - room * size.xy, 0.0);
           vec2 key = room + floor(n.xz * 7.0 + 0.31) * 17.0; float a = dice(key), b = dice(key + 5.7);
           if (a > 0.74) return vec3(0.004, 0.005, 0.007);
           vec3 reach = (step(0.0, dir) * size - o) / dir; float s = clamp(min(reach.x, min(reach.y, reach.z)), 0.0, 120.0); vec3 hit = clamp(o + dir * s, vec3(0.0), size);
           float light;
           if (s == reach.y) { vec2 c = abs(fract(hit.xz / vec2(1.8, 2.17)) - 0.5); light = dir.y > 0.0 ? 0.36 + 0.95 * smoothstep(0.24, 0.2, c.x) * smoothstep(0.33, 0.29, c.y) : 0.2; }
           else { light = 0.34 + 0.07 * hit.y; float side = s == reach.z ? hit.x : hit.z; if (hit.y < 0.7 + 1.5 * dice(vec2(floor(side * 0.9), key.x))) light *= 0.45; }
           return light * (0.6 + 0.6 * b) * mix(vec3(1.0, 0.68, 0.36), vec3(0.95, 0.9, 0.8), step(0.8, b));
         }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
         if (eve > 0.0 && vColor.g > vColor.b + 0.008) {
           vec3 out_ = inverseTransformDirection(normalize(vNormal), viewMatrix);
           totalEmissiveRadiance += indoors(out_) * eve * 0.72 * (1.0 - 0.8 * pow(1.0 - abs(dot(normalize(vNormal), geometryViewDir)), 4.0));
         }`)
      .replace(
        '#include <normal_fragment_maps>',
        `vec2 pane = floor(vMetres / vec2(1.6, 2.1)); vec3 jig = fract(sin(vec3(dot(pane, vec2(12.9, 78.2)), dot(pane, vec2(39.3, 11.1)), dot(pane, vec2(73.1, 52.2)))) * 437.5) - 0.5;
         normal = normalize(normal + jig * 0.035);`,
      );
  };
}

/** Leaves: keeps the round crown normals on both sides, adds light through the leaf and a little wind. */
export function foliage(map: THREE.Texture | null, color: number, sway: number): THREE.MeshStandardMaterial {
  const leaf = new THREE.MeshStandardMaterial({ color, map, vertexColors: true, side: THREE.DoubleSide, roughness: 0.85, envMapIntensity: 0.85, alphaTest: map ? 0.42 : 0, alphaToCoverage: !!map });
  if (!map) leaf.color.multiplyScalar(2);
  leaf.customProgramCacheKey = () => `leaf${!!map}${sway}`;
  leaf.onBeforeCompile = (shader: Shader) => {
    shader.uniforms.wind = wind;
    lampUniforms(shader);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float wind; varying vec3 vSpot; ${breezeGLSL}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${SPOT}`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         #ifdef USE_INSTANCING
         vec2 spot = instanceMatrix[3].xz; float lift = max(0.0, transformed.y);
         // the crown leans with the gust, swings back at its own pace, and single leaves flutter faster
         float blow = breeze(spot, wind), pace = 1.5 + 0.7 * fract(dot(spot, vec2(0.37, 0.61)));
         float push = blow * blow * (1.0 + 0.55 * sin(wind * pace + dot(spot, vec2(0.8, 1.3)))) + 0.3 * blow * sin(wind * 6.5 + dot(transformed, vec3(2.3, 3.1, 1.9)));
         vec2 local = vec2(dot(vec3(WIND.x, 0.0, WIND.y), instanceMatrix[0].xyz), dot(vec3(WIND.x, 0.0, WIND.y), instanceMatrix[2].xyz)) / dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz);
         float give = ${sway.toFixed(3)} * min(1.0, lift * ${sway > 0.15 ? '1.0' : '0.3'});
         transformed.xz += local * push * give; transformed.y -= 0.25 * push * push * give;
         #endif`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSpot; ${lampPars}`)
      .replace('#include <map_fragment>', map
        ? `#include <map_fragment>
           vec2 px = vMapUv * 1024.0; float mip = max(0.0, 0.5 * log2(max(dot(dFdx(px), dFdx(px)), dot(dFdy(px), dFdy(px))))); diffuseColor.a *= 1.0 + mip * 0.28;`
        : '')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal; float faceDirection = 1.0;')
      .replace(
        '#include <lights_fragment_end>',
        `${lampAdd()}
         #if NUM_DIR_LIGHTS > 0
         float through = pow(max(0.0, dot(-geometryViewDir, directionalLights[0].direction)), 2.0) * 0.5 + 0.16;
         float shade = 1.0;
         #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
         shade = receiveShadow ? getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowIntensity, directionalLightShadows[0].shadowBias, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]) : 1.0;
         #endif
         reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * vec3(1.0, 1.15, 0.4) * through * shade * 0.2;
         #endif`,
      );
  };
  return leaf;
}

const surface = (map: string) => shared(map, map.endsWith('color'));

function terrain(): THREE.MeshStandardMaterial {
  const ground = new THREE.MeshStandardMaterial({ roughness: 0.95, envMapIntensity: 0.9 });
  const maps = {
      grain: { value: noise() },
      mask: { value: shared('ground', false, false) },
      region: { value: REGION },
      lawnC: { value: surface('lawn_color') }, lawnN: { value: surface('lawn_normal') },
      wildC: { value: surface('lawn2_color') }, wildN: { value: surface('lawn2_normal') },
      sandC: { value: surface('sand_color') }, sandN: { value: surface('sand_normal') },
      mudC: { value: surface('mud_color') }, mudN: { value: surface('mud_normal') },
  };
  ground.onBeforeCompile = (shader: Shader) => {
    Object.assign(shader.uniforms, maps);
    lampUniforms(shader);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSpot;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSpot = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform sampler2D grain, mask, lawnC, lawnN, wildC, wildN, sandC, sandN, mudC, mudN; uniform vec4 region; varying vec3 vSpot; ${lampPars}
         vec3 bump;
         // two scales of the same scan, mixed by noise, hide the repeat
         vec3 mixed(sampler2D t, vec2 p, float s, float k){ return mix(texture2D(t, p / s).rgb, texture2D(t, mat2(0.8, 0.6, -0.6, 0.8) * p / (s * 2.7) + 0.37).rgb, k); }`,
      )
      .replace(
        '#include <map_fragment>',
        `vec2 p = vSpot.xz; vec2 at = (p - region.xy) / region.zw; vec3 m = vec3(0.0, 1.0, 0.0);
         if (at.x > 0.0 && at.x < 1.0 && at.y > 0.0 && at.y < 1.0) m = texture2D(mask, vec2(at.x, 1.0 - at.y)).rgb;
         float a = texture2D(grain, p * 0.0043).r, b = texture2D(grain, p * 0.031).r, c = texture2D(grain, p * 0.19).r; float k = smoothstep(0.35, 0.65, b);
         m = clamp(m + (vec3(c, b, c) - 0.5) * 0.7 * m * (1.0 - m) * 4.0, 0.0, 1.0);
         vec3 lawn = mixed(lawnC, p, 2.4, k); float ly = dot(lawn, vec3(0.3, 0.6, 0.1));
         lawn = mix(vec3(ly), lawn, 0.75) * vec3(0.66, 0.92, 0.42); lawn *= mix(vec3(0.72, 0.8, 0.7), vec3(1.22, 1.12, 0.95), a) * (0.8 + 0.4 * c);
         vec3 wild = mixed(wildC, p, 3.1, k); float wy = dot(wild, vec3(0.3, 0.6, 0.1)); wild = mix(vec3(wy), wild, 0.7) * mix(vec3(0.42, 0.56, 0.24), vec3(0.92, 0.86, 0.46), smoothstep(0.25, 0.75, a * 0.6 + b * 0.4));
         vec3 sand = mixed(sandC, p, 3.4, k) * vec3(1.18, 1.1, 0.98) * (0.85 + 0.3 * b);
         vec3 mud = mixed(mudC, p, 2.6, k) * vec3(0.7, 0.72, 0.6);
         vec3 color = mix(lawn, wild, smoothstep(0.25, 0.75, m.g)); color = mix(color, mud, smoothstep(0.3, 0.8, m.b) * 0.75); color = mix(color, sand, smoothstep(0.3, 0.62, m.r));
         // far from campus: salt marsh, paler flats and dark thickets instead of one green
         float wide = texture2D(grain, p * 0.0009 + 0.21).r * 0.65 + texture2D(grain, p * 0.0031).r * 0.35, off = smoothstep(0.0, 260.0, max(max(region.x - p.x, p.x - region.x - region.z), max(region.y - p.y, p.y - region.y - region.w)));
         color = mix(color, color * mix(vec3(0.5, 0.56, 0.5), vec3(1.35, 1.16, 0.92), smoothstep(0.36, 0.64, wide)), 0.35 + 0.65 * off); color = mix(color, vec3(0.2, 0.19, 0.165), off * 0.55 * smoothstep(0.58, 0.72, wide));
         float wet = smoothstep(0.55, 0.05, vSpot.y); color *= 1.0 - 0.48 * wet;
         diffuseColor.rgb = color;
         bump = mix(mixed(lawnN, p, 2.4, k), mixed(wildN, p, 3.1, k), m.g); bump = mix(bump, mixed(sandN, p, 3.4, k), smoothstep(0.3, 0.62, m.r)); bump = bump * 2.0 - 1.0;`,
      )
      .replace('#include <lights_fragment_end>', lampAdd())
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness - 0.55 * wet;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(bump.x, 0.0, -bump.y, 0.0)).xyz * 0.8);');
  };
  return ground;
}

function turf(): THREE.MeshStandardMaterial {
  const field = new THREE.MeshStandardMaterial({ color: 0x4d7a35, roughness: 0.95 });
  field.map = texture('lawn_color', true);
  field.map.repeat.setScalar(1 / 2.4);
  field.color.setRGB(0.55, 0.98, 0.38);
  weather(field, {});
  return field;
}

/** Standing flood water: silty film, small ripples, and the mirrored trees and sky. */
function puddle(): THREE.MeshStandardMaterial {
  const film = new THREE.MeshStandardMaterial({ color: 0x4a4230, roughness: 0.05, envMapIntensity: 0.4, transparent: true });
  const waves = shared('waves');
  film.onBeforeCompile = (shader: Shader) => {
    Object.assign(shader.uniforms, mirror, { wind, waves: { value: waves } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 project; varying vec3 vSpot; varying vec4 vShot;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 spot = modelMatrix * vec4(transformed, 1.0); vSpot = spot.xyz; vShot = project * spot;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D reflection, waves; uniform float wind, onRoad; varying vec3 vSpot; varying vec4 vShot;')
      .replace(
        '#include <opaque_fragment>',
        `vec2 ripple = texture2D(waves, vSpot.xz / 7.0 + wind * 0.014).rg + texture2D(waves, vSpot.zx / 2.6 - wind * 0.02).rg - 1.0;
         float facing = max(0.0, normalize(cameraPosition - vSpot).y);
         float gloss = 0.08 + 0.92 * pow(1.0 - facing, 3.2);
         vec3 seen = textureLod(reflection, clamp(vShot.xy / vShot.w + ripple * vec2(0.012, 0.03), 0.001, 0.999), 0.8).rgb;
         outgoingLight = mix(outgoingLight * 0.8, seen * vec3(0.9, 0.9, 0.86), gloss * onRoad);
         diffuseColor.a = mix(0.66, 1.0, gloss);
         #include <opaque_fragment>`,
      );
  };
  return film;
}
