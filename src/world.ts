import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { N8AOPass } from 'n8ao';
import { stops } from './content';
import { raiseFlags } from './flags';
import { isMoving, stepScroll, takeOver } from './scroll';
import { HAZE, foliage, material, texture, texturesReady, wind } from './materials';
import { Harbor } from './water';

type Spot = [number, number, number, number, number, number, number, number]; // x, y, z, turn, scale, tint
interface Chunk { mesh: THREE.InstancedMesh; near: THREE.BufferGeometry; light?: THREE.BufferGeometry; swap: number; x: number; z: number; far: number }

// beyond this many metres the light version is drawn
const SWAP: Record<string, number> = { sedan: 70, suv: 70, pickup: 70, oak: 95, bush: 70, shrub: 45, palm: 120, palm2: 120 };

const SUN = new THREE.Vector3(0.4173, 0.7417, 0.525); // matches the sun in the HDRI
const FLOOD = new THREE.Vector3(-208, 1.835, -234); // spare road scenery
const FOG = 0.00036;
const REACH: Record<string, number> = { reed: 170, shrub: 330, bottle: 120, crate: 120, tyre: 120, jerrycan: 120, bench: 260, picnic: 260, rock_a: 330, rock_b: 330 };

function createSky(small: boolean): THREE.Mesh {
  const map = texture(small ? 'sky_small' : 'sky', false, false);
  map.wrapS = THREE.RepeatWrapping;
  map.generateMipmaps = false;
  map.minFilter = THREE.LinearFilter;
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(3800, 64, 40),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: { map: { value: map }, haze: { value: HAZE } },
      vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D map; uniform vec3 haze; varying vec3 v;
        void main(){ vec3 d = normalize(v); vec2 uv = vec2(atan(d.z, d.x) / 6.2831853 + 0.5, 1.0 - acos(clamp(d.y, -1.0, 1.0)) / 3.14159265 / 0.53);
          vec3 c = textureGrad(map, uv, vec2(0.0), vec2(0.0)).rgb; c = c * c * 4.0; c *= 0.86;
          c = mix(haze, c, smoothstep(-0.005, 0.11, d.y));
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

function plant(kind: string, spots: Spot[], source: THREE.Object3D, light: THREE.Object3D | undefined, cell: number, chunks: Chunk[], scene: THREE.Scene): void {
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
      chunks.push({ mesh: made, near: mesh.geometry, light: lights.get(labels.get(mesh)!), swap: light ? (SWAP[kind] ?? 1e9) + cell * 0.5 : 1e9, x: center.x, z: center.z, far: (REACH[kind] ?? 1400) + cell * 0.7 });
    }
  }
}

