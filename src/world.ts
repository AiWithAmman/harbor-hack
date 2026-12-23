import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { N8AOPass } from 'n8ao';
import { mist } from './air';
import { LAYER, crisp, deep, sharp } from './crisp';
import { INK, REVEAL, reachAt } from './reveal';
import { stops, upright } from './content';
import { raiseFlags } from './flags';
import { Traffic } from './traffic';
import { showWords } from './words';
import { showSponsors } from './sponsors';
import { isMoving, stepScroll, takeOver } from './scroll';
import { HAZE, eve, foliage, material, texture, texturesReady, wind } from './materials';
import { float } from './nature';
import { Harbor } from './water';

type Spot = [number, number, number, number, number, number, number, number]; // x, y, z, turn, scale, tint
/** Trees left out because they would stand in front of the entrance sign (x, z). */
const CLEARED = [[47, -136.2]];

interface Chunk { kind: string; mesh: THREE.InstancedMesh; near: THREE.BufferGeometry; light?: THREE.BufferGeometry; tiny?: THREE.BufferGeometry; swap: number; x: number; z: number; far: number }

// beyond this many metres the light version is drawn
const SWAP: Record<string, number> = { sedan: 70, suv: 70, pickup: 70, oak: 95, bush: 70, shrub: 45, palm: 120, palm2: 120 };

const SUN = new THREE.Vector3(-0.9899, 0.1388, -0.0297); // 7 PM on April 2 in Galveston, and the sun in the HDRI
const night = { value: 0 };
const FILES = 62; // how many files the loaders fetch, for the progress shown while loading
const sharp_ = { value: 1 };
const FLOOD = new THREE.Vector3(-208, 1.835, -234); // spare road scenery
const FOG = 0.00044;
const TINY = 160; // and beyond this the lightest one
const REACH: Record<string, number> = { reed: 95, shrub: 330, bottle: 120, crate: 120, tyre: 120, jerrycan: 120, bench: 260, picnic: 260, rock_a: 330, rock_b: 330 };

function createSky(small: boolean): THREE.Mesh {
  const map = texture(small ? 'sky_small' : 'sky', false, false);
  map.wrapS = THREE.RepeatWrapping;
  map.generateMipmaps = false;
  map.minFilter = THREE.LinearFilter;
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(3800, 64, 40),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: { map: { value: map }, haze: { value: HAZE }, night, sun: { value: SUN }, wind },
      vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D map; uniform vec3 haze, sun; uniform float night, wind; varying vec3 v;
        float dice(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5); }
        void main(){ vec3 d = normalize(v); vec2 uv = vec2(atan(d.z, d.x) / 6.2831853 + 0.5, 1.0 - acos(clamp(d.y, -1.0, 1.0)) / 3.14159265 / 0.53);
          // clouds drift downwind: two copies move and take turns fading, so the glow around the sun stays where the sun is
          vec2 ray = d.xz / max(0.12, d.y + 0.08), way = normalize(vec2(0.976, -0.218)); float reach = min(1.0, 1.0 / (0.3 + length(ray)));
          vec2 flow = vec2(dot(way, vec2(-d.z, d.x) / max(0.05, length(d.xz))), dot(way, d.xz / max(0.05, length(d.xz))) * 1.4) * reach * 0.016;
          float t1 = fract(wind / 75.0), t2 = fract(wind / 75.0 + 0.5);
          vec3 c1 = textureGrad(map, uv - flow * (t1 - 0.5), vec2(0.0), vec2(0.0)).rgb, c2 = textureGrad(map, uv - flow * (t2 - 0.5), vec2(0.0), vec2(0.0)).rgb;
          vec3 c = mix(c1, c2, smoothstep(0.3, 0.7, abs(t1 * 2.0 - 1.0))); c = c * c * 4.0;
          float up = max(0.0, d.y), west = max(0.0, dot(normalize(d.xz + 1e-5), normalize(sun.xz)));
          float cloud = smoothstep(0.42, 0.1, (c.b - c.r) / max(c.b, 0.01));
          // sunset grade: deeper blue overhead, gold toward the sun
          c = mix(vec3(dot(c, vec3(0.3, 0.6, 0.1))), c, 1.35); c = max(c, 0.0) * mix(vec3(0.66, 0.46, 0.33), vec3(0.36, 0.42, 0.55), smoothstep(0.0, 0.5, up));
          c += vec3(1.0, 0.4, 0.1) * pow(west, 4.0) * exp(-up * 8.0) * 0.55;
          // the sun goes down: red leaves first overhead, last along the western horizon
          c *= exp(-night * vec3(5.2, 5.0, 4.1));
          c += vec3(1.0, 0.33, 0.1) * pow(0.5 + 0.5 * dot(normalize(d.xz + 1e-5), normalize(sun.xz)), 3.0) * exp(-up * (7.0 + 8.0 * night)) * 0.55 * smoothstep(0.0, 0.3, night) * (1.0 - smoothstep(0.45, 0.95, night));
          float dark = smoothstep(0.15, 0.85, night);
          c += dark * mix(vec3(0.048, 0.06, 0.104), vec3(0.01, 0.017, 0.046), smoothstep(0.0, 0.55, up));
          c += dark * cloud * vec3(0.016, 0.017, 0.026) * smoothstep(0.02, 0.2, up);
          vec3 p = d * 170.0, id = floor(p); float r = dice(id);
          if (r > 0.975) { vec3 o = p - id - 0.5 - 0.3 * (vec3(dice(id + 1.0), dice(id + 2.0), dice(id + 3.0)) - 0.5);
            c += dark * dark * dark * (1.0 - cloud * 0.85) * smoothstep(0.04, 0.3, up) * exp(-dot(o, o) * 60.0) * mix(vec3(1.0, 0.86, 0.7), vec3(0.75, 0.86, 1.0), dice(id + 4.0)) * (0.25 + 2.2 * pow(dice(id + 5.0), 6.0)); }
          c = mix(haze, c, smoothstep(-0.005, 0.07, d.y));
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  sky.layers.enable(1);
  return sky;
}

