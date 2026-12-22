import * as THREE from 'three';

const day = { top: new THREE.Color('#4aa8e0'), low: new THREE.Color('#cdeefa') };
const dusk = { top: new THREE.Color('#2b2a6b'), low: new THREE.Color('#ff9a6b') };

export function createSky(scene: THREE.Scene) {
  const uniforms = { top: { value: day.top.clone() }, low: { value: day.low.clone() } };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(300, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms,
      vertexShader:
        'varying float h;void main(){h=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'uniform vec3 top;uniform vec3 low;varying float h;void main(){gl_FragColor=vec4(mix(low,top,smoothstep(0.,.35,h)),1.);\n#include <colorspace_fragment>\n}',
    }),
  );
  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(9, 40),
    new THREE.MeshBasicMaterial({ color: '#ffd23f', fog: false }),
  );
  sun.position.set(30, 30, -140);
  const fog = new THREE.Fog(day.low.clone(), 60, 170);
  scene.fog = fog;
  scene.add(dome, sun);

  return (amount: number) => {
    uniforms.top.value.lerpColors(day.top, dusk.top, amount);
    uniforms.low.value.lerpColors(day.low, dusk.low, amount);
    fog.color.lerpColors(day.low, dusk.low, amount);
    sun.position.y = 30 - amount * 24;
  };
}
