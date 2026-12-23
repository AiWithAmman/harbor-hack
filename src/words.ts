import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { stops, upright } from './content';
import { float } from './nature';
import { crisp } from './crisp';
import { eve, material } from './materials';

/*
 * Every text of the site stands somewhere in the scene: floating letters, the entrance wall, a road sign,
 * containers on the pier, the clock tower (blender/campus.py), the scoreboard of the playing field, a parking sign, a notice board and drones.
 * The same words stay in content.ts for screen readers and for browsers without 3D. Change both together.
 */

type Pen = CanvasRenderingContext2D;
interface Line { one?: boolean; text: string; size: number; color?: string; weight?: number; after?: number; wide?: boolean; align?: 'left' | 'center' | 'right' }

const FONT = '"Archivo Variable", sans-serif';

/** A canvas drawn in metres. */
function sheet(w: number, h: number, sharp: number): Pen {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * sharp);
  canvas.height = Math.round(h * sharp);
  const pen = canvas.getContext('2d')!;
  pen.scale(sharp, sharp);
  pen.textBaseline = 'alphabetic';
  return pen;
}

/** Writes lines from the top down, wrapping at the given width, smaller if they would not fit the height. Returns where the next line would start. */
function write(pen: Pen, x: number, y: number, width: number, lines: Line[], height = Infinity, scale = 1, dry = false): number {
  if (height < Infinity) {
    let k = 1;
    while (k > 0.4 && write(pen, x, 0, width, lines, Infinity, k, true) > height) k -= 0.01;
    return write(pen, x, y, width, lines, Infinity, k);
  }
  for (const line of lines) {
    const { text, color = '#fff', weight = 600, wide = false, align = 'left', one = false } = line;
    let size = line.size * scale;
    // canvas rounds tiny font sizes, so draw large and scale down
    pen.save();
    pen.fillStyle = color;
    pen.font = `${weight} 100px ${FONT}`;
    if ('fontStretch' in pen) (pen as unknown as { fontStretch: string }).fontStretch = wide ? 'expanded' : 'normal';
    pen.textAlign = align;
    if (one) size = Math.min(size, (width / pen.measureText(text).width) * 100); // stays on one line
    const unit = size / 100;
    const rows: string[] = [];
    for (const part of text.split('\n')) {
      let row = '';
      for (const word of part.split(' ')) {
        const next = row ? `${row} ${word}` : word;
        if (row && pen.measureText(next).width * unit > width) { rows.push(row); row = word; } else row = next;
      }
      rows.push(row);
    }
    const at = align === 'left' ? x : align === 'right' ? x + width : x + width / 2;
    for (const row of rows) {
      if (dry) { y += size * 1.17; continue; }
      pen.save();
      pen.translate(at, y + size * 0.82);
      pen.scale(unit, unit);
      pen.fillText(row, 0, 0);
      pen.restore();
      y += size * 1.17;
    }
    pen.restore();
    y += (line.after ?? 0) * scale;
  }
  return y;
}

function picture(pen: Pen): THREE.CanvasTexture {
  const map = new THREE.CanvasTexture(pen.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 16;
  return map;
}

/** Collects boxes and rods and joins them into one mesh per material. */
class Frame {
  private readonly parts: Record<string, THREE.BufferGeometry[]> = {};
  constructor(private readonly group: THREE.Group) {}
  put(shape: THREE.BufferGeometry, look: string, tint: number[], x: number, y: number, z: number, turn = [0, 0, 0]): void {
    const flat = shape.index ? shape.toNonIndexed() : shape;
    flat.setAttribute('color', new THREE.BufferAttribute(new Float32Array(flat.getAttribute('position').count * 3).map((_, i) => tint[i % 3] / 2), 3));
    (this.parts[look] ??= []).push(flat.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(turn[0], turn[1], turn[2])).setPosition(x, y, z)));
  }
  box(w: number, h: number, d: number, x: number, y: number, z: number, tint: number[], look = 'paint'): void {
    const shape = new THREE.BoxGeometry(w, h, d);
    const uv = shape.getAttribute('uv');
    for (let i = 0; i < 24; i++) uv.setXY(i, uv.getX(i) * (i < 8 ? d : w), uv.getY(i) * (i > 7 && i < 16 ? d : h)); // textures are measured in metres
    this.put(shape, look, tint, x, y, z);
  }
  rod(r: number, long: number, x: number, y: number, z: number, tint: number[], turn = [0, 0, 0], look = 'paint'): void { this.put(new THREE.CylinderGeometry(r, r, long, 12), look, tint, x, y, z, turn); }
  done(): void {
    for (const [look, shapes] of Object.entries(this.parts)) {
      const mesh = new THREE.Mesh(mergeGeometries(shapes), material(look));
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
    }
  }
}

