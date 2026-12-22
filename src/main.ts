import '@fontsource/young-serif/latin-400';
import '@fontsource/figtree/latin-400';
import '@fontsource/figtree/latin-700';
import './style.css';
import { stops } from './content';
import { createWorld } from './world';

const main = document.querySelector('main')!;
for (const stop of stops) {
  const section = document.createElement('section');
  section.id = stop.id;
  section.innerHTML = `<div class="panel">${stop.html}</div>`;
  main.append(section);
}

const loading = document.querySelector<HTMLElement>('#loading')!;
createWorld(document.querySelector<HTMLCanvasElement>('#c')!, [...main.querySelectorAll('section')], (share) => {
  loading.textContent = `Loading the harbor ${Math.round(share * 100)}%`;
})
  .then(() => loading.remove())
  .catch((error) => {
    console.error(error);
    loading.textContent = 'The 3D harbor could not load. All the event details are still here.';
  });