/** Lights of Galveston across the channel and Texas City on the mainland, seen only after dark. */
function cityLights(): THREE.Points {
  let seed = 7;
  const roll = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const at: number[] = [];
  const tint: number[] = [];
  const hues = [[1, 0.62, 0.28], [1, 0.8, 0.52], [0.8, 0.9, 1], [1, 0.25, 0.12]];
  const band = (n: number, x0: number, x1: number, z0: number, z1: number, tall: number) => {
    for (let i = 0; i < n; i++) {
      at.push(x0 + (x1 - x0) * roll(), 3 + tall * roll() ** 3, z0 + (z1 - z0) * roll());
      const hue = hues[roll() < 0.62 ? 0 : roll() < 0.6 ? 1 : roll() < 0.8 ? 2 : 3];
      tint.push(...hue.map((c) => c * (0.35 + 0.65 * roll())));
    }
  };
  band(520, -1700, 1900, 620, 1900, 26); // Galveston, south of the channel
  band(620, -3300, -2500, -2600, 900, 40); // mainland, west across the bay
  band(420, -2600, 1200, -3300, -2700, 34); // Texas City, north-west
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  shape.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  const points = new THREE.Points(shape, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, uniforms: { eve, high: { value: 720 } },
    vertexShader: 'uniform float high; varying vec3 c; void main(){ c = color; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = clamp(high * 4.2 / -p.z, 1.6, 7.0); }',
    fragmentShader: 'uniform float eve; varying vec3 c; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(c * eve * eve * 1.5 * smoothstep(1.0, 0.1, r), 1.0); }',
  }));
  points.onBeforeRender = (renderer) => { (points.material as THREE.ShaderMaterial).uniforms.high.value = innerHeight * sharp_.value; };
  points.renderOrder = 2;
  points.layers.enable(1);
  return points;
}

