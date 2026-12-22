import * as THREE from 'three';

export function createLife(scene: THREE.Scene, gradientMap: THREE.Texture) {
  const white = new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap });
  const puff = new THREE.SphereGeometry(1, 10, 8);
  const wingShape = new THREE.BoxGeometry(1, 0.06, 0.3);

  const clouds = Array.from({ length: 9 }, (_, i) => {
    const cloud = new THREE.Group();
    for (let j = 0; j < 4; j++) {
      const part = new THREE.Mesh(puff, white);
      part.scale.setScalar(2.4 - Math.abs(j - 1.5) * 0.6);
      part.position.x = j * 2.3;
      cloud.add(part);
    }
    cloud.position.set(-60 + i * 15, 18 + (i % 3) * 4, -60 - (i % 2) * 20);
    scene.add(cloud);
    return cloud;
  });

  const gulls = Array.from({ length: 6 }, () => {
    const gull = new THREE.Group();
    const left = new THREE.Mesh(wingShape, white);
    const right = new THREE.Mesh(wingShape, white);
    left.position.x = -0.5;
    right.position.x = 0.5;
    gull.add(left, right);
    scene.add(gull);
    return { gull, left, right };
  });

  const beamShape = new THREE.ConeGeometry(2, 16, 16, 1, true);
  beamShape.translate(0, -8, 0);
  beamShape.rotateZ(Math.PI / 2);
  const beam = new THREE.Mesh(
    beamShape,
    new THREE.MeshBasicMaterial({
      color: '#fff3a8',
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  beam.position.set(-11, 10.6, -8);
  scene.add(beam);

  return (t: number) => {
    clouds.forEach((cloud, i) => {
      cloud.position.x = ((-60 + i * 15 + t * 0.8 + 80) % 160) - 80;
    });
    gulls.forEach(({ gull, left, right }, i) => {
      const q = t * 0.35 + i * 1.1;
      gull.position.set(Math.cos(q) * (9 + i) - 4, 12 + (i % 3) * 1.5, Math.sin(q) * (6 + i) - 10);
      gull.rotation.y = -q;
      left.rotation.z = Math.sin(t * 6 + i) * 0.5;
      right.rotation.z = -left.rotation.z;
    });
    beam.rotation.y = t * 0.7;
  };
}
