import * as THREE from 'three';
import { eve } from './materials';

interface Sponsor {
  name: string;
  tier: 100 | 250 | 500; // 100: lamp banners, 250: also the screen on the water, 500: also the drone show
  logo?: string; // file in public/logos, light artwork on a transparent background
}

/** Add a sponsor here and it shows up everywhere its tier allows. */
export const sponsors: Sponsor[] = [];

type Card = { name: string; image?: HTMLImageElement };

async function cards(tier: number): Promise<Card[]> {
  const chosen = sponsors.filter((sponsor) => sponsor.tier >= tier);
  if (!chosen.length) return [{ name: 'Your logo here' }];
  return Promise.all(chosen.map(async ({ name, logo }) => {
    if (!logo) return { name };
    const image = new Image();
    image.src = `${import.meta.env.BASE_URL}logos/${logo}?v=${STAMP}`;
    return image.decode().then(() => ({ name, image }), () => ({ name }));
  }));
}

/** Draws a logo, or the name in one to three lines, as large as the box allows. */
function print(pen: CanvasRenderingContext2D, card: Card, x: number, y: number, w: number, h: number, lines: number): void {
  if (card.image) {
    const k = Math.min(w / card.image.width, h / card.image.height);
    pen.drawImage(card.image, x - (card.image.width * k) / 2, y - (card.image.height * k) / 2, card.image.width * k, card.image.height * k);
    return;
  }
  const words = card.name.split(' ');
  const rows: string[] = [];
  const per = Math.ceil(words.length / Math.min(lines, words.length));
  for (let i = 0; i < words.length; i += per) rows.push(words.slice(i, i + per).join(' '));
  let size = (h / rows.length) * 0.86;
  const font = () => (pen.font = `750 ${size}px "Archivo Variable", sans-serif`);
  font();
  size *= Math.min(1, w / Math.max(...rows.map((row) => pen.measureText(row).width)));
  font();
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  rows.forEach((row, i) => pen.fillText(row, x, y + (i - (rows.length - 1) / 2) * size * 1.08));
}

function sheet(w: number, h: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext('2d', { willReadFrequently: true })!;
}

const COUNT = 760;

/** Spreads the drones evenly over the lettering. Returns metres from the centre of the picture. */
function formation(card: Card): Float32Array {
  const pen = sheet(1000, 300);
  pen.fillStyle = '#fff';
  print(pen, card, 500, 150, 960, 270, card.name.length > 16 ? 2 : 1);
  const { data } = pen.getImageData(0, 0, 1000, 300);
  let spots: number[] = [];
  for (let step = 24; step > 1.5; step -= 0.25) {
    spots = [];
    for (let y = step / 2, row = 0; y < 300; y += step * 0.87, row++)
      for (let x = (row % 2) * step * 0.5; x < 1000; x += step) if (data[(Math.floor(y) * 1000 + Math.floor(x)) * 4 + 3] > 130) spots.push((x - 500) * 0.17, (150 - y) * 0.17);
    if (spots.length / 2 >= COUNT * 0.8) break;
  }
  const all = new Float32Array(COUNT * 2);
  const have = spots.length / 2;
  for (let i = 0; i < COUNT; i++) {
    const from = i < have ? Math.floor((i * have) / Math.min(have, COUNT)) : Math.floor(((i * 0.618034) % 1) * have);
    all.set([spots[from * 2], spots[from * 2 + 1]], i * 2);
  }
  return all;
}