function plant(kind: string, spots: Spot[], source: THREE.Object3D, light: THREE.Object3D | undefined, tiny: THREE.Object3D | undefined, cell: number, chunks: Chunk[], scene: THREE.Scene): void {
  const meshes: THREE.Mesh[] = [];
  source.updateMatrixWorld(true);
  source.traverse((node) => node instanceof THREE.Mesh && meshes.push(node));
  const lights = new Map<string, THREE.BufferGeometry>();
  const label = (mesh: THREE.Mesh, seen: Map<string, number>) => {
    const name = (mesh.material as THREE.Material).name.replace(/\W\d+$/, '');
    seen.set(name, (seen.get(name) ?? 0) + 1);
    return `${name}${seen.get(name)}`;
  };
  const counted = new Map<string, number>();
  light?.traverse((node) => node instanceof THREE.Mesh && lights.set(label(node, counted), node.geometry));
  const tinies = new Map<string, THREE.BufferGeometry>();
  const seen = new Map<string, number>();
  tiny?.traverse((node) => node instanceof THREE.Mesh && tinies.set(label(node, seen), node.geometry));
  const nearCount = new Map<string, number>();
  const labels = new Map(meshes.map((mesh) => [mesh, label(mesh, nearCount)]));
  const cells = new Map<string, Spot[]>();
  for (const spot of spots) {
    const key = `${Math.floor(spot[0] / cell)},${Math.floor(spot[2] / cell)}`;
    cells.set(key, [...(cells.get(key) ?? []), spot]);
  }
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const tint = new THREE.Color();
  for (const group of cells.values()) {
    for (const mesh of meshes) {
      const made = new THREE.InstancedMesh(mesh.geometry, mesh.material, group.length);
      const painted = !/glass|trim|bark|trunk/.test((mesh.material as THREE.Material).name);
      group.forEach((spot, i) => {
        const wide = spot[4] * (0.94 + 0.12 * Math.abs(Math.sin(i * 12.9)));
        const same = /^(sedan|suv|pickup|buoy|marker)$/.test(kind);
        matrix.compose(new THREE.Vector3(spot[0], spot[1], spot[2]), turn.setFromAxisAngle(up, spot[3]), new THREE.Vector3(same ? spot[4] : wide, spot[4], same ? spot[4] : wide));
        made.setMatrixAt(i, matrix.multiply(mesh.matrixWorld));
        made.setColorAt(i, painted ? tint.setRGB(spot[5], spot[6], spot[7], THREE.LinearSRGBColorSpace) : tint.setRGB(1, 1, 1));
      });
      made.computeBoundingSphere();
      made.castShadow = !/reed|bottle/.test(kind);
      made.receiveShadow = true;
      if (/oak|palm|bush|buoy|marker/.test(kind)) made.layers.enable(1);
      scene.add(made);
      const { center } = made.boundingSphere!;
      chunks.push({ kind, mesh: made, near: mesh.geometry, light: lights.get(labels.get(mesh)!), tiny: tinies.get(labels.get(mesh)!), swap: light ? (SWAP[kind] ?? 1e9) + cell * 0.5 : 1e9, x: center.x, z: center.z, far: (REACH[kind] ?? 1400) + cell * 0.7 });
    }
  }
}

