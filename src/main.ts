import '@fontsource-variable/archivo/wdth.css';
import 'lenis/dist/lenis.css';
import './style.css';
import { footer, stops } from './content';
import { startScroll } from './scroll';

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

// The words and the still picture are on screen first; the 3D code and models arrive behind them.
const still = document.querySelector<HTMLElement>('#still')!;
// the opening has its words in the picture; below it, plain page text needs a shade until the 3D scene takes over
addEventListener('scroll', () => document.documentElement.classList.toggle('plain', scrollY > innerHeight * 0.4), { passive: true });
const canvas = document.querySelector<HTMLCanvasElement>('#c')!;
import('./world')
  .then(({ createWorld }) => createWorld(canvas, [...main.querySelectorAll('section')]))
  .then(() => {
    document.querySelector('#loading')!.remove();
    document.documentElement.classList.add('tower');
    still.classList.add('gone');
    setTimeout(() => still.remove(), 1300);
  })
  .catch((error) => {
    console.error(error);
    const note = document.querySelector<HTMLElement>('#loading')!;
    note.hidden = false;
    note.textContent = 'The 3D harbor could not load. All the event details are still here.';
  });
