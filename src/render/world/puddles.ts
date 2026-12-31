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
float shoreAt(float angle) {
  return 1.0 + 0.04 * sin(angle * 2.0 + vSeed * 1.7) + 0.045 * sin(angle * 3.0 - vSeed * 2.3) + 0.02 * sin(angle * 5.0 + vSeed * 4.1);
}
float dropRing(vec2 at, float turn) {
  float clock = mix(time * 0.8, 0.45, still) + turn;
  float age = fract(clock);
  float drop = floor(clock) + turn * 31.0 + vSeed * 7.0;
  vec2 spot = (fract(sin(vec2(drop * 12.9, drop * 78.2)) * 43758.5) - 0.5) * 1.25;
  float ring = 1.0 - smoothstep(0.0, 0.045, abs(length(at - spot) - age * 0.34));
  return ring * (1.0 - age) * smoothstep(0.02, 0.12, age);
}
void main() {
  float angle = atan(vUv.y, vUv.x);
  float shore = shoreAt(angle);
  float distance = length(vUv);
  float shape = 1.0 - smoothstep(shore - 0.02, shore + 0.01, distance);
  if (shape < 0.01) discard;
  float depth = (shore - distance) / shore;
  float moving = time * (1.0 - still);
  float ripple = sin(vWorld.x * 1.9 + moving * 1.4) * sin(vWorld.z * 1.6 - moving * 1.1 + vSeed);
  float clouds = texture2D(noiseMap, vWorld.xz * 0.018 + ripple * 0.004 + moving * 0.004 + vSeed * 0.3).r;
  float across = vUv.x * 0.8 + vUv.y * 0.6;
  float along = vUv.y * 0.8 - vUv.x * 0.6;
  vec3 color = skyColor * vec3(0.72, 0.95, 1.12) * mix(0.12, 0.8, smoothstep(-0.9, 1.0, across + (clouds - 0.5) * 1.6 + ripple * 0.08));
  float glare = 1.0 - smoothstep(0.0, 0.17, abs(across - 0.34 + ripple * 0.05));
  glare += (1.0 - smoothstep(0.0, 0.06, abs(across - 0.02 + ripple * 0.04))) * 0.7;
  glare *= 1.0 - smoothstep(0.25, 0.7, abs(along + 0.08 * sin(vSeed * 3.0)));
  color = mix(color, rimColor, glare * smoothstep(0.08, 0.25, depth) * 0.6);
  float rings = dropRing(vUv, 0.0) + dropRing(vUv, 0.27) + dropRing(vUv, 0.51) + dropRing(vUv, 0.78);
  color = mix(color, rimColor, min(rings, 1.0) * 0.6);
  float lip = 0.02 + 0.045 * smoothstep(0.1, 1.0, sin(angle * 2.0 - vSeed) * 0.6 + sin(angle * 3.0 + vSeed * 2.0) * 0.5);
  float shine = 0.45 + 0.5 * smoothstep(-0.7, 0.5, sin(angle * 2.0 - vSeed + 0.4));
  color = mix(color, rimColor, (1.0 - smoothstep(lip, lip + 0.03, depth)) * shine);
  float bank = 1.0 - smoothstep(0.0, 0.014, depth);
  color = mix(color, vec3(0.004, 0.008, 0.011), bank);
  gl_FragColor = vec4(color, shape * 0.97);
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
