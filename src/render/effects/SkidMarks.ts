import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, ShaderMaterial } from 'three';

const QUADS = 2600;
const WIDTH = 0.4;
const MIN_STEP = 0.55;
const LIFT = 0.075;

const VERTEX = `
attribute vec2 mark;
uniform float now;
varying float vAlpha;
varying float vAcross;
void main() {
  vAcross = mark.y > 0.0 ? 1.0 : -1.0;
  float age = now - abs(mark.y);
  vAlpha = mark.x * (1.0 - smoothstep(9.0, 16.0, age));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAGMENT = `
varying float vAlpha;
varying float vAcross;
void main() {
  float edge = 1.0 - smoothstep(0.55, 1.0, abs(vAcross));
  gl_FragColor = vec4(0.003, 0.006, 0.008, vAlpha * edge);
}`;

interface WheelTrace {
  x: number;
  y: number;
  z: number;
  strength: number;
}

export class SkidMarks {
  readonly mesh: Mesh;
  private readonly positions: BufferAttribute;
  private readonly marks: BufferAttribute;
  private readonly material: ShaderMaterial;
  private readonly last: (WheelTrace | null)[];
  private cursor = 0;
  private time = 1;

  constructor(wheels: number) {
    this.last = Array.from({ length: wheels }, () => null);
    this.positions = new BufferAttribute(new Float32Array(QUADS * 12), 3).setUsage(DynamicDrawUsage);
    this.marks = new BufferAttribute(new Float32Array(QUADS * 8), 2).setUsage(DynamicDrawUsage);
    const indices = Array.from({ length: QUADS }, (_, i) => [0, 1, 2, 2, 1, 3].map((corner) => i * 4 + corner)).flat();
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', this.positions);
    geometry.setAttribute('mark', this.marks);
    geometry.setIndex(indices);
    this.material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { now: { value: 0 } },
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.mesh = new Mesh(geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }

  trace(wheel: number, x: number, y: number, z: number, strength: number): void {
    const last = this.last[wheel];
    if (strength <= 0.02) {
      this.last[wheel] = null;
      return;
    }
    const trace = { x, y, z, strength };
    if (!last) {
      this.last[wheel] = trace;
      return;
    }
    const dx = x - last.x;
    const dz = z - last.z;
    const length = Math.hypot(dx, dz);
    if (length < MIN_STEP) return;
    this.last[wheel] = trace;
    if (length > 6) return;
    const sideX = (-dz / length) * WIDTH * 0.5;
    const sideZ = (dx / length) * WIDTH * 0.5;
    const base = this.cursor * 4;
    this.cursor = (this.cursor + 1) % QUADS;
    const corners = [
      [last.x - sideX, last.y, last.z - sideZ, last.strength, -1],
      [last.x + sideX, last.y, last.z + sideZ, last.strength, 1],
      [x - sideX, y, z - sideZ, strength, -1],
      [x + sideX, y, z + sideZ, strength, 1],
    ];
    corners.forEach(([cx, cy, cz, alpha, side], corner) => {
      this.positions.setXYZ(base + corner, cx, cy + LIFT, cz);
      this.marks.setXY(base + corner, alpha, side * this.time);
    });
    this.positions.addUpdateRange(base * 3, 12);
    this.marks.addUpdateRange(base * 2, 8);
    this.positions.needsUpdate = true;
    this.marks.needsUpdate = true;
  }

  update(dt: number): void {
    this.time += dt;
    this.material.uniforms.now.value = this.time;
  }

  clear(): void {
    this.last.fill(null);
    (this.marks.array as Float32Array).fill(0);
    this.marks.clearUpdateRanges();
    this.marks.needsUpdate = true;
  }
}
