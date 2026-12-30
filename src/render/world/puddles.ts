import {
  Color,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  type Material,
  Matrix4,
  PlaneGeometry,
  ShaderMaterial,
  type Texture,
  Vector3,
} from 'three';
import { pointAt, roadOf } from '../../sim/track/locate';
import type { Track } from '../../sim/track/types';
import { placeInstances, type Spot } from '../core/instances';
import { puddleSign } from './shapes/course';

const SHORE = 1.12;
const SIGN_BEFORE = 16;

const VERTEX = `
attribute float seed;
varying vec2 vUv;
varying float vSeed;
varying vec3 vWorld;
void main() {
  vUv = (uv * 2.0 - 1.0) * ${SHORE.toFixed(2)};
  vSeed = seed;
  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const FRAGMENT = `
uniform sampler2D noiseMap;
uniform float time;
uniform float still;
uniform vec3 skyColor;
uniform vec3 rimColor;
varying vec2 vUv;
varying float vSeed;
varying vec3 vWorld;
float ringAt(float distance, float radius) {
  return 1.0 - smoothstep(0.018, 0.05, abs(distance - radius));
}
void main() {
  float distance = length(vUv);
  float inside = 1.0 - smoothstep(0.98, 1.0, distance);
  float shape = 1.0 - smoothstep(${(SHORE - 0.04).toFixed(2)}, ${SHORE.toFixed(2)}, distance);
  if (shape < 0.01) discard;
  vec2 drift = vec2(time * 0.05, -time * 0.04) * (1.0 - still);
  float clouds = texture2D(noiseMap, vWorld.xz * 0.05 + drift + vSeed * 0.3).r;
  vec3 color = skyColor * (0.35 + 1.1 * smoothstep(0.3, 0.75, clouds));
  float first = mix(fract(time * 0.45 + vSeed * 0.3), 0.36, still);
  float second = mix(fract(time * 0.45 + vSeed * 0.3 + 0.5), 0.68, still);
  float rings = ringAt(distance, first * 0.9) * mix(1.0 - first, 0.75, still) + ringAt(distance, second * 0.9) * mix(1.0 - second, 0.75, still);
  color = mix(color, rimColor, min(rings, 1.0) * 0.8);
  color = mix(color, rimColor, smoothstep(0.88, 0.91, distance));
  color = mix(vec3(0.004, 0.008, 0.011), color, inside);
  gl_FragColor = vec4(color, shape);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export interface Puddles {
  group: Group;
  show(visible: boolean, sky: Color, rim: Color): void;
  update(time: number, calm: boolean): void;
}

export function createPuddles(track: Track, noise: Texture, marks: Material): Puddles {
  const { puddles } = track.definition;
  const geometry = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  geometry.setAttribute('seed', new InstancedBufferAttribute(new Float32Array(puddles.map((_, i) => i + 1)), 1));
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      noiseMap: { value: noise },
      time: { value: 0 },
      still: { value: 0 },
      skyColor: { value: new Color() },
      rimColor: { value: new Color() },
    },
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mirrors = new InstancedMesh(geometry, material, puddles.length);
  const signs: Spot[] = [];
  puddles.forEach((puddle, index) => {
    const road = roadOf(track, puddle.road);
    const pose = pointAt(road, puddle.distance, puddle.lateral);
    const scale = puddle.radius * SHORE;
    const lean = Math.atan2(pointAt(road, puddle.distance + 2, 0).y - pointAt(road, puddle.distance - 2, 0).y, 4);
    const matrix = new Matrix4()
      .makeRotationY(-Math.atan2(pose.tz, pose.tx))
      .multiply(new Matrix4().makeRotationZ(lean))
      .scale(new Vector3(scale, 1, scale));
    mirrors.setMatrixAt(index, matrix.setPosition(pose.x, pose.y + 0.06, pose.z));
    const before = puddle.distance - SIGN_BEFORE;
    const side = Math.sign(puddle.lateral) || 1;
    const post = pointAt(road, before, side * (pointAt(road, before, 0).halfWidth + road.verge + 1.3));
    signs.push({ x: post.x, y: post.y, z: post.z, turn: -Math.atan2(post.tz, post.tx) });
  });
  mirrors.computeBoundingSphere();
  mirrors.renderOrder = 1.5;
  const group = new Group();
  group.add(mirrors, placeInstances(puddleSign(), marks, signs));
  group.visible = false;
  return {
    group,
    show(visible, sky, rim) {
      group.visible = visible;
      material.uniforms.skyColor.value.copy(sky);
      material.uniforms.rimColor.value.copy(rim);
    },
    update(time, calm) {
      material.uniforms.time.value = time;
      material.uniforms.still.value = calm ? 1 : 0;
    },
  };
}
