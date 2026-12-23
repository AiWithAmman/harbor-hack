import * as THREE from 'three';
import { upright } from './content';
import { crisp } from './crisp';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { float } from './nature';
import { eve, material } from './materials';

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
  // the same worn steel as the ships: vertex tints at half strength, texture scaled in metres
  const tinted = (shape: THREE.BufferGeometry, tint: number[], metres = 1) => {
    const count = shape.getAttribute('position').count;
    shape.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3).map((_, i) => tint[i % 3] / 2), 3));
    const uv = shape.getAttribute('uv');
    for (let i = 0; i < count; i++) uv.setXY(i, uv.getX(i) * metres, uv.getY(i) * metres);
    return shape;
  };
  const parts: Record<string, THREE.BufferGeometry[]> = {};
  const put = (shape: THREE.BufferGeometry, look: string, x: number, y: number, z: number, turn = [0, 0, 0]) => {
    const at = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(turn[0], turn[1], turn[2])).setPosition(x, y, z);
    (parts[look] ??= []).push((shape.index ? shape.toNonIndexed() : shape).applyMatrix4(at));
  };
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, tint: number[], look = 'paint') => put(tinted(new THREE.BoxGeometry(w, h, d), tint, 4), look, x, y, z);
  const rod = (r: number, long: number, x: number, y: number, z: number, tint: number[], turn = [0, 0, 0]) => put(tinted(new THREE.CylinderGeometry(r, r, long, 8), tint), 'paint', x, y, z, turn);
  const GREY = [0.2, 0.215, 0.23], DARK = [0.05, 0.055, 0.06], RUST = [0.2, 0.12, 0.08], SAFETY = [0.8, 0.45, 0.04];

  // pontoon with raked ends, a rubbing strake and a worn deck
  const side = new THREE.Shape([[-23.5, 1.6], [23.5, 1.6], [23.5, 0.7], [20.5, -1.2], [-20.5, -1.2], [-23.5, 0.7]].map(([x, y]) => new THREE.Vector2(x, y)));
  put(tinted(new THREE.ExtrudeGeometry(side, { depth: 13, bevelEnabled: false }).translate(0, 0, -6.5), [0.13, 0.15, 0.17]), 'hull', 0, 0, 0);
  box(47.2, 0.28, 0.24, 0, 1.38, 6.6, RUST);
  box(46.4, 0.06, 12.4, 0, 1.63, 0, [0.21, 0.2, 0.185], 'deck');
  // old tyres as fenders
  for (let x = -20; x <= 20; x += 4) put(tinted(new THREE.TorusGeometry(0.62, 0.23, 8, 18), [0.022, 0.022, 0.024]), 'paint', x + Math.sin(x * 3) * 0.35, 0.72 + Math.sin(x * 7) * 0.09, 6.78);
  // railings along the back and the ends, bollards at the corners
  for (let x = -22.6; x <= 22.7; x += 2.26) rod(0.035, 1.1, x, 2.2, -6.2, SAFETY);
  for (const y of [2.2, 2.74]) rod(0.03, 45.2, 0, y, -6.2, SAFETY, [0, 0, Math.PI / 2]);
  for (const x of [-22.6, 22.6]) {
    for (let z = -6.2; z <= 6.3; z += 2.5) rod(0.035, 1.1, x, 2.2, z, SAFETY);
    for (const y of [2.2, 2.74]) rod(0.03, 12.4, x, y, 0, SAFETY, [Math.PI / 2, 0, 0]);
    for (const z of [-4.6, 5.4]) { rod(0.2, 0.7, x * 0.93, 1.95, z, DARK); rod(0.29, 0.1, x * 0.93, 2.32, z, DARK); }
  }
  // generator, control cabin, fuel drums and a coil of cable
  box(4.2, 1.9, 1.7, -15.6, 2.7, 4.2, [0.55, 0.54, 0.5]); box(3.2, 1.1, 0.06, -15.6, 2.75, 5.07, DARK); rod(0.09, 0.9, -17, 4, 4.2, DARK);
  box(2.4, 2.4, 2, 17.6, 2.9, 4, [0.6, 0.6, 0.57]); box(1.1, 0.7, 0.05, 17.4, 3.3, 5.02, DARK);
  for (const [x, z] of [[-11.6, 4.4], [-10.8, 4.7], [-11.1, 3.7]]) rod(0.3, 0.9, x, 2.1, z, [0.05, 0.12, 0.3]);
  for (let i = 0; i < 3; i++) put(tinted(new THREE.TorusGeometry(0.62 - i * 0.06, 0.07, 6, 20), DARK), 'paint', 12.6, 1.74 + i * 0.13, 4.6, [Math.PI / 2, 0, 0]);
  // the wall itself: legs, a thin cabinet edge, and a scaffold with braces behind
  box(43, 16.9, 0.55, 0, 11.75, 0.12, [0.09, 0.095, 0.1]);
  for (let x = -20; x <= 20; x += 5) {
    box(0.32, 18.4, 0.32, x, 10.8, -0.5, GREY); box(0.24, 14.5, 0.24, x, 8.8, -3.4, GREY);
    for (let y = 3; y < 15; y += 4) { const brace = Math.hypot(2.9, 4); rod(0.06, brace, x, y + 1.6, -1.95, GREY, [Math.atan2(2.9, 4), 0, 0]); }
    box(0.5, 2, 0.5, x, 2.6, 0.1, GREY);
  }
  for (const y of [7, 11, 15]) box(40.4, 0.14, 0.14, 0, y, -3.4, GREY);
  for (const [look, shapes] of Object.entries(parts)) { // one mesh per material keeps it cheap to draw
    const mesh = new THREE.Mesh(mergeGeometries(shapes), material(look));
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  const face = new THREE.ShaderMaterial({
    uniforms: { a: { value: maps[0] }, b: { value: maps[0] }, share: { value: 0 }, eve },
    vertexShader: 'varying vec2 at; void main(){ at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D a, b; uniform float share, eve; varying vec2 at;
      void main(){ vec2 cell = fract(at * vec2(336.0, 128.0)) - 0.5; float fine = clamp(1.0 - fwidth(at.x) * 336.0 * 1.4, 0.0, 1.0);
        vec3 c = mix(texture2D(a, at), texture2D(b, at), smoothstep(at.x - 0.08, at.x + 0.08, share * 1.16 - 0.08)).rgb;
        c *= mix(1.0, 1.5 * smoothstep(0.5, 0.3, length(cell)), fine);
        // made of one-metre cabinets, each a touch different, with hairline gaps; the unlit parts still catch the sky
        vec2 unit = at * vec2(42.0, 16.0), id = floor(unit), gap = abs(fract(unit) - 0.5); float near = clamp(1.0 - fwidth(unit.x) * 3.0, 0.0, 1.0);
        c *= 0.95 + 0.08 * fract(sin(dot(id, vec2(12.99, 78.23))) * 437.5); c *= 1.0 - 0.35 * near * step(0.485, max(gap.x, gap.y));
        c += mix(vec3(0.017, 0.02, 0.026), vec3(0.03, 0.028, 0.027), at.y) * (1.0 - eve * 0.8);
        gl_FragColor = vec4(c * mix(0.85, 1.15, eve), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(42, 16), face);
  screen.position.set(0, 11.8, 0.42);
  group.add(screen);
  group.traverse((node) => node.layers.enable(1));
  crisp(screen, true);
  // beside the ship in the opening view; a phone sees a narrower slice, so there it floats further left
  const rest = new THREE.Quaternion();
  let phone: boolean | undefined;
  const moor = () => { // again whenever the window changes between the two layouts
    if (phone === upright()) return;
    phone = upright();
    const angle = THREE.MathUtils.degToRad(phone ? 33.5 : 21.5);
    const away = phone ? 82 : 178;
    group.scale.setScalar(phone ? 0.5 : 1);
    group.position.set(-330 + Math.cos(angle) * away, 0, 290 - Math.sin(angle) * away);
    rest.setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle - Math.PI / 2);
  };
  const step = (time: number, stop: number) => {
    group.visible = !upright() || stop < 1.5; // on a phone the later stops fly through this spot
    moor();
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
