import Lenis from 'lenis';

let lenis: Lenis | undefined;
let panels: HTMLElement[] = [];
const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** Glides the page between wheel notches. Touch keeps the phone's own scrolling. */
export function startScroll(items: HTMLElement[]): void {
  panels = items;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, anchors: { duration: 2.2, easing: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2) } });
  let running = 0;
  const alone = (ms: number) => { lenis!.raf(ms); fade(); running = requestAnimationFrame(alone); };
  running = requestAnimationFrame(alone); // until the 3D view takes over the clock
  takeOver = () => cancelAnimationFrame(running);
}

export let takeOver = () => {};

/** Moves the page once per drawn frame, so text and camera never drift apart. */
export function stepScroll(ms: number): number {
  lenis?.raf(ms);
  fade();
  return lenis ? lenis.animatedScroll : scrollY;
}

export const isMoving = () => Math.abs(lenis?.velocity ?? 0) > 0.2;

function fade(): void {
  const boxes = panels.map((panel) => panel.getBoundingClientRect());
  boxes.forEach((box, i) => {
    const seen = clamp((box.bottom - 60) / 170) * clamp((innerHeight - box.top) / 190);
    const value = seen.toFixed(2);
    if (panels[i].style.opacity !== value) panels[i].style.opacity = value;
  });
}