const GREY = [0.3, 0.31, 0.32];
const DARK = [0.06, 0.065, 0.07];
const PIER = 3; // height of the pier deck beside the ship
const WOOD = [0.42, 0.3, 0.2];

/** A printed face. It is lit like everything else, plus lamps of its own after dark. */
function face(pen: Pen, w: number, h: number, day: number, dusk: number, rough = 0.6): THREE.Mesh {
  const map = picture(pen);
  const paper = new THREE.MeshStandardMaterial({ map, roughness: rough, emissive: 0xffffff, emissiveMap: map });
  paper.onBeforeRender = () => { paper.emissiveIntensity = day + (dusk - day) * eve.value; };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), paper);
  mesh.receiveShadow = true;
  crisp(mesh);
  return mesh;
}

/** Spot seen from a stop: degrees to the left of where its camera looks, and metres away. The sign faces along the view, so its lines stay straight. */
function seen(stop: string, left: number, away: number, phone: boolean): { x: number; z: number; turn: number } {
  const { eye, look, narrow } = stops.find(({ id }) => id === stop)!;
  const [from, to] = phone && narrow ? [narrow.eye, narrow.look] : [eye, look];
  const way = Math.atan2(-(to[2] - from[2]), to[0] - from[0]) + THREE.MathUtils.degToRad(left);
  return { x: from[0] + Math.cos(way) * away, z: from[2] - Math.sin(way) * away, turn: way - THREE.MathUtils.degToRad(left * 0.75) - Math.PI / 2 };
}

interface Placed { group: THREE.Group; set: (phone: boolean) => void }

function place(group: THREE.Group, stop: string, wide: number[], tall: number[], y = 0): Placed {
  return { group, set: (phone) => {
    const [left, away, scale = 1, twist = 0, lift = 0] = phone ? tall : wide;
    const spot = seen(stop, left, away, phone);
    group.position.set(spot.x, y + lift, spot.z);
    group.rotation.set(0, spot.turn + THREE.MathUtils.degToRad(twist), 0);
    group.scale.setScalar(scale);
  } };
}

