import * as THREE from 'three';

const vertex = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const fragment = `
uniform sampler2D uText;
uniform vec2 uSize;
uniform float uTime, uLevel, uPointer, uPush;
varying vec2 vUv;

void main() {
  float x = vUv.x * uSize.x;
  float near = exp(-pow((x - uPointer) / 90.0, 2.0));
  float wave = 14.0 * sin(x / 110.0 + uTime * 1.1) + 6.0 * sin(x / 37.0 - uTime * 1.7)
    + uPush * near * 34.0 * sin(uTime * 7.0 - abs(x - uPointer) / 22.0);
  float line = uLevel * uSize.y + wave;
  float y = vUv.y * uSize.y;
  float under = smoothstep(1.0, -1.0, y - line);

  vec2 uv = vUv;
  uv.x += under * sin(y / 17.0 + uTime * 2.0) * 2.0 / uSize.x;
  float ink = texture2D(uText, uv).a;

  vec3 sky = vec3(0.725, 0.769, 0.788);
  vec3 deep = vec3(0.027, 0.133, 0.180);
  vec3 sunk = vec3(0.239, 0.498, 0.549);
  vec3 lime = vec3(0.847, 1.0, 0.243);
  vec3 color = mix(mix(sky, deep, ink), mix(deep, sunk, ink), under);

  // flood gauge on the right edge
  float fromRight = uSize.x - x;
  float tick = mod(uSize.y - y, 18.0);
  float long_ = step(mod(uSize.y - y, 90.0), 18.0);
  float mark = step(tick, 4.0) * step(16.0, fromRight) * step(fromRight, mix(52.0, 68.0, long_))
    * step(70.0, y) * step(y, uSize.y - 90.0) * step(700.0, uSize.x);
  color = mix(color, mix(deep, lime, under), mark);
  gl_FragColor = vec4(color, 1.0);
}`;

function drawHeadline(width: number, height: number, ratio: number): { canvas: HTMLCanvasElement; level: number } {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const pen = canvas.getContext('2d')!;
  pen.scale(ratio, ratio);
  pen.textAlign = 'center';
  const narrow = width < 700;
  const lines = narrow ? ['BUILD', 'BEFORE', 'THE', 'FLOOD'] : ['BUILD BEFORE', 'THE FLOOD'];
  const font = (size: number) => `900 ${size}px "Big Shoulders Display"`;
  const sizes = lines.map((line) => {
    pen.font = font(100);
    return Math.min((100 * width * (narrow ? 0.82 : 0.8)) / pen.measureText(line).width, height * (narrow ? 0.17 : 0.34));
  });
  const total = sizes.reduce((sum, size) => sum + size * 0.88, 0);
  let y = (height - total) / 2;
  lines.forEach((line, i) => {
    y += sizes[i] * 0.88;
    pen.font = font(sizes[i]);
    pen.fillText(line, width / 2, y);
  });
  // waterline sits across the middle of the last word
  return { canvas, level: 1 - (y - sizes[sizes.length - 1] * 0.32) / height };
}

export function createFlood(canvas: HTMLCanvasElement): void {
  const hero = document.querySelector<HTMLElement>('.hero')!;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas });
  const ratio = Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(ratio);

  const uniforms = {
    uText: { value: null as THREE.Texture | null },
    uSize: { value: new THREE.Vector2() },
    uTime: { value: 0 },
    uLevel: { value: 0.44 },
    uPointer: { value: -999 },
    uPush: { value: 0 },
  };
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: fragment });
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));

  let start = 0.44;
  const resize = () => {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    renderer.setSize(width, height, false);
    uniforms.uSize.value.set(width, height);
    uniforms.uText.value?.dispose();
    const headline = drawHeadline(width, height, ratio);
    start = headline.level;
    const texture = new THREE.CanvasTexture(headline.canvas);
    texture.minFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    uniforms.uText.value = texture;
  };
  document.documentElement.classList.add('gl');
  new ResizeObserver(resize).observe(canvas);
  resize();

  addEventListener('pointermove', (event) => {
    uniforms.uPointer.value = event.clientX;
    uniforms.uPush.value = still ? 0 : 1;
  });

  renderer.setAnimationLoop((ms) => {
    const room = hero.offsetHeight - innerHeight;
    const progress = THREE.MathUtils.clamp(scrollY / Math.max(room, 1), 0, 1);
    uniforms.uTime.value = still ? 0 : ms / 1000;
    uniforms.uLevel.value = start + progress * (1.06 - start);
    uniforms.uPush.value *= 0.96;
    document.body.classList.toggle('soaked', uniforms.uLevel.value > 0.9);
    document.body.classList.toggle('past', scrollY > hero.offsetHeight - 80);
    if (scrollY < hero.offsetHeight) renderer.render(scene, camera);
  });
}