/** Drones that write each main sponsor in the sky over the last section. */
function drones(shapes: Float32Array[]): { points: THREE.Points; step: (time: number, near: number, high: number) => void } {
  const shape = new THREE.BufferGeometry();
  const from = new THREE.Float32BufferAttribute(new Float32Array(COUNT * 3), 3);
  const to = new THREE.Float32BufferAttribute(new Float32Array(COUNT * 2), 2);
  const dice = new Float32Array(COUNT).map((_, i) => (i * 0.754877) % 1);
  shape.setAttribute('position', from);
  shape.setAttribute('to', to);
  shape.setAttribute('dice', new THREE.BufferAttribute(dice, 1));
  const uniforms = { share: { value: 1 }, time: { value: 0 }, near: { value: 0 }, high: { value: 720 } };
  const points = new THREE.Points(shape, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec2 to; attribute float dice; uniform float share, time, near, high; varying float glow;
      void main(){
        float k = smoothstep(dice * 0.35, 0.65 + dice * 0.35, share), out_ = sin(k * 3.14159);
        vec3 p = vec3(mix(position.xy, to, k), 0.0);
        p += out_ * vec3(sin(dice * 40.0) * 9.0, cos(dice * 57.0) * 7.0, sin(dice * 91.0) * 22.0);
        p += 0.12 * vec3(sin(time * 0.9 + dice * 50.0), cos(time * 1.1 + dice * 70.0), 0.0);
        p.y -= (1.0 - near) * (30.0 + 60.0 * dice);
        vec4 eye = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp(high * 2.6 / -eye.z, 2.0, 12.0); glow = near * (0.8 + 0.2 * sin(time * 2.0 + dice * 60.0)) * (1.0 - 0.45 * out_);
      }`,
    fragmentShader: `varying float glow; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0;
      gl_FragColor = vec4((vec3(1.0, 0.72, 0.3) * exp(-r * r * 6.0) * 0.7 + vec3(1.0, 0.95, 0.85) * 0.75 * smoothstep(0.5, 0.15, r)) * glow * smoothstep(1.0, 0.7, r), 1.0); }`,
  }));
  points.frustumCulled = false;
  points.renderOrder = 3;
  points.layers.enable(1);
  let shown = -1;
  const step = (time: number, near: number, high: number) => {
    points.visible = near > 0.01;
    if (!points.visible) return;
    const turn = time / 9;
    const at = Math.floor(turn) % shapes.length;
    if (at !== shown) {
      shown = at;
      const old = shapes[(at + shapes.length - 1) % shapes.length];
      for (let i = 0; i < COUNT; i++) from.setXY(i, old[i * 2], old[i * 2 + 1]);
      (to.array as Float32Array).set(shapes[at]);
      from.needsUpdate = to.needsUpdate = true;
    }
    uniforms.share.value = shapes.length > 1 ? Math.min(1, (turn % 1) * 3.2) : 1;
    uniforms.time.value = time;
    uniforms.near.value = near;
    uniforms.high.value = high;
  };
  return { points, step };
}

/** A work barge in the channel that carries a lit screen. */
function barge(maps: THREE.Texture[]): { group: THREE.Group; step: (time: number) => void } {
  const group = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.6, metalness: 0.3 });
  const deck = new THREE.MeshStandardMaterial({ color: 0x4a4238, roughness: 0.9 });
  const add = (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  };
  add(40, 2.2, 13, 0, 0.5, 0, steel);
  add(39.4, 0.1, 12.4, 0, 1.63, 0, deck);
  add(35.2, 13, 0.9, 0, 9.6, 0, steel);
  for (const x of [-15, -5, 5, 15]) {
    add(0.5, 3, 0.5, x, 3, 0, steel);
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.35, 11, 0.35), steel);
    brace.position.set(x, 6, -2.6);
    brace.rotation.x = 0.42;
    group.add(brace);
  }
  const face = new THREE.ShaderMaterial({
    uniforms: { a: { value: maps[0] }, b: { value: maps[0] }, share: { value: 0 }, eve },
    vertexShader: 'varying vec2 at; void main(){ at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D a, b; uniform float share, eve; varying vec2 at;
      void main(){ vec2 cell = fract(at * vec2(272.0, 96.0)) - 0.5; float fine = clamp(1.0 - fwidth(at.x) * 272.0 * 1.4, 0.0, 1.0);
        vec3 c = mix(texture2D(a, at), texture2D(b, at), smoothstep(at.x - 0.08, at.x + 0.08, share * 1.16 - 0.08)).rgb;
        c *= mix(1.0, 1.5 * smoothstep(0.5, 0.3, length(cell)), fine);
        gl_FragColor = vec4(c * mix(0.85, 1.15, eve), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(34, 12), face);
  screen.position.set(0, 9.6, 0.47);
  group.add(screen);
  group.traverse((node) => node.layers.enable(1));
  group.position.set(-128, 0, 212);
  group.rotation.y = Math.atan2(-330 + 128, 290 - 212); // faces the opening view
  const step = (time: number) => {
    group.position.y = Math.sin(time * 0.6) * 0.07;
    group.rotation.z = Math.sin(time * 0.5) * 0.004;
    const turn = time / 7;
    const at = Math.floor(turn);
    face.uniforms.a.value = maps[at % maps.length];
    face.uniforms.b.value = maps[(at + 1) % maps.length];
    face.uniforms.share.value = maps.length > 1 ? Math.max(0, (turn % 1) * 6 - 5) : 0;
  };
  return { group, step };
}

const paint = (pen: CanvasRenderingContext2D) => {
  const map = new THREE.CanvasTexture(pen.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
};

/** Cloth banners on the walkway lamps. Sponsors take turns from lamp to lamp. */
function banners(list: Card[], posts: number[][]): THREE.Group {
  const group = new THREE.Group();
  const shape = new THREE.PlaneGeometry(0.72, 1.7).translate(0.47, 2.55, 0);
  const arm = new THREE.BoxGeometry(0.84, 0.035, 0.035).translate(0.42, 0, 0);
  const black = new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.5 });
  const matrix = new THREE.Matrix4();
  const place = (mesh: THREE.InstancedMesh, spots: number[][], lift: number) => {
    spots.forEach(([x, y, z], i) => mesh.setMatrixAt(i, matrix.makeRotationY(0.9).setPosition(x, y + lift, z)));
    mesh.castShadow = true;
    group.add(mesh);
  };
  list.forEach((card, n) => {
    const pen = sheet(360, 850);
    pen.fillStyle = '#5c0a17';
    pen.fillRect(0, 0, 360, 850);
    pen.fillStyle = '#f7f3ee';
    print(pen, card, 180, 330, 290, 420, 3);
    pen.fillRect(40, 640, 280, 3);
    print(pen, { name: 'Harbor Hack' }, 180, 730, 230, 110, 2);
    const map = paint(pen);
    const spots = posts.filter((_, i) => i % list.length === n);
    const cloth = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.8, emissive: 0xffd9a8, emissiveMap: map, emissiveIntensity: 0 });
    cloth.onBeforeRender = () => { cloth.emissiveIntensity = eve.value * 0.75; };
    // both sides read the right way round
    cloth.onBeforeCompile = (shader) => {
      const flip = 'vec2 seen = gl_FrontFacing ? vMapUv : vec2(1.0 - vMapUv.x, vMapUv.y);';
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <map_fragment>', `${flip} diffuseColor *= texture2D(map, seen);`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= texture2D(emissiveMap, seen).rgb;');
    };
    cloth.customProgramCacheKey = () => 'banner';
    place(new THREE.InstancedMesh(shape, cloth, spots.length), spots, 0);
  });
  for (const lift of [3.42, 1.68]) place(new THREE.InstancedMesh(arm, black, posts.length), posts, lift);
  return group;
}

export async function showSponsors(scene: THREE.Scene, posts: number[][]): Promise<(time: number, finale: number, high: number) => void> {
  await document.fonts.load('750 60px "Archivo Variable"').catch(() => undefined);
  const [all, middle, main] = await Promise.all([cards(100), cards(250), cards(500)]);
  const screens = [{ name: 'Harbor Hack' }, ...middle].map((card, i) => {
    const pen = sheet(1360, 480);
    pen.fillStyle = i ? '#071522' : '#5c0a17';
    pen.fillRect(0, 0, 1360, 480);
    pen.fillStyle = i ? '#ffc045' : '#ffffff';
    print(pen, card, 680, 248, 1180, 330, 1);
    return paint(pen);
  });
  const float = barge([screens[1], screens[0], ...screens.slice(2)]);
  const show = drones([...main, { name: 'Harbor Hack' }].map(formation));
  show.points.position.set(118, 190, 66);
  show.points.rotation.y = Math.atan2(330 - 118, 330 - 66); // faces the last view
  scene.add(float.group, show.points, banners(all, posts));
  return (time, finale, high) => {
    float.step(time);
    show.step(time, finale, high);
  };
}
