import { Color, InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, ShaderMaterial, type Texture } from 'three';
import { nextRandom } from '../../sim/random';
import { pointAt } from '../../sim/track/locate';
import type { Track } from '../../sim/track/types';
import type { Landscape } from './landscape';

const EVERY = 26;
const WIDEST = 17;
const CLEAR_OF_ROAD = 3.5;
const DRIFT = 1.6;

const VERTEX = `
attribute float seed;
uniform float time;
varying vec2 vUv;
varying float vSeed;
void main() {
  vUv = uv * 2.0 - 1.0;
  vSeed = seed;
  vec4 world = instanceMatrix * vec4(position, 1.0);
  world.xz += ${DRIFT.toFixed(1)} * vec2(sin(time * 0.17 + seed * 5.0), cos(time * 0.13 + seed * 9.0));
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const FRAGMENT = `
uniform sampler2D noiseMap;
uniform float time;
uniform vec3 color;
varying vec2 vUv;
varying float vSeed;
void main() {
  float wisps = texture2D(noiseMap, vUv * 0.16 + vSeed * 0.71 + vec2(time * 0.006, 0.0)).r;
  float body = 1.0 - smoothstep(0.3, 1.0, length(vUv) + (0.5 - wisps) * 0.5);
  float opacity = body * (0.35 + 0.65 * smoothstep(0.35, 0.65, wisps)) * (1.0 - smoothstep(0.85, 1.0, length(vUv)));
  if (opacity < 0.01) discard;
  gl_FragColor = vec4(color, opacity * 0.62);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export interface MistBanks {
  mesh: InstancedMesh;
  show(visible: boolean, color: Color): void;
  update(time: number): void;
}

export interface MistBank {
  x: number;
  y: number;
  z: number;
  radius: number;
}

export function placeMist(track: Track, landscape: Landscape): MistBank[] {
  const { main } = track;
  const random = { seed: 77 };
  const banks: MistBank[] = [];
  for (let distance = 0; distance < main.length; distance += EVERY) {
    for (const side of [-1, 1]) {
      const { halfWidth } = pointAt(main, distance, 0);
      const { x, z } = pointAt(main, distance, side * (halfWidth + main.verge + 12 + nextRandom(random) * 16));
      const radius = Math.min(WIDEST, landscape.proximity(x, z).clearance - CLEAR_OF_ROAD - DRIFT);
      if (radius > 6) banks.push({ x, y: Math.max(landscape.height(x, z), 0) + 1.3, z, radius });
    }
  }
  return banks;
}

export function createMistBanks(track: Track, landscape: Landscape, noise: Texture): MistBanks {
  const banks = placeMist(track, landscape);
  const geometry = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  geometry.setAttribute('seed', new InstancedBufferAttribute(new Float32Array(banks.map((_, i) => i * 0.37)), 1));
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { noiseMap: { value: noise }, time: { value: 0 }, color: { value: new Color() } },
    transparent: true,
    depthWrite: false,
  });
  const mesh = new InstancedMesh(geometry, material, banks.length);
  banks.forEach(({ x, y, z, radius }, index) => {
    mesh.setMatrixAt(index, new Matrix4().makeScale(radius, 1, radius).setPosition(x, y, z));
  });
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  mesh.visible = false;
  return {
    mesh,
    show(visible, color) {
      mesh.visible = visible;
      material.uniforms.color.value.copy(color);
    },
    update(time) {
      material.uniforms.time.value = time;
    },
  };
}