/** HARBOR HACK in letters as tall as a house, on a barge that also carries the date. */
function title(letters: THREE.Object3D): Placed {
  const group = new THREE.Group();
  const frame = new Frame(group);
  const W = 86, H = 16;
  const hull = new THREE.Shape([[-46, 1.7], [46, 1.7], [46, 0.8], [42, -1.3], [-42, -1.3], [-46, 0.8]].map(([x, y]) => new THREE.Vector2(x, y)));
  frame.put(new THREE.ExtrudeGeometry(hull, { depth: 15, bevelEnabled: false }).translate(0, 0, -9), 'hull', [0.13, 0.15, 0.17], 0, 0, 0);
  frame.box(91, 0.06, 14.4, 0, 1.73, -1.5, [0.2, 0.19, 0.18], 'deck');
  for (let x = -43; x <= 43; x += 4.3) frame.put(new THREE.TorusGeometry(0.66, 0.25, 8, 16), 'paint', [0.022, 0.022, 0.024], x + Math.sin(x * 3) * 0.3, 0.7, 6.3);
  frame.box(W + 1, H + 1, 0.8, 0, 3 + H / 2, 0, DARK);
  frame.box(W + 1.4, 0.7, 3.4, 0, 3.6 + H, -0.4, GREY);
  for (let x = -40; x <= 40; x += 8) {
    frame.box(0.45, H + 3, 0.45, x, 2 + H / 2, -1, GREY);
    frame.box(0.35, H, 0.35, x, 1.8 + H / 2, -6.4, GREY);
    frame.rod(0.12, Math.hypot(5.4, H), x, 1.8 + H / 2, -3.7, GREY, [Math.atan2(5.4, H), 0, 0]);
    frame.rod(0.12, 11, x, H + 8, -2.6, GREY, [0.2, 0, 0]);
  }
  frame.done();
  const pen = sheet(W, H, 23.8);
  pen.fillStyle = '#0a1826';
  pen.fillRect(0, 0, W, H);
  write(pen, 3, 1.35, 47, [{ text: 'Five hours to build software that helps our campus and our island.', size: 3.9 }], H - 2.6);
  pen.fillStyle = '#ffffff40';
  pen.fillRect(51.6, 1.9, 0.14, H - 3.8);
  write(pen, 54, 1.5, 31, [{ text: 'Friday night, 7 PM', size: 3.35, color: '#ffc045', weight: 720 }, { text: 'Date to be announced', size: 2.75, after: 0.7 }, { text: 'Texas A&M University\nat Galveston', size: 2.75 }], H - 2.8);
  const board = face(pen, W, H, 0.42, 0.75);
  board.position.set(0, 3 + H / 2, 0.42);
  const size = new THREE.Box3().setFromObject(letters).getSize(new THREE.Vector3());
  letters.scale.setScalar(W / size.x);
  letters.position.set(0, H + 3.9, 0.2);
  group.add(board, letters);
  return place(group, 'top', [13, 144, 1, -2], [0, 158]);
}

/** Raised letters on a wall. They throw a small shadow and shine a little after dark. */
function letters(pen: Pen, w: number, h: number, draw: (pen: Pen) => void, day: number, dusk: number): THREE.Mesh {
  pen.save();
  pen.shadowColor = 'rgba(20, 12, 8, 0.75)';
  pen.shadowBlur = 2;
  pen.shadowOffsetX = 3;
  pen.shadowOffsetY = 3;
  draw(pen);
  pen.restore();
  const mesh = face(pen, w, h, day, dusk, 0.5);
  const paint = mesh.material as THREE.MeshStandardMaterial;
  paint.transparent = true;
  paint.depthWrite = false;
  return mesh;
}

/** The stone entrance wall on the main lawn. */
function entrance(): Placed {
  const group = new THREE.Group();
  const frame = new Frame(group);
  const W = 15, H = 5.4, STONE = [1, 0.97, 0.9], BRICK = [0.62, 0.5, 0.44];
  frame.box(W + 3.4, 0.9, 2.3, 0, 0.45, 0, BRICK, 'redbrick');
  frame.box(W + 3.7, 0.16, 2.6, 0, 0.98, 0, STONE, 'concrete');
  frame.box(W, H, 1, 0, 1.06 + H / 2, 0, STONE, 'limestone');
  frame.box(W + 0.4, 0.26, 1.4, 0, 1.19 + H, 0, STONE, 'concrete');
  for (const x of [-W / 2 - 0.75, W / 2 + 0.75]) {
    frame.box(1.6, H + 0.9, 1.6, x, 1.06 + (H + 0.9) / 2, 0, BRICK, 'redbrick');
    frame.box(1.9, 0.26, 1.9, x, 2.09 + H, 0, STONE, 'concrete');
  }
  for (const x of [-5, 0, 5]) frame.box(0.5, 0.22, 0.32, x, 1.15, 0.95, DARK); // floodlights at the foot
  frame.done();
  const board = letters(sheet(W, H, 128), W, H, (pen) => write(pen, 0.7, 0.62, W - 1.4, [
    { text: 'Open to everyone', one: true, size: 1.75, weight: 780, wide: true, align: 'center', color: '#5c0d1a', after: 0.35 },
    { text: 'Teams of 3 or 4. Free to join.', one: true, size: 1.02, weight: 680, align: 'center', color: '#2b2422' },
    { text: 'Software only.', size: 1.02, weight: 680, align: 'center', color: '#2b2422' },
  ], H - 1), 0.03, 0.03);
  board.position.set(0, 1.06 + H / 2, 0.52);
  group.add(board);
  return place(group, 'about', [-9, 27], [0, 31], 1.7);
}

