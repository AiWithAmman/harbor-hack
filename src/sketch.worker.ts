/*
 * Draws the harbor as glowing lines while the 3D scene loads. It runs beside the page, so it keeps moving while the
 * page is busy. The lines are the real edges of the model as the opening camera sees them (tools/lines.py).
 */
import { INK, REVEAL, reachAt } from './reveal';
import tall from './lines-tall.bin?url';
import wide from './lines-wide.bin?url';

interface Line { a: number; b: number; c: number; d: number; far: number; kind: number; when: number }
const COLOR = ['#7fd4ee', '#eef9ff', '#ffc045', '#ffe3ae', '#1d6488', '#4fae86'];
const WIDTH = [0.9, 1.1, 1.7, 1.2, 0.8, 0.8];
const GROW = 0.045; // share of the drawing one line takes

let canvas: OffscreenCanvas, pen: OffscreenCanvasRenderingContext2D, ink: OffscreenCanvas, dry: OffscreenCanvasRenderingContext2D;
let lines: Line[] = [];
let w = 1, h = 1, dpr = 1, scale = 1, slim = false, calm = false;
let target = 0, shown = 0, baked = 0, last = 0, start = 0, told = false, over = false, held = -1;

const x = (v: number) => w / 2 + v * scale;
const y = (v: number) => h / 2 - v * scale;

async function load(): Promise<void> {
  const raw = new Int16Array(await (await fetch(slim ? tall : wide)).arrayBuffer());
  const next: Line[] = [];
  for (let i = 0; i < raw.length; i += 6) {
    const far = raw[i + 4], kind = raw[i + 5], near = Math.min(1, far / 700), jitter = ((i * 0.618) % 1) * 0.05;
    const when = [0.3 + 0.62 * near, 0.26 + 0.2 * ((far - 180) / 160), 0.1 + 0.22 * ((raw[i] / 32000 + 0.8) / 1.0), 0.03 + 0.12 * near, 0.34 * near, 0.5 + 0.4 * near][kind] + jitter;
    next.push({ a: raw[i] / 32000, b: raw[i + 1] / 32000, c: raw[i + 2] / 32000, d: raw[i + 3] / 32000, far, kind, when: Math.min(1 - GROW, Math.max(0, when)) });
  }
  lines = next.sort((p, q) => p.when - q.when);
  baked = 0;
}

function size(width: number, height: number, ratio: number): void {
  w = width; h = height; dpr = ratio;
  canvas.width = ink.width = Math.round(w * dpr);
  canvas.height = ink.height = Math.round(h * dpr);
  for (const p of [pen, dry]) { p.setTransform(dpr, 0, 0, dpr, 0, 0); p.lineCap = 'round'; }
  const aspect = w / h; // the same lens as the 3D camera
  scale = h / 2 / (aspect < 0.9 ? Math.tan((32 * Math.PI) / 180) : Math.max(Math.tan((21 * Math.PI) / 180), 0.655 / aspect));
  baked = 0;
}

const strength = (line: Line) => (line.kind === 4 ? 0.75 : line.kind ? 0.95 : 0.9 - 0.55 * Math.min(1, line.far / 900));
function stroke(p: OffscreenCanvasRenderingContext2D, line: Line, share = 1): void {
  p.strokeStyle = COLOR[line.kind];
  p.globalAlpha = strength(line);
  p.lineWidth = WIDTH[line.kind];
  p.beginPath();
  p.moveTo(x(line.a), y(line.b));
  p.lineTo(x(line.a + (line.c - line.a) * share), y(line.b + (line.d - line.b) * share));
  p.stroke();
}

