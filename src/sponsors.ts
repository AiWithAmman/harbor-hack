import * as THREE from 'three';
import { float } from './nature';
import { eve } from './materials';

interface Sponsor {
  name: string;
  screen: boolean; // true: on the screen next to the ship, false: only on the walkway lamps
  logo?: string; // file in public/logos, light artwork on a transparent background
}

/** Add a sponsor here and it shows up in the 3D scene. */
export const sponsors: Sponsor[] = [];

/** Always on the screen, alone or after the sponsors. */
const INVITE = ['Willing to sponsor?', 'We have always got', 'a space for you.'];

type Card = { name: string; image?: HTMLImageElement };

async function cards(screenOnly: boolean): Promise<Card[]> {
  const chosen = sponsors.filter((sponsor) => sponsor.screen || !screenOnly);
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

/** A work barge in the channel that carries a lit screen. */
function barge(maps: THREE.Texture[]): { group: THREE.Group; step: (time: number, stop: number) => void } {
  const group = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.6, metalness: 0.3 });
  const deck = new THREE.MeshStandardMaterial({ color: 0x4a4238, roughness: 0.9 });
  const add = (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  };
  add(46, 2.2, 13, 0, 0.5, 0, steel);
  add(45.4, 0.1, 12.4, 0, 1.63, 0, deck);
  add(43.2, 17.2, 0.9, 0, 11.8, 0, steel);
  for (const x of [-18, -6, 6, 18]) {
    add(0.5, 3, 0.5, x, 3, 0, steel);
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.35, 15, 0.35), steel);
    brace.position.set(x, 8, -3.3);
    brace.rotation.x = 0.42;
    group.add(brace);
  }
  const face = new THREE.ShaderMaterial({
    uniforms: { a: { value: maps[0] }, b: { value: maps[0] }, share: { value: 0 }, eve },
    vertexShader: 'varying vec2 at; void main(){ at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D a, b; uniform float share, eve; varying vec2 at;
      void main(){ vec2 cell = fract(at * vec2(336.0, 128.0)) - 0.5; float fine = clamp(1.0 - fwidth(at.x) * 336.0 * 1.4, 0.0, 1.0);
        vec3 c = mix(texture2D(a, at), texture2D(b, at), smoothstep(at.x - 0.08, at.x + 0.08, share * 1.16 - 0.08)).rgb;
        c *= mix(1.0, 1.5 * smoothstep(0.5, 0.3, length(cell)), fine);
        gl_FragColor = vec4(c * mix(0.85, 1.15, eve), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(42, 16), face);
  screen.position.set(0, 11.8, 0.47);
  group.add(screen);
  group.traverse((node) => node.layers.enable(1));
  // beside the ship in the opening view; a phone sees a narrower slice, so there it floats further left
  const angle = THREE.MathUtils.degToRad(innerWidth < 800 ? 33.5 : 21.5);
  const away = innerWidth < 800 ? 128 : 178;
  group.position.set(-330 + Math.cos(angle) * away, 0, 290 - Math.sin(angle) * away);
  group.rotation.y = angle - Math.PI / 2;
  const rest = group.quaternion.clone();
  const step = (time: number, stop: number) => {
    group.visible = innerWidth >= 800 || stop < 1.5; // on a phone the later stops fly through this spot
    float(group, rest, time, 0.45, 0.22);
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

export async function showSponsors(scene: THREE.Scene, posts: number[][]): Promise<(time: number, stop: number) => void> {
  await document.fonts.load('750 60px "Archivo Variable"').catch(() => undefined);
  const [all, main] = await Promise.all([cards(false), cards(true)]);
  const screen = () => {
    const pen = sheet(1344, 512);
    pen.fillStyle = '#071522';
    pen.fillRect(0, 0, 1344, 512);
    pen.fillStyle = '#ffffff';
    return pen;
  };
  const maps = main.map((card) => {
    const pen = screen();
    print(pen, card, 672, 262, 1160, 370, 2);
    return paint(pen);
  });
  const invite = screen();
  INVITE.forEach((line, i) => {
    invite.fillStyle = i ? '#ffffff' : '#ffc045';
    print(invite, { name: line }, 672, 112 + i * 148, 1220, 150, 1);
  });
  maps.push(paint(invite));
  const float = barge(maps);
  scene.add(float.group);
  if (all.length) scene.add(banners(all, posts)); // lamps stay bare until there is a sponsor
  return float.step;
}