/** A highway sign on pilings beside the channel. */
function road(): Placed {
  const group = new THREE.Group();
  const frame = new Frame(group);
  const W = 20, H = 11.6;
  for (const x of [-7.4, 7.4]) { frame.rod(0.42, 17, x, 6.4, -0.75, WOOD, [0, 0, 0], 'wood'); frame.box(1, 0.3, 1, x, 15, -0.75, DARK); }
  for (const y of [6, 9.8, 13.4]) frame.box(W - 1, 0.32, 0.22, 0, y, -0.24, GREY);
  frame.box(W + 0.1, H + 0.1, 0.12, 0, 9.8, -0.07, GREY);
  frame.done();
  const pen = sheet(W, H, 96);
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, W, H);
  pen.fillStyle = '#0b5c3a';
  pen.beginPath(); pen.roundRect(0.2, 0.2, W - 0.4, H - 0.4, 0.55); pen.fill();
  write(pen, 1.1, 0.95, W - 2, [{ text: 'Build it your way', one: true, size: 2.3, weight: 720, wide: true, after: 0.5 }, { text: 'Write an app, dig into data or design a prototype in Figma.', size: 1.26, after: 0.45 }, { text: 'You have three hours. AI tools are allowed.', size: 1.26 }], H - 1.7);
  const board = face(pen, W, H, 0.34, 0.6, 0.45);
  board.position.set(0, 9.8, 0);
  group.add(board);
  return place(group, 'build', [12, 45], [0, 36, 1, 0, -3.4]);
}

/** Locked containers on the pier beside the ship, lettered like the ones of a shipping line. */
function containers(): Placed {
  const group = new THREE.Group();
  const frame = new Frame(group);
  const L = 12.2, H = 2.75, D = 2.44;
  const stack = (x: number, y: number, z: number, tint: number[], sign?: string, lines?: Line[], inset = 0.3) => {
    const edge = tint.map((c) => c * 0.7);
    frame.box(L - 0.2, H - 0.2, D - 0.2, x, y + H / 2, z, tint);
    for (const a of [-1, 1]) {
      for (const b of [-1, 1]) {
        frame.box(0.16, H, 0.16, x + a * (L / 2 - 0.08), y + H / 2, z + b * (D / 2 - 0.08), edge);
        for (const c of [0.07, H - 0.07]) frame.box(0.24, 0.14, 0.2, x + a * (L / 2 - 0.11), y + c, z + b * (D / 2 - 0.08), [0.2, 0.2, 0.2]);
      }
      for (const c of [0.08, H - 0.07]) frame.box(L, 0.14, 0.12, x, y + c, z + a * (D / 2 - 0.06), edge);
    }
    const w = L - 0.32, h = H - 0.28;
    const pen = sheet(w, h, 128);
    pen.fillStyle = sign ?? '#4a4f52';
    pen.fillRect(0, 0, w, h);
    if (lines) write(pen, 0.45, inset, w - 0.9, lines, h - inset * 1.4);
    // years at sea: faded patches and rust that ran down from the top rail
    for (let i = 0; i < 90; i++) {
      const at = ((i * 0.618 + y * 0.37) % 1) * w, long = 0.2 + ((i * 0.377) % 1) * 1.5;
      const run = pen.createLinearGradient(0, 0, 0, long);
      run.addColorStop(0, `rgba(58, 26, 12, ${0.1 + 0.25 * ((i * 0.71) % 1)})`);
      run.addColorStop(1, 'rgba(58, 26, 12, 0)');
      pen.fillStyle = run;
      pen.fillRect(at, 0, 0.02 + 0.07 * ((i * 0.29) % 1), long);
    }
    const side = face(pen, w, h, 0.12, 0.6, 0.62);
    side.geometry = ribs(w, h);
    side.position.set(x, y + H / 2, z + D / 2 - 0.07);
    group.add(side);
  };
  const RED = [0.36, 0.035, 0.06], BLUE = [0.05, 0.12, 0.24];
  for (const [x, tint, paint] of [[-12.6, [0.3, 0.31, 0.3], '#4a4f52'], [0, [0.36, 0.2, 0.07], '#70431c'], [12.7, BLUE, '#1b3a58']] as const) stack(x, 0, x * 0.004, [...tint], paint);
  stack(12.8, H, 0, [0.3, 0.31, 0.3]);
  stack(0, H, 0, BLUE, '#17324f', [{ text: 'You will see them at check-in, all at the same time. Each one is about real life on our campus and our island.', size: 0.56, weight: 640 }], 0.26);
  stack(0, H * 2, 0.02, RED, '#6d1320', [{ text: 'secret until 7 PM', one: true, size: 1.5, weight: 780, wide: true }], 0.46);
  stack(0, H * 3, -0.02, RED, '#6d1320', [{ text: 'The problems stay', one: true, size: 1.5, weight: 780, wide: true }], 0.46);
  frame.done();
  return place(group, 'problems', [8, 27], [0, 22.5], PIER);
}

