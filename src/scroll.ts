import Lenis from 'lenis';

let lenis: Lenis | undefined;
let panels: HTMLElement[] = [];
const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** Glides the page between wheel notches. Touch keeps the phone's own scrolling. */
export function startScroll(items: HTMLElement[]): void {
  panels = items;
  addBar();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, anchors: { duration: 2.2, easing: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2) } });
  let running = 0;
  const alone = (ms: number) => { lenis!.raf(ms); fade(); running = requestAnimationFrame(alone); };
  running = requestAnimationFrame(alone); // until the 3D view takes over the clock
  takeOver = () => cancelAnimationFrame(running);
}

export let takeOver = () => {};

/** Keeps the page at the top while the harbor loads. A menu link clicked meanwhile is followed on release. */
export function hold(): () => void {
  const root = document.documentElement;
  const main = document.querySelector('main')!;
  let goal = location.hash.length > 1 ? location.hash : '';
  history.scrollRestoration = 'manual'; // a refresh starts at the top again, with the whole opening
  main.inert = true; // the Tab key would scroll to the links down the page
  lenis?.stop();
  const stay = (event: Event) => event.preventDefault();
  const top = () => { if (scrollY > 0) scrollTo({ top: 0, behavior: 'instant' }); };
  const later = (event: MouseEvent) => {
    const link = (event.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
    if (!link) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    goal = link.getAttribute('href')!;
  };
  addEventListener('touchmove', stay, { passive: false });
  addEventListener('click', later, true);
  if (!location.search.includes('preview')) addEventListener('scroll', top);
  return () => {
    if (!root.classList.contains('held')) return;
    root.classList.remove('held');
    main.inert = false;
    removeEventListener('touchmove', stay);
    removeEventListener('click', later, true);
    removeEventListener('scroll', top);
    lenis?.start();
    const section = goal && goal !== '#top' && document.getElementById(goal.slice(1));
    if (!section) return;
    if (lenis) lenis.scrollTo(section, { duration: 2.2 });
    else section.scrollIntoView();
  };
}

/** Moves the page once per drawn frame, so text and camera never drift apart. */
export function stepScroll(ms: number): number {
  lenis?.raf(ms);
  fade();
  return lenis ? lenis.animatedScroll : scrollY;
}

export const isMoving = () => Math.abs(lenis?.velocity ?? 0) > 0.2;

/** A see-through scroll handle that floats over the picture instead of a solid strip beside it. */
function addBar(): void {
  if (matchMedia('(pointer: coarse)').matches) return; // phones already have one
  const bar = document.createElement('div');
  bar.className = 'bar';
  bar.setAttribute('aria-hidden', 'true');
  document.body.append(bar);
  document.documentElement.classList.add('own-bar');
  const sizes = () => {
    const page = document.documentElement.scrollHeight;
    const tall = Math.max(44, (innerHeight * innerHeight) / page);
    return { tall, room: innerHeight - tall - 8, far: Math.max(1, page - innerHeight) };
  };
  const place = () => {
    const { tall, room, far } = sizes();
    bar.style.height = `${tall}px`;
    bar.style.transform = `translateY(${4 + (scrollY / far) * room}px)`;
  };
  addEventListener('scroll', place, { passive: true });
  new ResizeObserver(place).observe(document.body);
  addEventListener('resize', place);
  bar.addEventListener('pointerdown', (down) => {
    down.preventDefault();
    bar.setPointerCapture(down.pointerId);
    const from = scrollY;
    const drag = (move: PointerEvent) => {
      const { room, far } = sizes();
      const to = from + ((move.clientY - down.clientY) / room) * far;
      if (lenis) lenis.scrollTo(to, { lerp: 0.3 });
      else scrollTo(0, to);
    };
    bar.addEventListener('pointermove', drag);
    bar.addEventListener('lostpointercapture', () => bar.removeEventListener('pointermove', drag), { once: true });
  });
  place();
}

const menu = document.querySelector<HTMLElement>('body>nav')!;
const known: HTMLElement[][] = [];
const touched: boolean[] = [];
const lines = (i: number) => (known[i] ??= [...panels[i].querySelectorAll<HTMLElement>('h1,h2,h3,p,tr,details,.actions')].filter((line) => !line.parentElement!.closest('details')));
function clear(i: number): void {
  if (!touched[i]) return;
  touched[i] = false;
  for (const line of lines(i)) line.style.opacity = '';
}

function fade(): void {
  const boxes = panels.map((panel) => panel.getBoundingClientRect());
  boxes.forEach((box, i) => {
    const seen = clamp((box.bottom - 60) / 170) * clamp((innerHeight - box.top) / Math.min(190, box.height));
    const value = seen.toFixed(2);
    if (panels[i].style.opacity !== value) panels[i].style.opacity = value;
    if (box.bottom < 0 || box.top > 160) return clear(i);
    // each line fades out just before it would run into the menu
    const edge = menu.offsetHeight - 52;
    const tops = lines(i).map((line) => line.getBoundingClientRect().top);
    lines(i).forEach((line, n) => { line.style.opacity = clamp((tops[n] - edge) / 38).toFixed(2); });
    touched[i] = true;
  });
}