export async function createWorld(canvas: HTMLCanvasElement, sections: HTMLElement[], progress: (share: number) => void): Promise<void> {
  const query = new URLSearchParams(location.search);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const preview = query.has('preview');
  const small = Math.min(innerWidth, innerHeight) < 700 || matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.86;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  THREE.DefaultLoadingManager.onProgress = (_, done, total) => progress(done / total);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(HAZE, FOG);
  scene.add(createSky(small));
  const root = `${import.meta.env.BASE_URL}`;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const load = async (name: string) => (await loader.loadAsync(`${root}world/${name}.glb`)).scene;
  const [env, campus, props, scan, oak, bush, shrub, propsFar, oakFar, bushFar, shrubFar, places] = await Promise.all([
    new HDRLoader().loadAsync(`${root}textures/env.hdr`),
    load('campus'), load('props'), load('scan'), load('oak'), load('bush'), load('shrub'),
    load('props_far'), load('oak_far'), load('bush_far'), load('shrub_far'),
    fetch(`${root}world/placements.json`).then((reply) => reply.json() as Promise<Record<string, Spot[]>>),
  ]);
  env.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(env).texture;
  scene.environmentIntensity = 0.74;

  const sunColor = new THREE.Color(1, 0.93, 0.82);
  const sun = new THREE.DirectionalLight(sunColor, 4.1);
  sun.position.copy(SUN).multiplyScalar(900).add(new THREE.Vector3(-20, 0, -130));
  sun.target.position.set(-20, 0, -130);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 2048 : Math.min(8192, renderer.capabilities.maxTextureSize));
  Object.assign(sun.shadow.camera, { left: -430, right: 430, top: 370, bottom: -330, near: 300, far: 1500 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = small ? 0.5 : 0.22;
  sun.shadow.radius = 1.6;
  scene.add(sun, sun.target);

  const dress = (group: THREE.Object3D, reflected: boolean) =>
    group.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const { name } = node.material as THREE.Material;
      node.material = material(name);
      node.material.name = name;
      node.castShadow = !/terrain|puddle|guide|signblue|line|yellow|asphalt|parking|turf|court|paver|poolwater|glass|blind/.test(name);
      node.receiveShadow = true;
      if (reflected && !/guide|signblue|line|yellow|blind|parking|turf|court|paver/.test(name)) node.layers.enable(1);
    });
  dress(campus, true);
  dress(props, false);
  scene.add(campus);

  const trees: Record<string, THREE.Group> = { oak, bush, shrub };
  const bark = new THREE.MeshStandardMaterial({ color: 0x5d5347, roughness: 0.95 });
  bark.name = 'bark';
  for (const [name, tree] of Object.entries(trees)) {
    const leaf = foliage(texture(`${name}_leaf`, true, false), { oak: 0xd9e8b4, bush: 0xf0f5c0, shrub: 0xd2e0b0 }[name]!, 0.05);
    leaf.name = 'leaf';
    tree.traverse((node) => {
      if (node instanceof THREE.Mesh) node.material = (node.material as THREE.Material).name.startsWith('leaf') ? leaf : bark;
    });
  }
  const far: Record<string, THREE.Object3D> = { oak: oakFar, bush: bushFar, shrub: shrubFar };
  const chunks: Chunk[] = [];
  for (const [kind, spots] of Object.entries(places)) {
    const source = trees[kind] ?? props.getObjectByName(kind) ?? scan.getObjectByName(kind);
    if (!source) continue;
    source.position.set(0, 0, 0);
    plant(kind, spots, source, far[kind] ?? (SWAP[kind] ? propsFar.getObjectByName(kind) : undefined), kind === 'reed' ? 45 : kind === 'shrub' ? 60 : 90, chunks, scene);
  }

  scene.add(await raiseFlags());

  const water = new Harbor(small ? 512 : 1024, SUN, sunColor);
  water.material.uniforms.fogDensity.value = FOG;
  scene.add(water);

  const part = (name: string) => campus.getObjectByName(name)!;
  const flood = part('highwater_puddle');
  const highwater = part('highwater');
  highwater.visible = false; // spare scenery, not used in the tour
  const guide = part('guide');
  const parking = stops.findIndex((stop) => stop.id === 'parking');
  const ship = part('ship');
  const tug = part('tug');
  const leaf = part('leaf');
  const leafAxis = new THREE.Vector3(stops[0].axis![1], 0, -stops[0].axis![0]).normalize();
  const boats = [0, 1, 2, 3, 4, 5, 6].map((i) => part(`boat${i}`));
  const rest = new Map([ship, ...boats].map((node) => [node, node.rotation.clone()]));

  const camera = new THREE.PerspectiveCamera(42, 1, 0.8, 5000);
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: small ? 4 : 0 }));
  const shade = new N8AOPass(scene, camera, 4, 4);
  Object.assign(shade.configuration, { aoRadius: 3.2, distanceFalloff: 1, intensity: 1.9, halfRes: true, depthAwareUpsampling: true, gammaCorrection: false, color: new THREE.Color(0.03, 0.04, 0.06) });
  shade.beautyRenderTarget.samples = 4;
  shade.setQualityMode(small ? 'Performance' : 'Medium');
  composer.addPass(small ? new RenderPass(scene, camera) : shade);
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.16, 0.6, 1.0));
  composer.addPass(new OutputPass());

  let sharpness = Number(query.get('dpr')) || Math.min(devicePixelRatio, 1.5);
  const resize = () => {
    renderer.setPixelRatio(sharpness);
    composer.setPixelRatio(sharpness);
    renderer.setSize(innerWidth, innerHeight, false);
    composer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 0.8 ? 64 : 42;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();

  const eye = new THREE.Vector3(...stops[0].eye);
  const look = new THREE.Vector3(...stops[0].look);
  const eyeGoal = new THREE.Vector3();
  const lookGoal = new THREE.Vector3();
  const next = new THREE.Vector3();

  let tops = [0];
  let scroll = 0;
  const measure = () => (tops = sections.map((section) => section.offsetTop));
  addEventListener('resize', measure);
  measure();

  const draw = (time: number, ease: number, pose?: { eye: number[]; look: number[]; shift: number }) => {
    let i = 0;
    while (i < tops.length - 2 && scroll >= tops[i + 1]) i++;
    const span = tops[i + 1] - tops[i];
    const part_ = THREE.MathUtils.clamp((scroll - tops[i]) / span, 0, 1);
    const k = THREE.MathUtils.smoothstep(part_, 0.06, 0.94);
    const view = (n: number) => (innerWidth < 800 && stops[n].narrow) || stops[n];
    eyeGoal.fromArray(view(i).eye).lerp(next.fromArray(view(i + 1).eye), k);
    eyeGoal.y += Math.sin(k * Math.PI) * (stops[i].hop ?? 0); // rise over roofs between stops
    lookGoal.fromArray(view(i).look).lerp(next.fromArray(view(i + 1).look), k);
    eye.lerp(eyeGoal, ease);
    look.lerp(lookGoal, ease);
    if (pose) { eye.fromArray(pose.eye); look.fromArray(pose.look); }
    camera.position.copy(eye);
    if (!still && !pose) camera.position.y += Math.sin(time * 0.35) * 0.12;
    camera.lookAt(look);
    // keep the subject clear of the text panel
    const wide = innerWidth > 800;
    const shift = pose ? pose.shift * innerWidth : wide ? innerWidth * 0.15 * Math.min(1, i + k) : 0;
    camera.setViewOffset(innerWidth, innerHeight, -shift, wide ? 0 : innerHeight * 0.14, innerWidth, innerHeight);
    camera.updateMatrixWorld();

    wind.value = time;
    // the parking guide shows only around its own stop
    const glow = THREE.MathUtils.smoothstep(1 - Math.abs(i + k - parking), 0.35, 0.85);
    guide.visible = glow > 0.01;
    guide.children.forEach((mesh) => {
      const paint = (mesh as THREE.Mesh).material as THREE.MeshBasicMaterial;
      paint.opacity = glow * (paint.name === 'guidefill' ? 0.3 : 1);
    });
    const cycle = THREE.MathUtils.smoothstep(Math.sin((time / 70) * Math.PI * 2), 0.55, 0.95);
    leaf.quaternion.setFromAxisAngle(leafAxis, cycle * 1.05);
    const lap = (time * 2.6) % 900;
    tug.position.set(430 - lap, Math.sin(time * 1.1) * 0.08, 262 + lap * 0.14);
    tug.rotation.set(0, Math.PI + 0.139, Math.sin(time * 0.9) * 0.012);
    ship.position.y = Math.sin(time * 0.5) * 0.06;
    ship.rotation.x = rest.get(ship)!.x + Math.sin(time * 0.4) * 0.002;
    boats.forEach((boat, n) => {
      boat.position.y = Math.sin(time * 1.3 + n * 1.9) * 0.07;
      boat.rotation.x = rest.get(boat)!.x + Math.sin(time * 0.9 + n) * 0.03;
    });
    for (const chunk of chunks) {
      const away = Math.hypot(chunk.x - eye.x, eye.y * 0.7, chunk.z - eye.z);
      const distant = away > chunk.swap;
      chunk.mesh.visible = away < chunk.far && !(distant && !chunk.light);
      if (chunk.light) chunk.mesh.geometry = distant ? chunk.light : chunk.near;
    }
    water.material.uniforms.time.value = time;
    if (!renderer.shadowMap.needsUpdate) {
      const nearRoad = highwater.visible && Math.hypot(eye.x - FLOOD.x, eye.z - FLOOD.z) < 95 && eye.y < 30;
      water.reflect(renderer, scene, camera, nearRoad ? FLOOD.y : 0, flood);
    } // shadows must first be drawn from the main camera
    composer.render();
  };

  await texturesReady();
  renderer.shadowMap.needsUpdate = true;
  draw(12, 1); // draws the shadows once and uploads every texture before the page is shown
  if (preview) {
    Object.assign(window, { shot: (...all: Parameters<typeof draw>) => { measure(); scroll = scrollY; draw(...all); }, stops, renderer, shade });
    return;
  }
  // visit every stop now, so nothing has to load in the middle of a scroll
  for (const stop of stops) draw(12, 1, { ...stop, shift: 0 });

  // settle on a resolution this machine can keep smooth, while the loading text still shows
  const frame = () => new Promise<number>(requestAnimationFrame);
  scroll = scrollY;
  const until = performance.now() + 2000; // never hold the loading screen for long
  for (let round = 0; round < 5 && !still && performance.now() < until; round++) {
    for (let n = 0; n < 3 && performance.now() < until; n++) draw((await frame()) / 1000, 1);
    const from = await frame();
    let now = from;
    let count = 0;
    while (count < 14 && (count < 1 || performance.now() < until)) { draw(now / 1000, 1); now = await frame(); count++; }
    const pace = (now - from) / count;
    if (pace < 19 || sharpness <= 0.75) break;
    sharpness = Math.max(0.75, sharpness * THREE.MathUtils.clamp(Math.sqrt(17 / pace), 0.5, 0.92));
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
    if (slow >= 60 && sharpness > 0.75 && !isMoving()) { // never resize during a scroll
      slow = 0;
      sharpness = Math.max(0.75, sharpness * 0.85);
      resize();
    }
    draw(still ? 12 : ms / 1000, still ? 1 : 1 - Math.exp(-gap / 90));
  });
}
