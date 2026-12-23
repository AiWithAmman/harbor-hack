import * as THREE from 'three';

/*
 * Slow machines draw the scene at a lower resolution, which would blur every word. So words are left out of that
 * picture and drawn on top of it at the full resolution of the screen. They still hide behind whatever stands in
 * front of them, by comparing with the depth of the picture below.
 */

export const LAYER = 2;
export const deep = { deepMap: { value: null as THREE.Texture | null }, deepInfo: { value: new THREE.Vector3(1, 1, 0) }, deepReach: { value: 0 }, deepRange: { value: new THREE.Vector2(1, 1000) } };
export const sharp: THREE.Object3D[] = [];
const done = new WeakSet<THREE.Material>();

export function crisp(node: THREE.Mesh | THREE.Points, mirrored = false): void {
  node.layers.set(LAYER);
  if (mirrored) node.layers.enable(1);
  sharp.push(node);
  const paper = node.material as THREE.Material;
  if (done.has(paper)) return;
  done.add(paper);
  const before = paper.onBeforeCompile;
  const key = `${paper.customProgramCacheKey()} crisp`;
  paper.customProgramCacheKey = () => key;
  paper.onBeforeCompile = (shader, renderer) => {
    before.call(paper, shader, renderer);
    Object.assign(shader.uniforms, deep);
    shader.fragmentShader = shader.fragmentShader.replace(/void main\(\)\s*\{/, `uniform sampler2D deepMap; uniform vec3 deepInfo; uniform vec2 deepRange; uniform float deepReach;
      float metres(float z){ return deepRange.x * deepRange.y / (deepRange.y - z * (deepRange.y - deepRange.x)); }
      void main() {
        if (deepInfo.z > 0.5 && metres(texture2D(deepMap, gl_FragCoord.xy * deepInfo.xy).r) < metres(gl_FragCoord.z) * 0.985 - 0.2) discard;
        if (deepInfo.z > 0.5 && deepReach > 0.0 && metres(gl_FragCoord.z) > deepReach * 0.93) discard;`);
  };
}