/** The corrugated steel of a container wall. */
function ribs(w: number, h: number): THREE.BufferGeometry {
  const RIBS = 43, DEEP = 0.036;
  const edge: [number, number][] = [];
  for (let i = 0; i < RIBS; i++) for (const [at, z] of [[0, 0], [0.32, 0], [0.5, -DEEP], [0.82, -DEEP]]) edge.push([(i + at) / RIBS, z]);
  edge.push([1, 0]);
  const spots: number[] = [], uvs: number[] = [];
  for (let i = 0; i < edge.length - 1; i++) {
    const [[a, p], [b, q]] = [edge[i], edge[i + 1]];
    for (const [u, z, v] of [[a, p, 0], [b, q, 0], [b, q, 1], [a, p, 0], [b, q, 1], [a, p, 1]]) { spots.push((u - 0.5) * w, (v - 0.5) * h, z); uvs.push(u, v); }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  shape.computeVertexNormals();
  return shape;
}

/** The scoreboard at the end of the playing field. */
function score(): Placed {
  const group = new THREE.Group();
  const frame = new Frame(group);
  const W = 15, H = 9.8, UP = 2.4, MAROON = [0.34, 0.03, 0.06];
  for (const x of [-5.2, 5.2]) { frame.box(0.45, UP + H, 0.45, x, (UP + H) / 2, -0.55, GREY); frame.box(1.1, 0.3, 1.1, x, 0.15, -0.55, [0.8, 0.8, 0.78], 'concrete'); }
  frame.box(W + 0.5, H + 0.5, 0.6, 0, UP + H / 2, -0.33, MAROON);
  frame.box(W + 0.9, 0.2, 1.1, 0, UP + H + 0.36, -0.2, MAROON);
  frame.done();
  const pen = sheet(W, H, 124);
  pen.fillStyle = '#4f0d19';
  pen.fillRect(0, 0, W, H);
  write(pen, 0.6, 0.42, W - 1.2, [{ text: 'What judges look for', one: true, size: 1.12, weight: 760, wide: true, align: 'center' }]);
  let y = 1.95;
  for (const [what, points] of [['You understand the problem', '30'], ['It is useful and creative', '30'], ['The demo or prototype works', '20'], ['Your pitch and answers', '20']]) {
    write(pen, 0.75, y + 0.14, 11, [{ text: what, size: 0.76, weight: 640 }]);
    pen.fillStyle = '#0b0b0c';
    pen.beginPath(); pen.roundRect(W - 2.9, y - 0.02, 2.15, 1.04, 0.1); pen.fill();
    write(pen, W - 2.9, y + 0.04, 2.15, [{ text: points, size: 0.95, weight: 780, color: '#ffb52e', align: 'center' }]);
    y += 1.15;
  }
  pen.fillStyle = '#0b0b0c';
  pen.beginPath(); pen.roundRect(0.6, y + 0.12, W - 1.2, H - y - 0.55, 0.12); pen.fill();
  write(pen, 0.95, y + 0.32, W - 1.9, [{ text: 'Awards: Best Overall, Best Design, Best Beginner Team', one: true, size: 0.62, weight: 700, color: '#ffb52e', after: 0.1 }, { text: 'A beginner team has at least half its members at their first hackathon.', size: 0.66 }], H - y - 0.8);
  const board = face(pen, W, H, 0.3, 0.82);
  board.position.set(0, UP + H / 2, 0);
  group.add(board);
  return place(group, 'judging', [11, 25.5], [0, 26.5], 1.75);
}

const LOTS = [
  { x: -148, z: -207, name: 'P1', text: 'Beside the Academic Complex. Cross the Pelican Island bridge, take the first right into campus and it is on your left.', high: 21.2 },
  { x: 101, z: -237, name: 'P2', text: 'Between the student center and the library. Use it if Lot 1 is full.', high: 18.8 },
];

/** A sign on a pole over each free lot, always square to the camera. The links of the page lie on their buttons. */
function lots(scene: THREE.Scene): (at: number, camera: THREE.PerspectiveCamera, phone: boolean) => void {
  const W = 40, KEY = { x: 1.8, w: 16.4, h: 3.9 };
  const links = [...document.querySelectorAll<HTMLElement>('#parking .actions a')];
  const signs = LOTS.map(({ name, text, high: H }) => {
    const y = H - 5.4;
    const pen = sheet(W, H, 28);
    pen.fillStyle = '#fff';
    pen.beginPath(); pen.roundRect(0, 0, W, H, 1.5); pen.fill();
    pen.fillStyle = '#0a4fc4';
    pen.beginPath(); pen.roundRect(0.45, 0.45, W - 0.9, H - 0.9, 1.15); pen.fill();
    pen.fillStyle = '#ffc045';
    pen.beginPath(); pen.roundRect(1.8, 1.7, 6.6, 4.5, 0.8); pen.fill();
    write(pen, 1.8, 2.15, 6.6, [{ text: name, size: 3.5, weight: 800, color: '#0a2a66', align: 'center' }]);
    write(pen, 9.8, 2.1, W - 11.4, [{ text: 'Free parking', one: true, size: 3.6, weight: 760, wide: true }]);
    write(pen, 1.8, 7.3, W - 3.2, [{ text, size: 2.12, weight: 620 }], y - 7.3);
    pen.fillStyle = '#6a0f1d';
    pen.beginPath(); pen.roundRect(KEY.x, y, KEY.w, KEY.h, 0.7); pen.fill();
    write(pen, KEY.x, y + 0.72, KEY.w, [{ text: 'Get directions', size: 2.1, weight: 700, align: 'center' }]);
    const board = face(pen, W, H, 0.3, 0.92);
    const paper = board.material as THREE.MeshStandardMaterial;
    paper.transparent = true; // for the round corners
    paper.fog = false;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 10).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0xcfd6dc, emissive: 0x8f9aa5, emissiveIntensity: 0.5, roughness: 0.5 }));
    scene.add(board, pole);
    return { board, pole };
  });
  const right = new THREE.Vector3(), up = new THREE.Vector3(), corner = new THREE.Vector3();
  return (at, camera, phone) => {
    const grown = THREE.MathUtils.smoothstep(at, 5.45, 5.92) * (1 - THREE.MathUtils.smoothstep(at, 6.12, 6.5));
    signs.forEach(({ board, pole }, i) => {
      board.visible = pole.visible = grown > 0.01;
      links[i].style.visibility = grown > 0.9 ? '' : 'hidden';
      if (!board.visible) return;
      const lot = LOTS[i], H = lot.high;
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      up.setFromMatrixColumn(camera.matrixWorld, 1);
      const foot = corner.set(lot.x, 1.8, lot.z).clone();
      const deep = foot.clone().sub(camera.position).dot(camera.getWorldDirection(new THREE.Vector3()));
      const view = 2 * deep * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)); // metres from top to bottom of the picture there
      const size = Math.min((view * camera.aspect * (phone ? 0.8 : 0.285)) / W, (view * 0.36) / 20.4);
      const rise = view * (phone ? [0.035, 0.17][i] : [0.05, 0.075][i]) * grown;
      board.scale.setScalar(size * grown);
      board.quaternion.copy(camera.quaternion);
      const aside = phone ? [0.38, -0.38][i] * W * size : 0;
      board.position.copy(foot).setY(foot.y + rise).addScaledVector(up, (H / 2) * size * grown).addScaledVector(right, aside);
      pole.position.copy(foot);
      pole.scale.set(view * 0.004, rise + 1, view * 0.004);
      if (grown <= 0.9) return;
      const spot = (x: number, y: number) => {
        corner.copy(board.position).addScaledVector(right, (x - W / 2) * size * grown).addScaledVector(up, (H / 2 - y) * size * grown).project(camera);
        return [(corner.x * 0.5 + 0.5) * innerWidth, (0.5 - corner.y * 0.5) * (document.querySelector('canvas')!.clientHeight || innerHeight)];
      };
      const [x0, y0] = spot(KEY.x, H - 5.4), [x1, y1] = spot(KEY.x + KEY.w, H - 5.4 + KEY.h);
      Object.assign(links[i].style, { transform: `translate(${x0.toFixed(1)}px,${y0.toFixed(1)}px)`, width: `${(x1 - x0).toFixed(1)}px`, height: `${(y1 - y0).toFixed(1)}px` });
    });
  };
}

