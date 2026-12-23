import '@fontsource-variable/archivo/wdth.css';
import 'lenis/dist/lenis.css';
import './style.css';
import { footer, stops, upright } from './content';
import { REVEAL } from './reveal';
import { hold, startScroll } from './scroll';

const main = document.querySelector('main')!;
for (const stop of stops) {
  const section = document.createElement('section');
  section.id = stop.id;
  section.innerHTML = `<div class="panel">${stop.html}</div>`;
  main.append(section);
}

const foot = document.createElement('footer');
foot.innerHTML = footer;
main.lastElementChild!.append(foot);

startScroll([...main.querySelectorAll<HTMLElement>('.panel')]);
const release = hold();
setTimeout(release, 60000); // on a very slow connection the plain text must not stay locked away

// The harbor draws itself in lines while the 3D files arrive, then the real one fills in along them.
const root = document.documentElement;
const sketch = document.querySelector<HTMLCanvasElement>('#sketch')!;
const count = document.querySelector<HTMLElement>('#count')!;
const note = document.querySelector<HTMLElement>('#loading')!;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const artist = 'transferControlToOffscreen' in sketch ? new Worker(new URL('./sketch.worker.ts', import.meta.url), { type: 'module' }) : undefined;
const frame = () => ({ w: sketch.clientWidth, h: sketch.clientHeight, dpr: Math.min(devicePixelRatio, 2), slim: upright() });
const hears = (word: string, most: number) => new Promise<void>((resolve) => { // never waits longer than this for the drawing
  artist?.addEventListener('message', ({ data }) => { if (data === word) resolve(); });
  setTimeout(resolve, artist ? most : 0);
});
if (artist) {
  const paper = sketch.transferControlToOffscreen();
  artist.postMessage({ canvas: paper, calm, ...frame() }, [paper]);
}
const reframe = () => artist?.postMessage(frame());
addEventListener('resize', reframe);
const progress = (share: number) => {
  artist?.postMessage({ progress: share });
  count.querySelector('b')!.textContent = `${Math.round(share * 100)}%`;
};
// plain page text needs a shade until the 3D scene takes over
const deepIn = () => scrollY > innerHeight * 0.4;
addEventListener('scroll', () => root.classList.toggle('plain', root.classList.contains('failed') || deepIn()), { passive: true });
const canvas = document.querySelector<HTMLCanvasElement>('#c')!;
import('./world')
  .then(({ createWorld }) => createWorld(canvas, [...main.querySelectorAll('section')], progress))
  .then(async (reveal) => {
    const drawn = hears('drawn', 4000);
    progress(1);
    await drawn;
    removeEventListener('resize', reframe);
    note.remove();
    if (artist && !calm && scrollY < innerHeight * 0.1) {
      const start = performance.timeOrigin + performance.now() + 60;
      const over = hears('over', REVEAL + 1500);
      reveal(start);
      sketch.classList.add('open');
      artist.postMessage({ start });
      addEventListener('scroll', () => scrollY > innerHeight * 0.1 && sketch.classList.add('gone'), { passive: true });
      await new Promise((resolve) => setTimeout(resolve, 500));
      root.classList.add('tower');
      await over;
    } else {
      root.classList.add('tower');
      sketch.classList.add('gone');
      await new Promise((resolve) => setTimeout(resolve, 900));
    }
    release();
    artist?.terminate();
    sketch.remove();
    count.remove();
  })
  .catch((error) => {
    console.error(error);
    artist?.postMessage({ progress: 1 });
    root.classList.add('failed', 'plain');
    release();
    note.textContent = 'The 3D harbor could not load. All the event details are still here.';
  });
