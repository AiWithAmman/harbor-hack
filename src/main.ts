import '@fontsource/big-shoulders-display/latin-900';
import '@fontsource/ibm-plex-sans-condensed/latin-400.css';
import '@fontsource/ibm-plex-sans-condensed/latin-700.css';
import '@fontsource/courier-prime/latin-400.css';
import '@fontsource/courier-prime/latin-700.css';
import './style.css';
import { buildUI } from './ui';
import { createFlood } from './flood';

buildUI();

document.fonts
  .load('900 100px "Big Shoulders Display"')
  .then(() => createFlood(document.querySelector<HTMLCanvasElement>('#c')!))
  .catch((error) => console.error('3D water is not available', error));
