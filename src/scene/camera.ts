import * as THREE from 'three';

type Point = [number, number, number];

const stops: [Point, Point][] = [
  [[0, 8, 28], [0, 7, -6]],
  [[-20, 8, 13], [-7, 5, -8]],
  [[-9, 9, 15], [5, 0, -5]],
  [[18, 7, 9], [6, 2, -8]],
  [[10, 11, 12], [15, 2, -16]],
  [[-4, 5, 4], [-2, 6, -20]],
  [[0, 15, 34], [4, 6, -20]],
];

export function scrollProgress(sections: HTMLElement[]): number {
  let i = 0;
  while (i < sections.length - 1 && scrollY >= sections[i + 1].offsetTop) i++;
  const next = sections[i + 1];
  const part = next ? (scrollY - sections[i].offsetTop) / (next.offsetTop - sections[i].offsetTop) : 0;
  return i + THREE.MathUtils.clamp(part, 0, 1);
}

export function createCameraRig(camera: THREE.PerspectiveCamera) {
  const position = new THREE.Vector3(...stops[0][0]);
  const target = new THREE.Vector3(...stops[0][1]);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const next = new THREE.Vector3();

  return (progress: number, ease: number) => {
    const i = Math.min(Math.floor(progress), stops.length - 2);
    const f = THREE.MathUtils.smoothstep(progress - i, 0, 1);
    a.set(...stops[i][0]).lerp(next.set(...stops[i + 1][0]), f);
    b.set(...stops[i][1]).lerp(next.set(...stops[i + 1][1]), f);
    position.lerp(a, ease);
    target.lerp(b, ease);
    camera.position.copy(position);
    camera.lookAt(target);
  };
}
