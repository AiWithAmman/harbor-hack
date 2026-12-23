import * as THREE from 'three';
import { causticGLSL, mist, mistGLSL } from './air';
import { breezeGLSL, swellGLSL, waveSpeed } from './nature';
import { HAZE, REGION, mirror as shared, noise, texture } from './materials';

/** Galveston Channel: planar reflection, spectrum waves, silt colour and shore foam. */
export class Harbor extends THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  private readonly mirror = new THREE.PerspectiveCamera();
  private readonly target: THREE.WebGLRenderTarget;
  private readonly plane = new THREE.Plane();
  private readonly clip = new THREE.Vector4();

  constructor(size: number, sun: THREE.Vector3, sunColor: THREE.Color) {
    const target = new THREE.WebGLRenderTarget(size, size / 2, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const material = new THREE.ShaderMaterial({
      uniforms: {
        reflection: shared.reflection, project: shared.project, waves: { value: texture('waves') }, depthMap: { value: texture('depth', false, false) }, grain: { value: noise() },
        region: { value: REGION }, sun: { value: sun }, sunColor: { value: sunColor }, haze: { value: HAZE }, time: { value: 0 }, fogDensity: { value: 0 }, mist: { value: mist }, daylight: { value: 1 }, tug: { value: new THREE.Vector4(0, 9999, 1, 0) },
      },
      vertexShader: `uniform mat4 project; varying vec4 vShot; varying vec3 vSpot; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vSpot = w.xyz; vShot = project * w; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `
        uniform sampler2D reflection, waves, depthMap, grain; uniform vec4 region; uniform vec3 sun, sunColor, haze; uniform float time, fogDensity, daylight; uniform vec4 tug; varying vec4 vShot; varying vec3 vSpot;
        ${breezeGLSL} ${swellGLSL} ${causticGLSL} ${mistGLSL}
        // one scan of a wave field: turned so its crests face where they travel, moving at the speed water waves of that length have
        vec3 wave(vec2 p, float turn, float tile, float speed){
          const vec2 A = vec2(0.8253, -0.5646); float c = cos(turn), s = sin(turn); vec2 way = vec2(c * WIND.x - s * WIND.y, s * WIND.x + c * WIND.y);
          float co = dot(way, A), si = way.x * A.y - way.y * A.x; vec2 q = vec2(co * p.x - si * p.y, si * p.x + co * p.y);
          vec3 t = texture2D(waves, (q - A * speed * time) / tile).rgb; vec2 n = vec2(t.r * 2.0 - 1.0, 1.0 - t.g * 2.0);
          return vec3(co * n.x + si * n.y, co * n.y - si * n.x, t.b); }
        void main(){
          vec2 p = vSpot.xz; vec3 toEye = cameraPosition - vSpot; float range = length(toEye); vec3 v = toEye / range;
          float air_ = breeze(p, time); float gust = mix(texture2D(grain, (p - WIND * 7.0 * time) * 0.0016).r, air_, 0.55);
          vec3 w1 = wave(p, 0.0, 61.0, ${waveSpeed(17).toFixed(3)}), w2 = wave(p, 0.5, 23.0, ${waveSpeed(6.4).toFixed(3)}), w3 = wave(p, -0.6, 7.3, ${waveSpeed(2).toFixed(3)});
          vec2 slope = w1.xy * 0.55 + w2.xy * 0.6 + w3.xy * 0.5 * smoothstep(260.0, 20.0, range);
          vec2 at = (p - region.xy) / region.zw; float depth = 1.0;
          if (at.x > 0.0 && at.x < 1.0 && at.y > 0.0 && at.y < 1.0) depth = texture2D(depthMap, vec2(at.x, 1.0 - at.y)).r;
          float strength = mix(0.17, 0.3, gust) * mix(0.35, 1.0, smoothstep(0.0, 0.4, depth));
          vec3 sea = swell(p, time); vec2 lean = -sea.xy * 1.6 * smoothstep(700.0, 120.0, range) * smoothstep(0.0, 0.5, depth);
          // the tug's wake: arms at the angle every ship's wake has, crossing waves between them, and churned water behind the stern
          vec2 back = p - tug.xy; float s = -dot(back, tug.zw) + 12.0, l = back.x * tug.w - back.y * tug.z, side = sign(l); l = abs(l); float churn = 0.0;
          if (s > 0.0 && s < 420.0 && l < 160.0) {
            float arm = l - s * 0.3536, width = 1.6 + s * 0.045, near = smoothstep(500.0, 60.0, range);
            float ride = exp(-arm * arm / (width * width)) * exp(-s / 150.0); vec2 out_ = normalize(tug.zw * 0.82 + vec2(tug.w, -tug.z) * side * 0.57);
            lean += out_ * cos((s * 0.82 + l * 0.57) * 1.75) * ride * 0.2 * near;
            lean += tug.zw * cos(s * 1.42) * smoothstep(0.0, -3.0, arm) * exp(-s / 70.0) * 0.07 * near;
            churn = exp(-l * l / (5.0 + s * 0.22)) * exp(-s / 60.0) + ride * exp(-s / 34.0) * 0.7;
          }
          vec3 n = normalize(vec3(slope.x * strength + lean.x, 1.0, slope.y * strength + lean.y));
          vec3 flat_ = normalize(vec3(n.x, n.y * (1.0 + range * 0.0012), n.z));
          float fres = 0.02 + 0.98 * pow(1.0 - max(0.0, dot(flat_, v)), 5.0); fres = min(fres, 0.82);
          vec2 shot = vShot.xy / vShot.w; // big waves bend the reflection; ripples too small to see smear it, mostly up and down, as on real water
          vec2 bend = (w1.xy * 0.55 + w2.xy * 0.34) * strength + lean; vec2 off = bend * vec2(0.16, 0.36) * min(1.0, 14.0 / sqrt(range + 20.0));
          float smear = (0.012 + 0.03 * strength) * (0.6 + 0.8 * w3.z), soft = 1.5 + 1.1 * smoothstep(60.0, 500.0, range);
          vec3 mirrored = textureLod(reflection, clamp(shot + off, 0.001, 0.999), soft).rgb * 0.3
            + textureLod(reflection, clamp(shot + off + vec2(0.002, smear), 0.001, 0.999), soft).rgb * 0.24
            + textureLod(reflection, clamp(shot + off - vec2(0.002, smear), 0.001, 0.999), soft).rgb * 0.24
            + textureLod(reflection, clamp(shot + off + vec2(-0.003, smear * 2.1), 0.001, 0.999), soft + 0.6).rgb * 0.22;
          mirrored = mix(vec3(dot(mirrored, vec3(0.3, 0.6, 0.1))), mirrored, 0.8);
          float crest = (w1.z - 0.5) * 0.6 + (w2.z - 0.5) * 0.4 + sea.z * 0.9;
          vec3 deep = mix(vec3(0.044, 0.071, 0.064), vec3(0.08, 0.116, 0.094), clamp(0.5 + crest * 1.6 + (gust - 0.5) * 0.7, 0.0, 1.0));
          vec3 shoal = vec3(0.21, 0.205, 0.135); vec3 body = mix(shoal, deep, smoothstep(0.0, 0.5, depth));
          float net = smoothstep(0.42, 0.06, depth) * smoothstep(260.0, 60.0, range); if (net > 0.0) body *= 1.0 + 1.1 * net * caustic((p + n.xz * 2.0) * 0.8, time); // the sun's net on the sandy bottom
          body *= 0.8 * daylight;
          vec3 h = normalize(sun + v); float glint = pow(max(0.0, dot(n, h)), 420.0) * 9.0 + pow(max(0.0, dot(n, h)), 60.0) * 0.12;
          vec3 color = mix(body, mirrored, fres) + sunColor * glint * 0.42;
          float lace = texture2D(grain, (p - WIND * 0.2 * time) * 0.16).r * 0.6 + texture2D(grain, (p - WIND * 0.12 * time) * 0.61).r * 0.4;
          float edge = depth + 0.024 * sin(time * 1.05 + depth * 60.0 + lace * 5.0 + dot(p, vec2(0.05, 0.03))); // small waves run up the shore and drain back
          float foam = smoothstep(0.075, 0.01, edge) * smoothstep(0.42, 0.62, lace) * step(0.002, depth);
          foam += smoothstep(0.86, 1.0, w2.z * 0.6 + w3.z * 0.5) * smoothstep(0.62, 0.8, gust) * 0.5 * smoothstep(420.0, 60.0, range);
          color = mix(color, vec3(0.6, 0.57, 0.54) * daylight, clamp(foam + churn * smoothstep(0.3, 0.62, lace) * 0.75, 0.0, 0.85));
          color = throughMist(color, vSpot); float air = 1.0 - exp(-fogDensity * fogDensity * range * range); color = mix(color, haze, air);
          float alpha = smoothstep(0.0, 0.055, depth);
          gl_FragColor = vec4(color, max(alpha, 0.0));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true,
    });
    super(new THREE.PlaneGeometry(9000, 9000), material);
    this.target = target;
    shared.reflection.value = target.texture;
    this.rotation.x = -Math.PI / 2;
    this.renderOrder = 1;
  }

  /** Draws the scene upside down through the surface. Only layer 1 is reflected. */
  reflect(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, level = 0, hidden?: THREE.Object3D): void {
    const { mirror } = this;
    const direction = camera.getWorldDirection(new THREE.Vector3());
    mirror.position.copy(camera.position).setY(2 * level - camera.position.y);
    mirror.up.set(0, 1, 0);
    mirror.lookAt(mirror.position.x + direction.x, mirror.position.y - direction.y, mirror.position.z + direction.z);
    mirror.near = camera.near;
    mirror.far = camera.far;
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    mirror.updateMatrixWorld();
    mirror.layers.set(1);
    this.material.uniforms.project.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);
    // clip everything under the water with an oblique near plane
    this.plane.set(new THREE.Vector3(0, 1, 0), 0.05 - level).applyMatrix4(mirror.matrixWorldInverse);
    const { clip } = this;
    clip.set(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant);
    const e = mirror.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w;
    this.visible = false;
    if (hidden) hidden.visible = false;
    shared.onRoad.value = level > 0 ? 1 : 0;
    const tone = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, mirror);
    renderer.setRenderTarget(null);
    renderer.toneMapping = tone;
    this.visible = true;
    if (hidden) hidden.visible = true;
  }
}
