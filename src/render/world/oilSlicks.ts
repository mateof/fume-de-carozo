import {
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  PlaneGeometry,
  ShaderMaterial,
  type Texture,
} from 'three';
import { pointAt, roadOf } from '../../sim/track/locate';
import type { Track } from '../../sim/track/types';

const VERTEX = `
attribute float seed;
varying vec2 vUv;
varying float vSeed;
varying vec3 vView;
void main() {
  vUv = uv * 2.0 - 1.0;
  vSeed = seed;
  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vView = normalize(cameraPosition - world.xyz);
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const FRAGMENT = `
uniform sampler2D noiseMap;
uniform float time;
uniform float edges;
varying vec2 vUv;
varying float vSeed;
varying vec3 vView;
void main() {
  vec4 noise = texture2D(noiseMap, vUv * 0.11 + vSeed * 0.37);
  float edge = length(vUv) + (noise.r - 0.5) * 0.7;
  float shape = 1.0 - smoothstep(0.78, 0.84, edge);
  if (shape < 0.01) discard;
  float film = edge * 1.5 + noise.b * 1.3 + vView.x * 1.2 + time * 0.05;
  vec3 rainbow = 0.5 + 0.5 * cos(6.28318 * (film + vec3(0.0, 0.34, 0.66)));
  float rim = smoothstep(0.5, 0.78, edge);
  float shine = smoothstep(0.55, 0.75, texture2D(noiseMap, vUv * 0.2 + vSeed).b);
  float ring = rim * (1.0 - smoothstep(0.74, 0.84, edge));
  vec3 color = vec3(0.003, 0.005, 0.01) + rainbow * vec3(0.75, 0.6, 1.1) * (0.035 + ring * 0.42) + vec3(0.3, 0.42, 0.5) * shine * 0.35;
  float warning = smoothstep(0.66, 0.7, edge) * (1.0 - smoothstep(0.76, 0.8, edge)) * edges;
  color = mix(color, vec3(0.62, 0.5, 0.8) + rainbow * 0.35, warning);
  gl_FragColor = vec4(color, shape * 0.94);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createOilSlicks(track: Track, noise: Texture): { mesh: InstancedMesh; material: ShaderMaterial } {
  const { oils } = track.definition;
  const geometry = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  geometry.setAttribute('seed', new InstancedBufferAttribute(new Float32Array(oils.map((_, i) => i + 1)), 1));
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { noiseMap: { value: noise }, time: { value: 0 }, edges: { value: 0 } },
    transparent: true,
    depthWrite: false,
  });
  const mesh = new InstancedMesh(geometry, material, oils.length);
  oils.forEach((oil, index) => {
    const pose = pointAt(roadOf(track, oil.road), oil.distance, oil.lateral);
    const scale = oil.radius * 1.22;
    mesh.setMatrixAt(index, new Matrix4().makeScale(scale, 1, scale).setPosition(pose.x, pose.y + 0.05, pose.z));
  });
  mesh.computeBoundingSphere();
  return { mesh, material };
}