function draw(now: number): void {
  if (over) return;
  const gap = Math.min(0.1, (now - last) / 1000);
  last = now;
  pen.globalCompositeOperation = 'source-over';
  pen.globalAlpha = 1;
  if (start) {
    // the wave runs outward; lines it has passed melt into the real thing
    const share = held >= 0 ? held : (performance.timeOrigin + performance.now() - start) / REVEAL;
    pen.clearRect(0, 0, w, h);
    if (share >= 1) { over = true; postMessage('over'); return; }
    const reach = reachAt(Math.max(0, share));
    const groups = new Map<string, Line[]>();
    for (const line of lines) {
      const left = 1 - Math.min(1, Math.max(0, (reach / line.far - 0.95) / 0.5));
      if (left <= 0) continue;
      const key = `${line.kind} ${Math.ceil(left * 5)} ${Math.min(3, Math.floor(line.far / 250))}`;
      const group = groups.get(key);
      if (group) group.push(line); else groups.set(key, [line]);
    }
    for (const [key, group] of groups) {
      const [kind, left] = key.split(' ').map(Number);
      pen.strokeStyle = COLOR[kind];
      pen.lineWidth = WIDTH[kind];
      pen.globalAlpha = strength(group[0]) * (left / 5);
      pen.beginPath();
      for (const line of group) { pen.moveTo(x(line.a), y(line.b)); pen.lineTo(x(line.c), y(line.d)); }
      pen.stroke();
    }
  } else {
    // follow the real progress at a pace that is nice to watch, and creep on while a step takes long
    if (lines.length) shown = target > shown ? Math.min(target, shown + gap * (target >= 1 ? 0.55 : 0.3)) : Math.min(0.97, shown + gap * 0.006);
    if (!baked) { dry.globalAlpha = 1; dry.clearRect(0, 0, w, h); }
    while (baked < lines.length && lines[baked].when + GROW <= shown) stroke(dry, lines[baked++]);
    pen.fillStyle = `rgb(${INK})`;
    pen.fillRect(0, 0, w, h);
    pen.drawImage(ink, 0, 0, w, h);
    pen.globalCompositeOperation = 'lighter';
    for (let i = baked; i < lines.length && lines[i].when < shown; i++) {
      const line = lines[i], share = (shown - line.when) / GROW;
      stroke(pen, line, share);
      if (i % 3) continue;
      pen.fillStyle = '#d9f6ff'; // the tip of the pen
      pen.globalAlpha = 0.9 * (1 - share);
      pen.fillRect(x(line.a + (line.c - line.a) * share) - 1, y(line.b + (line.d - line.b) * share) - 1, 2, 2);
    }
    if (!calm && baked > 40) for (let i = 0; i < 46; i++) { // sparks that run along finished lines
      const beat = now / 900 + i * 0.618, line = lines[Math.floor(((i * 0.7548 + Math.floor(beat) * 0.5698) % 1) * baked)], share = beat % 1;
      const px = x(line.a + (line.c - line.a) * share), py = y(line.b + (line.d - line.b) * share);
      pen.fillStyle = COLOR[line.kind === 4 ? 0 : line.kind];
      for (const [r, glow] of [[5, 0.12], [2.6, 0.3], [1.1, 1]]) { pen.globalAlpha = glow * Math.sin(share * Math.PI); pen.beginPath(); pen.arc(px, py, r, 0, 7); pen.fill(); }
    }
    if (shown >= 1 && !told) { told = true; postMessage('drawn'); }
  }
  requestAnimationFrame(draw);
}

self.onmessage = async ({ data }: MessageEvent) => {
  if (data.canvas) {
    canvas = data.canvas;
    pen = canvas.getContext('2d')!;
    ink = new OffscreenCanvas(1, 1);
    dry = ink.getContext('2d')!;
    calm = data.calm;
  }
  if (data.w) {
    const was = slim;
    slim = data.slim;
    size(data.w, data.h, data.dpr);
    if (data.canvas || was !== slim) await load();
    if (data.canvas) { last = performance.now(); requestAnimationFrame(draw); }
  }
  if (data.progress !== undefined) target = Math.max(target, data.progress);
  if (data.start) start = data.start;
  if (data.held !== undefined) { held = data.held; start = 1; } // for test pictures
};
