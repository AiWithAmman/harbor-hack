import * as THREE from 'three';
import './style.css';
import { buildUI } from './ui';
import { createWater } from './scene/water';
import { createSky } from './scene/sky';
import { createLife } from './scene/life';
import { createCameraRig, scrollProgress } from './scene/camera';
import { loadHarbor, type Harbor } from './scene/harbor';

let harbor: Harbor | undefined;
let picked = 0;

buildUI((index) => {
  picked = index;
  harbor?.highlight(index);
});

function start(): void {
  const canvas = document.querySelector<HTMLCanvasElement>('#c')!;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
  const gradientMap = new THREE.DataTexture(new Uint8Array([120, 190, 255]), 3, 1, THREE.RedFormat);
  gradientMap.needsUpdate = true;

  const hemisphere = new THREE.HemisphereLight('#ffffff', '#2a6f8f', 1.6);
  const sunlight = new THREE.DirectionalLight('#fff1d0', 1.8);
  sunlight.position.set(20, 30, 15);
  scene.add(hemisphere, sunlight);

  const water = createWater(gradientMap);
  scene.add(water.mesh);
  const setDusk = createSky(scene);
  const animateLife = createLife(scene, gradientMap);
  const moveCamera = createCameraRig(camera);
  const sections = [...document.querySelectorAll<HTMLElement>('section')];

  loadHarbor(scene, gradientMap, () => picked)
    .then((loaded) => (harbor = loaded))
    .catch((error) => console.error('Harbor models did not load', error));

  const resize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 0.8 ? 72 : 50;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();

  renderer.setAnimationLoop((ms) => {
    const t = still ? 0 : ms / 1000;
    water.update(t);
    harbor?.update(t);
    animateLife(t);

    const progress = scrollProgress(sections);
    moveCamera(progress, still ? 1 : 0.08);
    const dusk = THREE.MathUtils.smoothstep(progress, 2, 6);
    setDusk(dusk);
    hemisphere.intensity = 1.6 - dusk * 0.6;
    renderer.render(scene, camera);
  });
}

try {
  start();
} catch (error) {
  console.error('3D scene is not available', error);
}
