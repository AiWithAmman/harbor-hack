import '@fontsource-variable/archivo/wdth.css';
import 'lenis/dist/lenis.css';
import './style.css';
import { footer, stops } from './content';
import { createWorld } from './world';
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

let failed = false;
const loading = document.querySelector<HTMLElement>('#loading')!;
createWorld(document.querySelector<HTMLCanvasElement>('#c')!, [...main.querySelectorAll('section')], (share) => {
  if (!failed) loading.textContent = `Loading the harbor ${Math.round(share * 100)}%`;
})
  .then(() => {
    loading.remove();
    document.documentElement.classList.add('tower');
  })
  .catch((error) => {
    failed = true;
    console.error(error);
    loading.textContent = 'The 3D harbor could not load. All the event details are still here.';
  });
