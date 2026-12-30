import { Color, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3 } from 'three';
import type { GustForecast } from '../../atmosphere/gusts';
import { decay, lerp } from '../../sim/math';
import { nextRandom } from '../../sim/random';
import { SIGHTLINE, type SightUniforms } from '../atmosphere/sightline';
import { linearColor, PALETTE } from '../core/palette';

const STREAKS = 46;
const NOTICE_SPEED = 20;
const GUST_SPEED = 34;

const VERTEX = `
attribute vec3 seed;
uniform vec3 center;
uniform vec2 direction;
uniform float travelled;
uniform float reach;
varying vec2 vUv;
varying float vFade;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vec2 room = vec2(72.0, 72.0);
  vec2 side = vec2(-direction.y, direction.x);
  vec2 middle = vec2(dot(center.xz, direction), dot(center.xz, side));
  vec2 spot = seed.xy * room + vec2(travelled * (0.85 + seed.z * 0.3), 0.0);
  spot = mod(spot - middle + room * 0.5, room) - room * 0.5;
  vFade = 1.0 - smoothstep(0.6, 1.0, max(abs(spot.x), abs(spot.y)) / (room.x * 0.5));
  float along = (uv.x - 0.5) * (7.0 + seed.z * 7.0) * reach;
  float bend = sin(uv.x * 3.1416 + seed.z * 6.0) * 0.35;
  vec2 flat2 = center.xz + direction * (spot.x + along) + side * (spot.y + (uv.y - 0.5) * 0.34 + bend);
  vec3 world = vec3(flat2.x, center.y + 0.15 + seed.z * 0.9, flat2.y);
  vWorld = world;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`;

const FRAGMENT = `
uniform vec3 color;
uniform float power;
varying vec2 vUv;
varying float vFade;
varying vec3 vWorld;
${SIGHTLINE}
void main() {
  float along = smoothstep(0.0, 0.55, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));
  float across = 1.0 - smoothstep(0.55, 1.0, abs(vUv.y - 0.5) * 2.0);
  float opacity = veil(vWorld, along * across * vFade * power);
  if (opacity < 0.01) discard;
  gl_FragColor = vec4(color, opacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class GustStreaks {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;

  constructor(sight: SightUniforms) {
    const plane = new PlaneGeometry(1, 1);
    const geometry = new InstancedBufferGeometry();
    geometry.index = plane.index;
    geometry.setAttribute('position', plane.getAttribute('position'));
    geometry.setAttribute('uv', plane.getAttribute('uv'));
    const random = { seed: 31 };
    const seeds = Float32Array.from({ length: STREAKS * 3 }, () => nextRandom(random));
    geometry.setAttribute('seed', new InstancedBufferAttribute(seeds, 3));
    geometry.instanceCount = STREAKS;
    const material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        ...sight,
        center: { value: new Vector3() },
        direction: { value: new Vector2(1, 0) },
        travelled: { value: 0 },
        reach: { value: 1 },
        power: { value: 0 },
        color: { value: new Color() },
      },
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    });
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 7;
    this.mesh.visible = false;
  }

  setShare(share: number): void {
    this.mesh.geometry.instanceCount = Math.ceil(STREAKS * share);
  }

  clear(): void {
    this.mesh.material.uniforms.power.value = 0;
    this.mesh.visible = false;
  }

  update({ blowing, coming }: GustForecast, direction: number, focus: Vector3, brightness: number, dt: number): void {
    const { uniforms } = this.mesh.material;
    const wanted = blowing > 0 ? 0.5 + blowing * 0.35 : coming > 0 ? 0.5 : 0;
    uniforms.power.value = lerp(wanted, uniforms.power.value, decay(wanted > 0 ? 9 : 4, dt));
    this.mesh.visible = uniforms.power.value > 0.02;
    if (!this.mesh.visible) return;
    uniforms.direction.value.set(Math.cos(direction), Math.sin(direction));
    uniforms.travelled.value += lerp(NOTICE_SPEED, GUST_SPEED, blowing) * dt;
    uniforms.reach.value = 0.8 + blowing * 0.5;
    uniforms.center.value.copy(focus);
    uniforms.color.value.copy(linearColor(PALETTE.foam, brightness));
  }
}
