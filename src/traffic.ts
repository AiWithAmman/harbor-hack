import * as THREE from 'three';
import { eve } from './materials';

interface Car { kind: number; slot: number; at: number; speed: number; pace: number; long: number }

const LANE = 2.5; // metres right of the centre line
const KINDS = ['sedan', 'suv', 'pickup'];

/** Cars that drive the parkway and the bridge in both directions and wait while the drawbridge is up. */
export class Traffic {
  readonly group = new THREE.Group();
  /** True while a car is on the moving span, so the bridge must stay down. */
  onSpan = false;
  private readonly lanes: Car[][] = [[], []]; // toward the city, toward campus
  private readonly bodies: THREE.InstancedMesh[][];
  private readonly parts: THREE.Matrix4[][];
  private readonly length: number;
  private readonly lamps: THREE.BufferGeometry;
  private readonly pools: THREE.InstancedMesh;
  private readonly size = { value: 720 };

  constructor(private readonly route: number[][], private readonly gates: number[], models: THREE.Object3D, looks: number[][]) {
    this.length = (route.length - 1) * 6;
    const counts = [0, 0, 0];
    let seed = 11;
    const roll = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const lane of this.lanes) {
      for (let at = 30; at < this.length - 60; at += 75 + 150 * roll() ** 1.6) {
        if (at > gates[0] - 8 && at < gates[1] + 8) at = gates[1] + 12;
        const kind = Math.floor(roll() * 3);
        const pace = 12.5 + 3 * roll();
        lane.push({ kind, slot: counts[kind]++, at, speed: pace, pace, long: kind === 2 ? 5.6 : 4.8 });
      }
    }
    const tint = new THREE.Color();
    this.parts = [];
    this.bodies = KINDS.map((name, kind) => {
      const meshes: THREE.Mesh[] = [];
      const source = models.getObjectByName(name)!;
      source.position.set(0, 0, 0);
      source.updateMatrixWorld(true);
      source.traverse((node) => node instanceof THREE.Mesh && meshes.push(node));
      this.parts.push(meshes.map((mesh) => mesh.matrixWorld.clone()));
      return meshes.map((mesh) => {
        const made = new THREE.InstancedMesh(mesh.geometry, mesh.material, counts[kind]);
        made.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        const painted = (mesh.material as THREE.Material).name === 'carpaint';
        for (let i = 0; i < counts[kind]; i++) {
          const look = looks[(i * 7 + kind) % looks.length];
          made.setColorAt(i, painted ? tint.setRGB(look[5], look[6], look[7], THREE.LinearSRGBColorSpace) : tint.setRGB(1, 1, 1));
        }
        made.frustumCulled = false;
        made.receiveShadow = true; // the shadow map is drawn once, so moving cars get a soft shade under them instead
        this.group.add(made);
        return made;
      });
    });

