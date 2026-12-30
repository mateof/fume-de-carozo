import { AdditiveBlending, BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, ShaderMaterial } from 'three';

const LENGTH = 150;
const SPREAD = 0.075;

const VERTEX = `
attribute float reach;
attribute float side;
varying float vReach;
varying float vSide;
void main() {
  vReach = reach;
  vSide = side;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAGMENT = `
uniform float power;
varying float vReach;
varying float vSide;
void main() {
  float edge = pow(max(1.0 - abs(vSide), 0.0), 1.6);
  float fade = pow(max(1.0 - vReach, 0.0), 1.7) * smoothstep(0.0, 0.03, vReach);
  gl_FragColor = vec4(vec3(1.0, 0.9, 0.62) * edge * fade * 0.34 * power, 1.0);
}`;

export function createLighthouseBeam(): Mesh<BufferGeometry, ShaderMaterial> {
  const positions: number[] = [];
  const reaches: number[] = [];
  const sides: number[] = [];
  for (const direction of [1, -1]) {
    for (let step = 0; step < 10; step++) {
      const from = step / 10;
      const to = (step + 1) / 10;
      const corners = [
        [from, -1],
        [from, 0],
        [to, -1],
        [to, 0],
        [from, 0],
        [from, 1],
        [to, 0],
        [to, 1],
      ];
      for (const index of [0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7]) {
        const [reach, side] = corners[index];
        const distance = reach * LENGTH;
        positions.push(direction * distance, -reach * 9, side * (0.8 + distance * SPREAD));
        reaches.push(reach);
        sides.push(side);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('reach', new Float32BufferAttribute(reaches, 1));
  geometry.setAttribute('side', new Float32BufferAttribute(sides, 1));
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { power: { value: 1 } },
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
  });
  return new Mesh(geometry, material);
}
