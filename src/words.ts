import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { stops, upright } from './content';
import { float } from './nature';
import { eve, material } from './materials';

/*
 * Every text of the site stands somewhere in the scene: floating letters, paint on the lawn, a road sign,
 * a banner on the ship, the clock tower (blender/campus.py), a scoreboard, a parking sign, a notice board and drones.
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
  box(w: number, h: number, d: number, x: number, y: number, z: number, tint: number[], look = 'paint'): void { this.put(new THREE.BoxGeometry(w, h, d), look, tint, x, y, z); }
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
const WOOD = [0.42, 0.3, 0.2];

/** A printed face. It is lit like everything else, plus lamps of its own after dark. */
function face(pen: Pen, w: number, h: number, day: number, dusk: number, rough = 0.6): THREE.Mesh {
  const map = picture(pen);
  const paper = new THREE.MeshStandardMaterial({ map, roughness: rough, emissive: 0xffffff, emissiveMap: map });
  paper.onBeforeRender = () => { paper.emissiveIntensity = day + (dusk - day) * eve.value; };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), paper);
  mesh.receiveShadow = true;
  return mesh;
}

/** Spot seen from a stop: degrees to the left of where its camera looks, and metres away. */
function seen(stop: string, left: number, away: number, phone: boolean): { x: number; z: number; turn: number } {
  const { eye, look, narrow } = stops.find(({ id }) => id === stop)!;
  const [from, to] = phone && narrow ? [narrow.eye, narrow.look] : [eye, look];
  const way = Math.atan2(-(to[2] - from[2]), to[0] - from[0]) + THREE.MathUtils.degToRad(left);
  return { x: from[0] + Math.cos(way) * away, z: from[2] - Math.sin(way) * away, turn: way - Math.PI / 2 };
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
  return place(group, 'top', [13, 144, 1, -6], [0, 158]);
}

/** Stadium paint on the grass, stretched so it reads from the camera. */
function lawn(): Placed {
  const group = new THREE.Group();
  const W = 52, H = 27, LONG = 66;
  const pen = sheet(W, H, 38);
  write(pen, 0, 0.4, W, [
    { text: 'OPEN TO', one: true, size: 7.4, weight: 800, wide: true, align: 'center' }, { text: 'EVERYONE', one: true, size: 7.4, weight: 800, wide: true, align: 'center', after: 0.7 },
    { text: 'Teams of 3 or 4. Free to join.', one: true, size: 3.3, weight: 700, align: 'center' }, { text: 'Software only.', size: 3.3, weight: 700, align: 'center' },
  ]);
  const map = picture(pen);
  const paint = new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.95, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.22, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  paint.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vBlade;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvBlade = uv * vec2(${W.toFixed(1)}, ${LONG.toFixed(1)});`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vBlade; float speck(vec2 p){ return fract(sin(dot(floor(p), vec2(12.99, 78.23))) * 437.5); }`)
      .replace('#include <map_fragment>', '#include <map_fragment>\nfloat worn = speck(vBlade * 5.0) * 0.5 + speck(vBlade * 1.7 + 9.0) * 0.25 + speck(vBlade * 13.0) * 0.25; diffuseColor.a *= smoothstep(0.08, 0.45, worn) * 0.92;');
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(W, LONG), paint);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 1.86;
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  group.add(mesh);
  return place(group, 'about', [6, 92], [0, 92]);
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

/** A cloth banner over the ship's rail. The camera of this stop is set to face it. */
function banner(ship: THREE.Object3D): Placed {
  const W = 38, H = 17.5;
  const pen = sheet(W, H, 53);
  pen.fillStyle = '#6a0f1d';
  pen.fillRect(0, 0, W, H);
  write(pen, 1.7, 1.05, W - 3, [{ text: 'The problems stay secret until 7 PM', size: 3.3, weight: 760, wide: true, after: 0.75 }, { text: 'You will see them at check-in, all at the same time. Each one is about real life on our campus and our island.', size: 1.86 }], H - 2);
  const cloth = face(pen, W, H, 0.1, 0.62, 0.9);
  const shape = new THREE.PlaneGeometry(W, H, 60, 16);
  const at = shape.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), hang = 0.5 - at.getY(i) / H;
    at.setZ(i, (Math.sin(x * 0.9) * 0.1 + Math.sin(x * 0.37 + 1) * 0.16) * hang);
    at.setY(i, at.getY(i) - Math.abs(Math.sin((x / W) * Math.PI * 7)) * 0.16 * (1 - hang) ** 3);
  }
  shape.computeVertexNormals();
  cloth.geometry = shape;
  const group = new THREE.Group();
  group.add(cloth);
  ship.updateMatrixWorld(true);
  const eye = ship.worldToLocal(new THREE.Vector3(-100, 5, 200));
  const side = Math.sign(eye.z);
  group.position.set(30, 14.6, side * 14.1);
  group.rotation.y = side > 0 ? 0 : Math.PI;
  ship.add(group);
  return { group, set: () => {
    ship.updateMatrixWorld(true);
    const centre = group.getWorldPosition(new THREE.Vector3());
    const out = new THREE.Vector3(0, 0, 1).transformDirection(group.matrixWorld);
    const along = new THREE.Vector3(1, 0, 0).transformDirection(group.matrixWorld);
    const stop = stops.find(({ id }) => id === 'problems')!;
    const view = (away: number, aside: number, turn: number, y: number, up: number) => ({
      eye: [centre.x + out.x * away + along.x * aside, y, centre.z + out.z * away + along.z * aside] as [number, number, number],
      look: [centre.x + along.x * turn, centre.y + up, centre.z + along.z * turn] as [number, number, number],
    });
    Object.assign(stop, view(62, -16, 6, 11, 2), { narrow: view(68, -6, 0, 11, 1) });
  } };
}

