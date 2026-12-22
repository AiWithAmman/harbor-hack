import * as THREE from 'three';

export const waveHeight = (x: number, z: number, t: number): number =>
  Math.sin(x * 0.35 + t) * 0.18 + Math.cos(z * 0.45 + t * 0.8) * 0.15;

export function createWater(gradientMap: THREE.Texture) {
  const geometry = new THREE.PlaneGeometry(400, 400, 120, 120);
  geometry.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshToonMaterial({ color: '#1597a8', gradientMap }));
  const points = geometry.attributes.position;

  const update = (t: number) => {
    for (let i = 0; i < points.count; i++) {
      points.setY(i, waveHeight(points.getX(i), points.getZ(i), t));
    }
    points.needsUpdate = true;
    geometry.computeVertexNormals();
  };

  return { mesh, update };
}
