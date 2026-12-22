import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { waveHeight } from './water';

export interface Harbor {
  update(t: number): void;
  highlight(index: number): void;
}

const ink = new THREE.LineBasicMaterial({ color: '#0B2545' });

function toonify(root: THREE.Object3D, gradientMap: THREE.Texture) {
  const cache = new Map<THREE.Material, THREE.MeshToonMaterial>();
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) meshes.push(o);
  });
  for (const mesh of meshes) {
    const source = mesh.material as THREE.MeshStandardMaterial;
    let toon = cache.get(source);
    if (!toon) {
      toon = new THREE.MeshToonMaterial({ color: source.color, gradientMap });
      toon.name = source.name;
      cache.set(source, toon);
    }
    mesh.material = toon;
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 30), ink));
  }
  return [...cache.values()];
}

export async function loadHarbor(
  scene: THREE.Scene,
  gradientMap: THREE.Texture,
  selected: () => number,
): Promise<Harbor> {
  const gltf = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}harbor.glb`);
  const materials = toonify(gltf.scene, gradientMap);
  scene.add(gltf.scene);

  const named = (prefix: string) => gltf.scene.children.filter((o) => o.name.startsWith(prefix));
  const boats = named('boat_');
  const buoys = named('buoy_').sort((a, b) => a.name.localeCompare(b.name));

  const highlight = (index: number) => {
    buoys.forEach((buoy, i) => buoy.scale.setScalar(i === index ? 1.5 : 1));
    for (const material of materials) {
      const body = material.name.match(/^HH_buoy(\d)/);
      const lamp = material.name.match(/^HH_lamp(\d)/);
      if (body) material.color.set(Number(body[1]) === index ? '#ffd23f' : '#ff6b4a');
      if (lamp) material.emissive.set(Number(lamp[1]) === index ? '#ffcc00' : '#000000');
    }
  };
  highlight(selected());

  const update = (t: number) => {
    boats.forEach((boat, i) => {
      boat.position.y = waveHeight(boat.position.x, boat.position.z, t);
      boat.rotation.z = Math.sin(t + i) * 0.05;
    });
    buoys.forEach((buoy, i) => {
      buoy.position.y = waveHeight(buoy.position.x, buoy.position.z, t);
      buoy.rotation.z = Math.sin(t * 1.3 + i) * 0.12;
    });
  };

  return { update, highlight };
}