export async function createWorld(canvas: HTMLCanvasElement, sections: HTMLElement[], report: (share: number) => void): Promise<(start: number) => void> {
  THREE.DefaultLoadingManager.onProgress = (_url, loaded) => report(0.05 + 0.5 * Math.min(1, loaded / FILES));
  const query = new URLSearchParams(location.search);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const preview = query.has('preview');
  const touch = matchMedia('(pointer: coarse)').matches;
  const small = Math.min(innerWidth, innerHeight) < 700 || matchMedia('(pointer: coarse)').matches;
  // the canvas is as tall as the screen with the phone's address bar hidden, so it never jumps when that bar slides away
  const high = () => canvas.clientHeight || innerHeight;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.86;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(HAZE, FOG);
  scene.add(createSky(small));
  const root = `${import.meta.env.BASE_URL}`;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const load = async (name: string) => (await loader.loadAsync(`${root}world/${name}.glb?v=${STAMP}`)).scene;
  const [env, campus, props, scan, oak, bush, shrub, propsFar, oakFar, bushFar, shrubFar, propsTiny, oakTiny, bushTiny, shrubTiny, places] = await Promise.all([
    new HDRLoader().loadAsync(`${root}textures/env.hdr?v=${STAMP}`),
    load('campus'), load('props'), load('scan'), load('oak'), load('bush'), load('shrub'),
    load('props_far'), load('oak_far'), load('bush_far'), load('shrub_far'),
    load('props_tiny'), load('oak_tiny'), load('bush_tiny'), load('shrub_tiny'),
    fetch(`${root}world/placements.json?v=${STAMP}`).then((reply) => reply.json() as Promise<Record<string, Spot[]>>),
  ]);
  env.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(env).texture;
  scene.environmentIntensity = 0.74;

  const sunColor = new THREE.Color(1, 0.7, 0.4);
  const glint = new THREE.Color();
  const sun = new THREE.DirectionalLight(sunColor, 4.1);
  sun.position.copy(SUN).multiplyScalar(900).add(new THREE.Vector3(-20, 0, -110));
  sun.target.position.set(-20, 0, -110);
  sun.castShadow = true;
  const detail = small ? 4096 : Math.min(8192, renderer.capabilities.maxTextureSize);
  sun.shadow.mapSize.set(detail, detail / 4); // a low sun needs a wide, flat shadow map
  Object.assign(sun.shadow.camera, { left: -430, right: 430, top: 105, bottom: -85, near: 250, far: 1600 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = small ? 0.5 : 0.22;
  sun.shadow.radius = 1.6;
  const dome = new THREE.HemisphereLight(0x6f8fd6, 0x2c2a30, 0);
  scene.add(sun, sun.target, dome);
  for (const lamp of [sun, dome]) lamp.layers.enable(LAYER);

  const dress = (group: THREE.Object3D, reflected: boolean) =>
    group.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const { name } = node.material as THREE.Material;
      node.material = material(name);
      node.material.name = name;
      node.castShadow = !/terrain|puddle|guide|signblue|line|yellow|asphalt|parking|turf|court|paver|poolwater|glass|blind/.test(name);
      node.receiveShadow = true;
      if (reflected && !/guide|signblue|line|yellow|blind|frame|tower|parking|turf|court|paver/.test(name)) node.layers.enable(1);
      if (/^(towertext|towertime|signwhite|signblue|guidewhite)$/.test(name)) crisp(node, name === 'signwhite');
    });
  dress(campus, true);
  dress(props, false);
  scene.add(campus);

  const trees: Record<string, THREE.Group> = { oak, bush, shrub };
  const bark = new THREE.MeshStandardMaterial({ color: 0x5d5347, roughness: 0.95 });
  bark.name = 'bark';
  for (const [name, tree] of Object.entries(trees)) {
    const leaf = foliage(texture(`${name}_leaf`, true, false), { oak: 0xd9e8b4, bush: 0xf0f5c0, shrub: 0xd2e0b0 }[name]!, 0.11);
    leaf.name = 'leaf';
    tree.traverse((node) => {
      if (node instanceof THREE.Mesh) node.material = (node.material as THREE.Material).name.startsWith('leaf') ? leaf : bark;
    });
  }
  const far: Record<string, THREE.Object3D> = { oak: oakFar, bush: bushFar, shrub: shrubFar };
  const tiny: Record<string, THREE.Object3D> = { oak: oakTiny, bush: bushTiny, shrub: shrubTiny };
  const chunks: Chunk[] = [];
  for (const [kind, all] of Object.entries(places)) {
    const spots = all.filter((spot) => !CLEARED.some(([x, z]) => Math.hypot(spot[0] - x, spot[2] - z) < 1));
    const source = trees[kind] ?? props.getObjectByName(kind) ?? scan.getObjectByName(kind);
    if (!source) continue;
    source.position.set(0, 0, 0);
    plant(kind, spots, source, far[kind] ?? props.getObjectByName(`${kind}_lite`) ?? (SWAP[kind] ? propsFar.getObjectByName(kind) : undefined),
      tiny[kind] ?? props.getObjectByName(`${kind}_tiny`) ?? (SWAP[kind] ? propsTiny.getObjectByName(kind) : undefined), kind === 'reed' ? 50 : kind === 'shrub' ? 85 : 100, chunks, scene);
  }

  scene.add(await raiseFlags(), cityLights());

  const cars = [...places.moving_sedan, ...places.moving_suv, ...places.moving_pickup];
  const traffic = new Traffic(places.route as unknown as number[][], places.gates[0], props, cars);
  scene.add(traffic.group);
  let raised = -1; // how far the drawbridge is open
  let ticks = 0;
  const signal = material('redlamp') as THREE.MeshStandardMaterial;

  const sponsor = await showSponsors(scene, places.post ?? []);

  const water = new Harbor(small ? 512 : 1024, SUN, glint);
  water.material.uniforms.fogDensity.value = FOG;
  scene.add(water);

  const part = (name: string) => campus.getObjectByName(name)!;
  const flood = part('highwater_puddle');
  const highwater = part('highwater');
  highwater.visible = false; // spare scenery, not used in the tour
  const guide = part('guide');
  for (const mesh of [...guide.children]) if (/signblue|guidewhite/.test(((mesh as THREE.Mesh).material as THREE.Material).name)) mesh.removeFromParent(); // src/words.ts puts up the signs
  const parking = stops.findIndex((stop) => stop.id === 'parking');
  const ship = part('ship');
  const tug = part('tug');
  const leaf = part('leaf');
  const leafAxis = new THREE.Vector3(stops[0].axis![1], 0, -stops[0].axis![0]).normalize();
  const boats = [0, 1, 2, 3, 4, 5, 6].map((i) => part(`boat${i}`));
  const tugWay = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI + 0.139);
  const buoy = new THREE.Object3D();
  const turned = new THREE.Quaternion();
  const buoys = chunks.filter((chunk) => chunk.kind === 'buoy' || chunk.kind === 'marker').map(({ mesh }) => ({
    mesh, home: Array.from({ length: mesh.count }, (_, n) => { const at = new THREE.Matrix4(); mesh.getMatrixAt(n, at); return at; }),
  }));
  const rest = new Map([ship, tug, ...boats].map((node) => [node, node.quaternion.clone()]));

  const words = await showWords(scene, part('title'));

  const camera = new THREE.PerspectiveCamera(42, 1, 0.8, 5000);
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: touch ? 4 : 0 }));
  const shade = new N8AOPass(scene, camera, 4, 4);
  Object.assign(shade.configuration, { aoRadius: 3.2, distanceFalloff: 1, intensity: 1.9, halfRes: true, depthAwareUpsampling: true, gammaCorrection: false, color: new THREE.Color(0.03, 0.04, 0.06) });
  shade.beautyRenderTarget.samples = 4;
  shade.setQualityMode(small ? 'Performance' : 'Medium');
  composer.addPass(touch ? new RenderPass(scene, camera) : shade); // phones keep the shade that is baked into the models
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.16, 0.6, 1.0);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  /** The last pass of the first seconds: the picture spreads outward from the camera over the dark blue of the line drawing. */
  const waveMap = { value: null as THREE.Texture | null };
  const wave = new ShaderPass(new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, deepMap: waveMap, range: deep.deepRange, reach: { value: 0 }, lens: { value: new THREE.Vector2() }, ink: { value: new THREE.Vector3(...INK).divideScalar(255) } },
    vertexShader: 'varying vec2 at; void main(){ at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse, deepMap; uniform vec2 range, lens; uniform vec3 ink; uniform float reach; varying vec2 at;
      void main(){ float z = range.x * range.y / (range.y - texture2D(deepMap, at).r * (range.y - range.x)), far = z * length(vec3((at * 2.0 - 1.0) * lens, 1.0));
        float in_ = 1.0 - smoothstep(reach * 0.84, reach, far), rim = exp(-pow((far - reach * 0.95) / (reach * 0.05), 2.0)) * step(z, range.y * 0.9);
        gl_FragColor = vec4(mix(ink, texture2D(tDiffuse, at).rgb, in_) + rim * vec3(0.2, 0.5, 0.62), 1.0); }`,
  }));
  let begun = 0;
  let held = -1; // a fixed moment of the wave, for test pictures

  const keepDepth = () => {
    for (const target of [composer.renderTarget1, composer.renderTarget2]) { target.samples = 4; target.depthTexture = new THREE.DepthTexture(target.width, target.height); target.dispose(); }
  };
  if (touch) keepDepth();

  /** For a machine that stays slow at the lowest sharpness: leaves out the costliest effect and keeps the shade baked into the models. */
  let light = touch;
  const lighten = () => {
    light = true;
    composer.passes[0] = new RenderPass(scene, camera);
    keepDepth();
    shade.dispose?.();
  };

  let sharpness = Number(query.get('dpr')) || Math.min(devicePixelRatio, touch ? 1.75 : 1.5);
  const softest = touch ? 1 : 0.75; // phones show every blurred pixel, so they stay sharper
  let was = '';
  const resize = () => {
    const now = `${innerWidth} ${high()} ${sharpness}`;
    if (now === was) return;
    was = now;
    sharp_.value = sharpness;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); // the words; the scene below them uses the sharpness
    composer.setPixelRatio(sharpness);
    renderer.setSize(innerWidth, high(), false);
    composer.setSize(innerWidth, high());
    camera.aspect = innerWidth / high();
    camera.fov = camera.aspect < 0.9 ? 64 : Math.max(42, THREE.MathUtils.radToDeg(2 * Math.atan(0.655 / camera.aspect))); // squarer windows see just as far sideways, so no sign is cut off
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();

  const eye = new THREE.Vector3(...stops[0].eye);
  const look = new THREE.Vector3(...stops[0].look);
  const eyeGoal = new THREE.Vector3();
  const lookGoal = new THREE.Vector3();
  const next = new THREE.Vector3();

  const { smoothstep, lerp } = THREE.MathUtils;
  const hazes = [new THREE.Color(0.6, 0.47, 0.4), new THREE.Color(0.2, 0.145, 0.18), new THREE.Color(0.04, 0.052, 0.09)];
  /** Moves the whole scene from check-in at sunset (0) to the end of the night (1). */
  const setHour = (n: number) => {
    night.value = n;
    eve.value = smoothstep(n, 0.06, 0.45);
    const daylight = Math.exp(-n * 3.6);
    const sunlight = 1 - smoothstep(n, 0, 0.36);
    sun.intensity = 5 * sunlight;
    sun.color.copy(sunColor).lerp(glint.setRGB(1, 0.34, 0.14), smoothstep(n, 0, 0.36));
    glint.copy(sun.color).multiplyScalar(sunlight);
    scene.environmentIntensity = 0.6 * daylight + 0.02;
    dome.intensity = 1.5 * smoothstep(n, 0.1, 0.8);
    HAZE.copy(hazes[0]).lerp(hazes[1], smoothstep(n, 0, 0.42)).lerp(hazes[2], smoothstep(n, 0.38, 0.85));
    (scene.fog as THREE.FogExp2).color.copy(HAZE);
    water.material.uniforms.daylight.value = daylight + 0.09 * smoothstep(n, 0.1, 0.8);
    mist.color.copy(HAZE).multiplyScalar(lerp(1.05, 1.9, smoothstep(n, 0.3, 0.9)));
    mist.glow.copy(glint).multiplyScalar(0.3);
    mist.sun.copy(SUN).normalize();
    mist.thick = lerp(0.0045, 0.012, smoothstep(n, 0, 0.8));
    bloom.strength = lerp(0.16, 0.2, eve.value);
    bloom.threshold = 1;
  };
  let hour = stops[0].night;
  let frame_ = 0;

  let tops = [0];
  let scroll = 0;
  const measure = () => { tops = sections.map((section) => section.offsetTop); };
  addEventListener('resize', measure);
  measure();
  // a section can change height while the page is still plain text
  const watcher = new ResizeObserver(measure);
  for (const section of sections) watcher.observe(section);

  const aim = ({ eye: [x, y, z], look: [a, b, c] }: { eye: number[]; look: number[] }) => {
    const reach = Math.hypot(a - x, c - z);
    return { reach, yaw: Math.atan2(c - z, a - x), pitch: Math.atan2(b - y, reach) };
  };
  const draw = (time: number, ease: number, pose?: { eye: number[]; look: number[]; shift: number; night?: number }) => {
    let i = 0;
    while (i < tops.length - 2 && scroll >= tops[i + 1]) i++;
    const span = tops[i + 1] - tops[i];
    const part_ = THREE.MathUtils.clamp((scroll - tops[i]) / span, 0, 1);
    const k = THREE.MathUtils.smoothstep(part_, 0.06, 0.94);
    const view = (n: number) => (upright() && stops[n].narrow) || stops[n];
    eyeGoal.fromArray(view(i).eye).lerp(next.fromArray(view(i + 1).eye), k);
    // turn sideways like a drone pilot would, never by looking straight down
    const [from, to] = [aim(view(i)), aim(view(i + 1))];
    const swing = Math.sin(k * Math.PI);
    const yaw = from.yaw + Math.atan2(Math.sin(to.yaw - from.yaw), Math.cos(to.yaw - from.yaw)) * k;
    const reach = lerp(from.reach, to.reach, k) + 110 * swing;
    lookGoal.set(Math.cos(yaw) * reach, Math.tan(lerp(from.pitch, to.pitch, k)) * reach, Math.sin(yaw) * reach).add(eyeGoal);
    eyeGoal.y += swing * (stops[i].hop ?? 0); // rise over roofs between stops
    hour = pose?.night ?? lerp(hour, lerp(stops[i].night, stops[i + 1].night, k), ease);
    setHour(hour);
    eye.lerp(eyeGoal, ease);
    look.lerp(lookGoal, ease);
    if (pose) { eye.fromArray(pose.eye); look.fromArray(pose.look); }
    camera.position.copy(eye);
    if (!still && !pose) camera.position.y += Math.sin(time * 0.35) * 0.12;
    camera.lookAt(look);
    camera.updateMatrixWorld();

    wind.value = time;
    mist.time = time;
    // the parking guide shows only around its own stop
    const glow = THREE.MathUtils.smoothstep(1 - Math.abs(i + k - parking), 0.35, 0.85);
    guide.visible = glow > 0.01;
    guide.children.forEach((mesh) => {
      const paint = (mesh as THREE.Mesh).material as THREE.MeshBasicMaterial;
      paint.opacity = glow * (paint.name === 'guidefill' ? 0.3 : 1);
    });
    // the gates close ten seconds before the bridge lifts, and it waits until the last car is off
    const opening = (at: number) => smoothstep(Math.sin((at / 90) * Math.PI * 2), 0.6, 0.96);
    const gap = THREE.MathUtils.clamp(time - ticks, 0, 0.1);
    ticks = time;
    const closed = raised > 0.001 || opening(time) > 0 || opening(time + 10) > 0;
    signal.emissiveIntensity = closed && (still || time % 1.2 < 0.7) ? 2.4 : 0;
    traffic.step(still ? 0 : gap, closed, high() * sharpness);
    const want = traffic.onSpan ? 0 : opening(time);
    raised = raised < 0 ? want : raised + THREE.MathUtils.clamp(want - raised, -0.25 * gap, 0.25 * gap);
    leaf.quaternion.setFromAxisAngle(leafAxis, raised * 1.05);
    const lap = (time * 2.6) % 900;
    tug.position.set(430 - lap, 0, 262 + lap * 0.14);
    float(tug, tugWay, time, 0.6, 0.8);
    water.material.uniforms.tug.value.set(tug.position.x, tug.position.z, -0.9903, 0.1386);
    float(ship, rest.get(ship)!, time, 0.18, 0.03);
    for (const boat of boats) float(boat, rest.get(boat)!, time, 0.65, 1.1); // the basin is sheltered
    buoys.forEach(({ mesh, home }) => {
      home.forEach((spot, n) => {
        spot.decompose(buoy.position, turned, buoy.scale);
        const y = buoy.position.y;
        float(buoy, turned, time, 1, 2.6);
        buoy.position.y += y;
        buoy.updateMatrix();
        mesh.setMatrixAt(n, buoy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
    for (const chunk of chunks) {
      const away = Math.hypot(chunk.x - eye.x, eye.y * 0.7, chunk.z - eye.z);
      const distant = away > chunk.swap;
      const speck = distant && away > TINY && chunk.swap < 1e8;
      const shape = speck ? chunk.tiny : distant ? chunk.light : chunk.near;
      chunk.mesh.visible = away < chunk.far && !!shape;
      if (shape) chunk.mesh.geometry = shape;
    }
    sponsor(time, i + k);
    camera.updateMatrixWorld();
    words(time, i + k, renderer.domElement.height, camera);
    water.material.uniforms.time.value = time;
    frame_ = (frame_ + 1) % 2;
    if (!renderer.shadowMap.needsUpdate && (preview || frame_ === 0)) { // every other frame is enough for a rippled mirror
      const nearRoad = highwater.visible && Math.hypot(eye.x - FLOOD.x, eye.z - FLOOD.z) < 95 && eye.y < 30;
      const kept = chunks.filter((chunk) => chunk.mesh.visible && Math.hypot(chunk.x - eye.x, chunk.z - eye.z) > 150);
      for (const chunk of kept) chunk.mesh.visible = false; // far trees are too small to see in the water
      water.reflect(renderer, scene, camera, nearRoad ? FLOOD.y : 0, flood);
      for (const chunk of kept) chunk.mesh.visible = true;
    } // shadows must first be drawn from the main camera
    const { depthTexture } = light ? composer.readBuffer : shade.beautyRenderTarget;
    if (begun) {
      const share = held >= 0 ? held : (performance.timeOrigin + performance.now() - begun) / REVEAL;
      deep.deepReach.value = wave.uniforms.reach.value = reachAt(Math.max(0, share));
      wave.uniforms.lens.value.set(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect, Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
      waveMap.value = depthTexture;
      deep.deepRange.value.set(camera.near, camera.far);
      if (share >= 1) { composer.removePass(wave); begun = deep.deepReach.value = 0; }
    }
    composer.render();
    // the words, at the full resolution of the screen
    deep.deepMap.value = depthTexture;
    deep.deepInfo.value.set(1 / renderer.domElement.width, 1 / renderer.domElement.height, 1);
    deep.deepRange.value.set(camera.near, camera.far);
    renderer.autoClear = false;
    renderer.setRenderTarget(null);
    renderer.clearDepth();
    camera.layers.set(LAYER);
    renderer.render(scene, camera);
    camera.layers.set(0);
    renderer.autoClear = true;
    deep.deepMap.value = null;
    deep.deepInfo.value.z = 0;
  };

  // graphics drivers need many seconds for all the material code on a first visit: they do it in the background,
  // while the textures download and the page stays usable
  renderer.setRenderTarget(composer.renderTarget1);
  const compiled = renderer.compileAsync(scene, camera);
  renderer.setRenderTarget(null);
  await Promise.all([compiled, ...sharp.map((node) => renderer.compileAsync(node, camera, scene))]);
  if (preview) Object.assign(window, { early: renderer.info.programs!.map((program) => program.cacheKey) });
  report(0.7);
  await texturesReady();
  report(0.8);
  await new Promise(requestAnimationFrame);
  renderer.shadowMap.needsUpdate = true;
  draw(12, 1); // draws the shadows once and uploads every texture before the page is shown
  if (preview) {
    const reveal = (share: number) => { held = share; if (share < 0) { begun = deep.deepReach.value = 0; composer.removePass(wave); } else if (!begun) { composer.addPass(wave); begun = 1; } };
    Object.assign(window, { reveal, shot: (...all: Parameters<typeof draw>) => { measure(); scroll = scrollY; draw(...all); }, stops, renderer, shade, lighten });
    return new Promise(() => undefined);
  }
  // visit every stop now, so nothing has to load in the middle of a scroll
  const frame = () => new Promise<number>(requestAnimationFrame);
  for (const [n, stop] of stops.entries()) { draw(12, 1, { ...stop, shift: 0 }); report(0.86 + (0.12 * n) / stops.length); await frame(); }

  // settle on a resolution this machine can keep smooth, while the loading text still shows
  scroll = scrollY;
  const until = performance.now() + 2000; // never hold the loading screen for long
  for (let round = 0; round < 5 && !still && performance.now() < until; round++) {
    for (let n = 0; n < 3 && performance.now() < until; n++) draw((await frame()) / 1000, 1);
    const from = await frame();
    let now = from;
    let count = 0;
    while (count < 14 && (count < 1 || performance.now() < until)) { draw(now / 1000, 1); now = await frame(); count++; }
    const pace = (now - from) / count;
    if (pace > 26 && sharpness <= softest && !light) { lighten(); break; }
    if (pace < 19 || sharpness <= softest) break;
    sharpness = Math.max(softest, sharpness * THREE.MathUtils.clamp(Math.sqrt(17 / pace), 0.5, 0.92));
    resize();
  }

  let slow = 0;
  let last = performance.now();
  takeOver();
  renderer.setAnimationLoop((ms) => {
    const gap = Math.min(100, Math.max(1, ms - last));
    last = ms;
    scroll = stepScroll(ms);
    slow = THREE.MathUtils.clamp(slow + (gap > 24 ? 1 : -0.5), 0, 60);
    if (slow >= 60 && !isMoving()) { // never resize during a scroll
      slow = 0;
      if (sharpness > softest) { sharpness = Math.max(softest, sharpness * 0.85); resize(); } else if (!light) lighten();
    }
    draw(still ? 12 : ms / 1000, still ? 1 : 1 - Math.exp(-gap / 90));
  });
  return (start) => { composer.addPass(wave); begun = start; };
}