/** Scoreboard on the quad. */
function score(): Placed {
  const group = new THREE.Group();
  const frame = new Frame(group);
  const W = 14, H = 10.8;
  for (const x of [-5, 5]) frame.box(0.42, 12.6, 0.42, x, 7.6, -0.55, GREY);
  frame.box(W + 0.5, H + 0.5, 0.7, 0, 8.6, -0.38, DARK);
  for (const x of [-5, 0, 5]) { frame.rod(0.05, 1.3, x, 14.4, 0.3, GREY, [1, 0, 0]); frame.box(0.9, 0.12, 0.3, x, 14.7, 0.9, DARK); }
  frame.done();
  const pen = sheet(W, H, 132);
  pen.fillStyle = '#0c0f12';
  pen.fillRect(0, 0, W, H);
  let y = write(pen, 0.7, 0.55, W - 1.4, [{ text: 'What judges look for', one: true, size: 1.25, weight: 740, wide: true, after: 0.28 }]);
  for (const [what, points] of [['You understand the problem', '30'], ['It is useful and creative', '30'], ['The demo or prototype works', '20'], ['Your pitch and answers', '20']]) {
    write(pen, 0.7, y + 0.12, 11, [{ text: what, size: 0.74 }]);
    write(pen, W - 3, y, 2.3, [{ text: points, size: 0.98, weight: 760, color: '#ffb52e', align: 'right' }]);
    y += 1.16;
    pen.fillStyle = '#ffffff30';
    pen.fillRect(0.7, y - 0.05, W - 1.4, 0.03);
  }
  write(pen, 0.7, y + 0.3, W - 1.4, [{ text: 'Awards', size: 0.84, weight: 740, wide: true, color: '#ffb52e', after: 0.08 }, { text: 'Best Overall, Best Design and Best Beginner Team. A beginner team has at least half its members at their first hackathon.', size: 0.62 }], H - y - 0.75);
  const board = face(pen, W, H, 0.4, 0.8);
  board.position.set(0, 8.6, 0);
  group.add(board);
  return place(group, 'judging', [17, 21.5, 0.78, -4, 0.3], [0, 21.5, 0.87, 0, 0.3]);
}

/** A parking sign the size of a house, leaning back so it reads from the air. */
function parking(): Placed {
  const group = new THREE.Group();
  const lean = new THREE.Group();
  const frame = new Frame(lean);
  const W = 62, H = 34;
  frame.box(W + 1.2, H + 1.2, 0.9, 0, H / 2, -0.6, GREY);
  for (const x of [-22, 0, 22]) frame.rod(0.6, 26, x, H / 2 - 9, -10.5, GREY, [0.75, 0, 0]);
  frame.done();
  const pen = sheet(W, H, 32);
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, W, H);
  pen.fillStyle = '#0a4fc4';
  pen.beginPath(); pen.roundRect(0.6, 0.6, W - 1.2, H - 1.2, 1.6); pen.fill();
  write(pen, 3, 2.4, W - 5, [{ text: 'Two free places to park', one: true, size: 5.2, weight: 740, wide: true, after: 1.2 }]);
  const lot = (y: number, sign: string, text: string) => {
    pen.fillStyle = '#ffc045';
    pen.beginPath(); pen.roundRect(3, y, 8.4, 6, 1); pen.fill();
    write(pen, 3, y + 0.75, 8.4, [{ text: sign, size: 4.4, weight: 800, color: '#0a2a66', align: 'center' }]);
    return write(pen, 13.6, y - 0.2, W - 16, [{ text, size: 2.9 }]);
  };
  const next = lot(9.4, 'P1', 'Beside the Academic Complex. Cross the Pelican Island bridge, take the first right into campus and it is on your left.');
  lot(next + 1, 'P2', 'Between the student center and the library. Use it if Lot 1 is full.');
  const board = face(pen, W, H, 0.3, 0.85);
  board.position.set(0, H / 2, 0);
  lean.add(board);
  lean.rotation.x = -0.5;
  group.add(lean);
  return place(group, 'parking', [17, 146, 1, 0, 9], [0, 112, 1.32, 0, 9]);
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
      gl_FragColor = vec4((c * exp(-r * r * 6.0) * 0.9 + mix(c, vec3(1.0), 0.45) * 1.5 * smoothstep(0.6, 0.2, r)) * glow * smoothstep(1.0, 0.7, r), 1.0); }`,
  }));
  points.frustumCulled = false;
  points.renderOrder = 3;
  points.layers.enable(1);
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
export async function showWords(scene: THREE.Scene, letters: THREE.Object3D, ship: THREE.Object3D): Promise<(time: number, at: number, high: number) => void> {
  await Promise.all(['600', '750'].map((weight) => document.fonts.load(`${weight} 60px "Archivo Variable"`))).catch(() => undefined);
  const barge = title(letters);
  const standing = [barge, lawn(), road(), score(), parking(), notice()];
  const all = [...standing, banner(ship)];
  for (const { group } of standing) scene.add(group);
  for (const { group } of [barge, all[2], all[5]]) group.traverse((node) => node.layers.enable(1)); // these stand in water, so it mirrors them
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
  return (time, at, high) => {
    arrange();
    float(barge.group, rest, time, 0.3, 0.1);
    // on a phone the camera later flies through these spots
    barge.group.visible = at < 1.4;
    all[2].group.visible = at < 3.2;
    all[4].group.visible = at > 5.2 && at < 7;
    all[1].group.visible = at < 2;
    all[3].group.visible = at > 4.35 && at < 6;
    all[6].group.visible = at > 1.6 && at < 4;
    show.step(time, THREE.MathUtils.smoothstep(at, stops.length - 1.45, stops.length - 1.02), high);
  };
}