const QUESTIONS = [
  ['Who can join?', 'Anyone. You do not have to be a TAMUG student.'],
  ['Do I need to know how to code?', 'No. A Figma prototype or a data project counts.'],
  ['Do I need a team?', 'No. We will match you with one before the event.'],
  ['What should I bring?', 'Your laptop and a charger.'],
  ['Where do I park?', 'There are two free lots, by the Academic Complex and by the student center.'],
  ['Will there be food?', 'Yes, snacks are available throughout the hackathon.'],
  ['How do I submit my project?', 'Post it on Devpost by 10:30 PM. It is free.'],
  ['What are the rules?', 'Build it during the event, say which AI tools you used and label any sample data.'],
];

/** Notice board on the marina pilings. */
function notice(): Placed {
  const group = new THREE.Group();
  const frame = new Frame(group);
  const W = 10.8, H = 16.2;
  for (const x of [-4.9, 4.9]) { frame.rod(0.34, 21, x, 8.6, -0.5, WOOD, [0, 0, 0], 'wood'); frame.rod(0.38, 0.5, x, 19.2, -0.5, DARK); }
  for (const y of [2.4, 18.9]) frame.box(W + 0.9, 0.42, 0.5, 0, y, -0.05, WOOD, 'wood');
  for (const x of [-W / 2 - 0.2, W / 2 + 0.2]) frame.box(0.42, H + 0.7, 0.5, x, 10.65, -0.05, WOOD, 'wood');
  frame.box(W, H, 0.16, 0, 10.65, -0.12, WOOD, 'wood');
  frame.done();
  const pen = sheet(W, H, 118);
  pen.fillStyle = '#122a24';
  pen.fillRect(0, 0, W, H);
  const lines: Line[] = [{ text: 'Good to know', size: 1.15, weight: 740, wide: true, after: 0.25 }];
  for (const [ask, answer] of QUESTIONS) lines.push({ text: ask, size: 0.62, weight: 720, color: '#ffc864', after: 0.02 }, { text: answer, size: 0.55, weight: 520, after: 0.22 });
  write(pen, 0.65, 0.45, W - 1.1, lines, H - 0.9);
  const board = face(pen, W, H, 0.3, 0.8, 0.9);
  board.position.set(0, 10.65, 0);
  group.add(board);
  return place(group, 'faq', [15, 27, 0.9, 0, -1.6], [0, 19.5, 1, 0, -2]);
}

