import {
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  type Texture,
} from 'three';
import type { Lamp } from './lamps';

const SMEAR_VERTEX = `
attribute vec3 origin;
attribute vec3 tint;
varying vec2 vUv;
varying vec3 vTint;
varying vec2 vGround;
void main() {
  vUv = uv;
  vTint = tint;
  vec2 toCamera = normalize(cameraPosition.xz - origin.xz);
  vec2 side = vec2(-toCamera.y, toCamera.x);
  float along = uv.y * 13.0 - 1.0;
  float across = (uv.x - 0.5) * 3.4;
  vec3 world = origin + vec3(toCamera.x * along + side.x * across, 0.07, toCamera.y * along + side.y * across);
  vGround = world.xz;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`;

const SMEAR_FRAGMENT = `
uniform sampler2D noiseMap;
uniform float time;
uniform float power;
varying vec2 vUv;
varying vec3 vTint;
varying vec2 vGround;
void main() {
  float across = 1.0 - smoothstep(0.0, 0.5, abs(vUv.x - 0.5));
  float along = smoothstep(0.0, 0.12, vUv.y) * pow(max(1.0 - vUv.y, 0.0), 1.4);
  float broken = texture2D(noiseMap, vGround * 0.24 + vec2(0.0, time * 0.05)).g;
  float strength = pow(max(across, 0.0), 2.2) * along * smoothstep(0.25, 0.8, broken);
  gl_FragColor = vec4(vTint * strength * 0.62 * power, 1.0);
}`;

const HALO_VERTEX = `
attribute vec3 tint;
attribute float size;
uniform float pixelScale;
varying vec3 vTint;
void main() {
  vTint = tint;
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * view;
  gl_PointSize = size * pixelScale / -view.z;
}`;

const HALO_FRAGMENT = `
uniform float power;
varying vec3 vTint;
void main() {
  float distance = length(gl_PointCoord - 0.5) * 2.0;
  float glow = pow(max(1.0 - distance, 0.0), 2.6);
  gl_FragColor = vec4(vTint * glow * 0.42 * power, 1.0);
}`;

export interface LightSmears {
  group: Group;
  setPower(lamps: number, wet: number, glare: number): void;
  update(time: number, pixelScale: number): void;
}

export function createLightSmears(lamps: Lamp[], noise: Texture): LightSmears {
  const plane = new PlaneGeometry(1, 1);
  const smears = new InstancedBufferGeometry();
  smears.index = plane.index;
  smears.setAttribute('position', plane.getAttribute('position'));
  smears.setAttribute('uv', plane.getAttribute('uv'));
  const origins = lamps.flatMap((lamp) => [lamp.lightX, lamp.y, lamp.lightZ]);
  const tints = lamps.flatMap((lamp) => [lamp.color.r, lamp.color.g, lamp.color.b]);
  smears.setAttribute('origin', new InstancedBufferAttribute(new Float32Array(origins), 3));
  smears.setAttribute('tint', new InstancedBufferAttribute(new Float32Array(tints), 3));
  smears.instanceCount = lamps.length;
  const smearMaterial = new ShaderMaterial({
    vertexShader: SMEAR_VERTEX,
    fragmentShader: SMEAR_FRAGMENT,
    uniforms: { time: { value: 0 }, power: { value: 1 }, noiseMap: { value: noise } },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const smearMesh = new Mesh(smears, smearMaterial);
  smearMesh.frustumCulled = false;

  const halos = new BufferGeometry();
  halos.setAttribute(
    'position',
    new Float32BufferAttribute(lamps.flatMap((lamp) => [lamp.lightX, lamp.y + lamp.height, lamp.lightZ]), 3),
  );
  halos.setAttribute('tint', new Float32BufferAttribute(tints, 3));
  halos.setAttribute('size', new Float32BufferAttribute(lamps.map(() => 7), 1));
  const haloMaterial = new ShaderMaterial({
    vertexShader: HALO_VERTEX,
    fragmentShader: HALO_FRAGMENT,
    uniforms: { pixelScale: { value: 1 }, power: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const group = new Group();
  group.add(smearMesh, new Points(halos, haloMaterial));
  return {
    group,
    setPower(lamps, wet, glare) {
      smearMaterial.uniforms.power.value = lamps * Math.min(wet, 1.4);
      haloMaterial.uniforms.power.value = lamps * glare;
      group.visible = lamps > 0.01;
    },
    update(time, pixelScale) {
      smearMaterial.uniforms.time.value = time;
      haloMaterial.uniforms.pixelScale.value = pixelScale;
    },
  };
}