    const total = counts[0] + counts[1] + counts[2];
    const flat = (w: number, d: number, x: number) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, 0.035, 0);
    const shade = new THREE.InstancedMesh(flat(6.2, 3, 0), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: 'varying vec2 at; void main(){ at = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 at; void main(){ gl_FragColor = vec4(0.0, 0.0, 0.0, 0.62 * smoothstep(1.0, 0.45, abs(at.x)) * smoothstep(1.0, 0.4, abs(at.y))); }',
    }), total);
    this.pools = new THREE.InstancedMesh(flat(17, 7, 10.8), new THREE.ShaderMaterial({
      uniforms: { eve }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: 'varying vec2 at; void main(){ at = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float eve; varying vec2 at; void main(){ float wide = abs(at.y * 2.0 - 1.0) / max(0.3, 0.3 + 0.7 * at.x);
        gl_FragColor = vec4(vec3(0.34, 0.29, 0.2) * eve * smoothstep(1.0, 0.1, wide) * smoothstep(0.0, 0.12, at.x) * pow(clamp(1.0 - at.x, 0.0, 1.0), 1.4), 1.0); }`,
    }), total);
    for (const mesh of [shade, this.pools]) {
      mesh.frustumCulled = false;
      mesh.renderOrder = 1;
      this.group.add(mesh);
    }
    shade.instanceMatrix = this.pools.instanceMatrix;

    // two white lamps in front, two red ones behind, seen only from the side they face
    this.lamps = new THREE.BufferGeometry();
    for (const name of ['position', 'facing', 'color']) this.lamps.setAttribute(name, new THREE.BufferAttribute(new Float32Array(total * 12), 3));
    const color = this.lamps.getAttribute('color');
    for (let i = 0; i < total * 4; i++) color.setXYZ(i, ...((i % 4 < 2 ? [1, 0.88, 0.66] : [1, 0.05, 0.02]) as [number, number, number]));
    const glow = new THREE.Points(this.lamps, new THREE.ShaderMaterial({
      uniforms: { eve, high: this.size }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
      vertexShader: `uniform float high; attribute vec3 facing; varying vec3 c; void main(){
        vec3 view = cameraPosition - position; float seen = smoothstep(0.02, 0.5, dot(normalize(view), facing)); c = color * seen;
        vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = clamp(high * 1.0 / -p.z, 2.2, 26.0); }`,
      fragmentShader: 'uniform float eve; varying vec3 c; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(c * eve * (2.2 * exp(-r * r * 9.0) + 0.25 * smoothstep(1.0, 0.0, r)), 1.0); }',
    }));
    glow.frustumCulled = false;
    glow.renderOrder = 2;
    glow.layers.enable(1);
    this.group.add(glow);
    this.place();
  }

  /** gap: seconds since the last frame. closed: the drawbridge is up, or about to go up. */
  step(gap: number, closed: boolean, high: number): void {
    this.size.value = high;
    const { length, gates } = this;
    this.onSpan = false;
    this.lanes.forEach((lane, way) => {
      const gate = way ? length - gates[1] : gates[0];
      const clear = way ? length - gates[0] : gates[1];
      lane.forEach((car, i) => {
        const ahead = lane[(i + 1) % lane.length];
        let room = ((ahead.at - car.at + length) % length) - (ahead.long + car.long) / 2 - 2.5;
        let limit = ahead.speed;
        const stop = gate - car.at - car.long / 2;
        // stop at the gate if there is still room to brake
        if (closed && stop > -1 && stop < room && stop > (car.speed * car.speed) / 11 - 1) { room = stop; limit = 0; }
        const safe = Math.sqrt(Math.max(0, limit * limit + 2 * 2.6 * Math.max(0, room - car.speed * 0.5)));
        const goal = room < 0.3 ? 0 : Math.min(car.pace, safe);
        car.speed = Math.max(0, car.speed + THREE.MathUtils.clamp(goal - car.speed, -6 * gap, 2 * gap));
        car.at = (car.at + car.speed * gap) % length;
        if (car.at + car.long / 2 > gate + 3 && car.at - car.long / 2 < clear) this.onSpan = true;
      });
    });
    this.place();
  }

  private place(): void {
    const { route, length } = this;
    const here = new THREE.Vector3();
    const nose = new THREE.Vector3();
    const tail = new THREE.Vector3();
    const whole = new THREE.Matrix4();
    const x = new THREE.Vector3();
    const y = new THREE.Vector3();
    const z = new THREE.Vector3();
    const spot = new THREE.Vector3();
    const point = (at: number, out: THREE.Vector3) => {
      const k = THREE.MathUtils.clamp(at / 6, 0, route.length - 1.001);
      const a = route[Math.floor(k)];
      const b = route[Math.floor(k) + 1];
      const f = k % 1;
      return out.set(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f);
    };
    const position = this.lamps.getAttribute('position');
    const facing = this.lamps.getAttribute('facing');
    let n = 0;
    this.lanes.forEach((lane, way) => {
      for (const car of lane) {
        const at = way ? length - car.at : car.at;
        const turn = way ? -1 : 1;
        point(at + 5 * turn, nose);
        point(at - 5 * turn, tail);
        point(at, here);
        x.copy(nose).sub(tail).normalize();
        z.set(-x.z, 0, x.x).normalize(); // right-hand side
        y.crossVectors(z, x);
        here.addScaledVector(z, LANE);
        whole.makeBasis(x, y, z).setPosition(here);
        this.bodies[car.kind].forEach((mesh, i) => mesh.setMatrixAt(car.slot, matrix.multiplyMatrices(whole, this.parts[car.kind][i])));
        this.pools.setMatrixAt(n, whole);
        for (let i = 0; i < 4; i++) {
          const front = i < 2 ? 1 : -1;
          spot.copy(here).addScaledVector(x, front * (car.long / 2 + 0.08)).addScaledVector(z, i % 2 ? 0.66 : -0.66).addScaledVector(y, front > 0 ? 0.68 : 0.82);
          position.setXYZ(n * 4 + i, spot.x, spot.y, spot.z);
          facing.setXYZ(n * 4 + i, x.x * front, x.y * front, x.z * front);
        }
        n++;
      }
    });
    for (const mesh of [...this.bodies.flat(), this.pools]) mesh.instanceMatrix.needsUpdate = true;
    position.needsUpdate = facing.needsUpdate = true;
  }
}

const matrix = new THREE.Matrix4();