const DRONES = 1900;

/** Drones that write the last words over campus. They climb into place as you arrive. */
function drones(): { points: THREE.Points; step: (time: number, near: number, high: number) => void } {
  const pen = sheet(1000, 300, 1);
  write(pen, 0, 20, 1000, [{ text: 'Come build with us', one: true, size: 104, weight: 760, wide: true, align: 'center', after: 16 }]);
  const big = pen.getImageData(0, 0, 1000, 300).data;
  const small = sheet(1000, 300, 1);
  write(small, 0, 172, 1000, [{ text: 'Registration opens in February 2027.', one: true, size: 52, weight: 560, align: 'center' }]);
  const fine = small.getImageData(0, 0, 1000, 300).data;
  const spots: number[] = [];
  const fill = (data: Uint8ClampedArray, gap: number) => {
    for (let y = 0, row = 0; y < 300; y += gap * 0.87, row++)
      for (let x = (row % 2) * gap * 0.5; x < 1000; x += gap) if (data[(Math.floor(y) * 1000 + Math.floor(x)) * 4 + 3] > 120) spots.push((x - 500) * 0.2, (150 - y) * 0.2, 0);
  };
  fill(big, 7.4);
  fill(fine, 4.1);
  const count = Math.min(spots.length / 3, DRONES * 2);
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(spots.slice(0, count * 3), 3));
  shape.setAttribute('dice', new THREE.BufferAttribute(new Float32Array(count).map((_, i) => (i * 0.754877) % 1), 1));
  shape.setAttribute('gold', new THREE.BufferAttribute(new Float32Array(count).map((_, i) => (spots[i * 3 + 1] < -3 ? 0 : 1)), 1));
  const uniforms = { time: { value: 0 }, near: { value: 0 }, high: { value: 720 } };
  const points = new THREE.Points(shape, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float dice, gold; uniform float time, near, high; varying float glow, warm;
      void main(){
        float k = smoothstep(dice * 0.4, 0.6 + dice * 0.4, near); vec3 p = position;
        p += (1.0 - k) * vec3(sin(dice * 40.0) * 30.0, -70.0 - 40.0 * dice, sin(dice * 91.0) * 40.0);
        p += 0.09 * vec3(sin(time * 0.9 + dice * 50.0), cos(time * 1.1 + dice * 70.0), 0.0);
        vec4 eye = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp(high * mix(1.5, 2.5, gold) / -eye.z, 1.8, 12.0); glow = k * (0.85 + 0.15 * sin(time * 2.0 + dice * 60.0)); warm = gold;
      }`,
    fragmentShader: `varying float glow, warm; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0;
      vec3 c = mix(vec3(0.86, 0.93, 1.0), vec3(1.0, 0.74, 0.34), warm);
      gl_FragColor = vec4((c * exp(-r * r * 6.0) * 0.9 + mix(c, vec3(1.0), 0.45) * 1.9 * smoothstep(0.6, 0.2, r)) * glow * smoothstep(1.0, 0.7, r), 1.0); }`,
  }));
  points.frustumCulled = false;
  points.renderOrder = 3;
  crisp(points);
  const { eye } = stops[stops.length - 1];
  points.position.set(122, 176, 72);
  points.rotation.y = Math.atan2(eye[0] - 122, eye[2] - 72);
  return { points, step: (time, near, high) => {
    points.visible = near > 0.01;
    uniforms.time.value = time;
    uniforms.near.value = near;
    uniforms.high.value = high;
  } };
}

/** Puts all the words into the scene. The returned function moves what moves. */
export async function showWords(scene: THREE.Scene, letters: THREE.Object3D): Promise<(time: number, at: number, high: number, camera: THREE.PerspectiveCamera) => void> {
  await Promise.all(['600', '750'].map((weight) => document.fonts.load(`${weight} 60px "Archivo Variable"`))).catch(() => undefined);
  const barge = title(letters);
  const standing = [barge, entrance(), road(), score(), notice(), containers()];
  const all = standing;
  for (const { group } of standing) scene.add(group);
  for (const { group } of [barge, all[2], all[4]]) group.traverse((node) => node.layers.enable(1)); // these stand in water, so it mirrors them
  const park = lots(scene);
  const show = drones();
  scene.add(show.points);
  const rest = new THREE.Quaternion();
  let phone: boolean | undefined;
  const arrange = () => {
    if (phone === upright()) return;
    phone = upright();
    for (const item of all) item.set(phone);
    rest.copy(barge.group.quaternion);
  };
  arrange();
  return (time, at, high, camera) => {
    arrange();
    float(barge.group, rest, time, 0.3, 0.1);
    // on a phone the camera later flies through these spots
    barge.group.visible = at < 1.4;
    all[2].group.visible = at < 3.2;
    park(at, camera, phone!);
    show.step(time, THREE.MathUtils.smoothstep(at, stops.length - 1.45, stops.length - 1.02), high);
  };
}
