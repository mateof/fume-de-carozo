import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, LineSegments, ShaderMaterial, type Vector3 } from 'three';
import { nextRandom } from '../../sim/random';

const DROPS = 1500;

const VERTEX = `
attribute float tip;
uniform float time;
uniform vec3 center;
varying float vTip;
void main() {
  vec3 box = vec3(76.0, 34.0, 76.0);
  vec3 p = position;
  p.y -= time * (30.0 + fract(position.x * 7.3) * 9.0);
  p.x += time * 2.4;
  p = mod(p - center, box) - box * vec3(0.5, 0.0, 0.5) + center;
  p.y = mod(p.y, box.y);
  p += vec3(-0.07, 1.0, 0.0) * tip * 0.95;
  vTip = tip;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const FRAGMENT = `
varying float vTip;
void main() {
  gl_FragColor = vec4(vec3(0.5, 0.68, 0.7) * mix(0.12, 0.015, vTip), 1.0);
}`;

export class Rain {
  readonly lines: LineSegments;
  private readonly material: ShaderMaterial;

  constructor() {
    const random = { seed: 4 };
    const positions: number[] = [];
    const tips: number[] = [];
    for (let i = 0; i < DROPS; i++) {
      const drop = [nextRandom(random) * 76, nextRandom(random) * 34, nextRandom(random) * 76];
      positions.push(...drop, ...drop);
      tips.push(0, 1);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('tip', new Float32BufferAttribute(tips, 1));
    this.material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { time: { value: 0 }, center: { value: null } },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.lines = new LineSegments(geometry, this.material);
    this.lines.frustumCulled = false;
  }

  setDensity(share: number): void {
    this.lines.geometry.setDrawRange(0, Math.round(DROPS * share) * 2);
  }

  update(time: number, center: Vector3): void {
    this.material.uniforms.time.value = time;
    this.material.uniforms.center.value = center;
  }
}
