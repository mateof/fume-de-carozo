import { BufferGeometry, Color, Float32BufferAttribute, Points, ShaderMaterial, Vector3 } from 'three';
import { nextRandom } from '../../sim/random';
import type { FlakeKind } from '../atmosphere/looks';
import { SIGHTLINE, type SightUniforms } from '../atmosphere/sightline';
import { linearColor } from '../core/palette';

const FLAKES = 1700;

interface FlakeLook {
  share: number;
  box: [width: number, height: number, depth: number];
  fall: number;
  carried: number;
  gusty: number;
  sway: number;
  size: number;
  streak: number;
  color: Color;
  opacity: number;
  ring: number;
}

const FLAKE_LOOKS: Record<Exclude<FlakeKind, 'none'>, FlakeLook> = {
  dust: { share: 0.12, box: [70, 9, 70], fall: 0.15, carried: 0.8, gusty: 0, sway: 0.5, size: 0.16, streak: 1, color: linearColor(0xf2e6c4), opacity: 0.3, ring: 0 },
  splash: { share: 0.35, box: [64, 0, 64], fall: 0, carried: 0, gusty: 0, sway: 0, size: 0.7, streak: 1, color: linearColor(0xcfe6ea), opacity: 0.4, ring: 1 },
  snow: { share: 1, box: [84, 36, 84], fall: 3.4, carried: 1.6, gusty: 0, sway: 0.9, size: 0.34, streak: 1, color: linearColor(0xffffff), opacity: 0.9, ring: 0 },
  sand: { share: 0.75, box: [84, 7, 84], fall: 0.3, carried: 9, gusty: 24, sway: 0.25, size: 1.5, streak: 9, color: linearColor(0xecd49a), opacity: 0.6, ring: 0 },
  foam: { share: 0.55, box: [84, 11, 84], fall: 0.5, carried: 8, gusty: 26, sway: 0.7, size: 0.75, streak: 3, color: linearColor(0xeef6f2), opacity: 0.7, ring: 0 },
  leaves: { share: 0.16, box: [84, 8, 84], fall: 0.6, carried: 6, gusty: 22, sway: 1.1, size: 0.6, streak: 2.2, color: linearColor(0xb98a3c), opacity: 0.85, ring: 0 },
};

const VERTEX = `
attribute float seed;
uniform vec3 center;
uniform vec3 box;
uniform vec3 travelled;
uniform vec2 carriedTo;
uniform float sway;
uniform float size;
uniform float ring;
uniform float opacity;
uniform float time;
uniform float pixelScale;
varying float vOpacity;
varying vec2 vAlong;
varying float vAge;
${SIGHTLINE}
void main() {
  vec3 room = max(box, vec3(0.001));
  float beat = time * 2.4 + seed * 17.0;
  vAge = fract(beat);
  vec3 jump = vec3(fract(sin(floor(beat) * 12.98 + seed * 78.2) * 437.5), 0.0, fract(sin(floor(beat) * 39.3 + seed * 11.1) * 951.1)) * room;
  vec3 p = position * room + travelled * (0.75 + seed * 0.5) + jump * ring;
  p.xz += sway * vec2(sin(time * 1.3 + seed * 40.0), cos(time * 1.1 + seed * 60.0));
  p = mod(p - center + room * vec3(0.5, 0.0, 0.5), room) - room * vec3(0.5, 0.0, 0.5) + center;
  p.y = mix(p.y - 1.0, subject.y + 0.12, ring);
  vec2 rim = abs(p.xz - center.xz) / (room.xz * 0.5);
  vOpacity = veil(p, opacity) * (1.0 - smoothstep(0.8, 1.0, max(rim.x, rim.y)));
  vec4 view = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * view;
  vec4 next = projectionMatrix * viewMatrix * vec4(p + vec3(carriedTo.x, 0.0, carriedTo.y), 1.0);
  vec2 along = next.xy / next.w - gl_Position.xy / gl_Position.w;
  vAlong = length(along) > 0.0001 ? normalize(along * vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.0)) : vec2(1.0, 0.0);
  gl_PointSize = min(size * (0.7 + seed * 0.6) * pixelScale / -view.z, 160.0);
}`;

const FRAGMENT = `
uniform vec3 color;
uniform float streak;
uniform float ring;
varying float vOpacity;
varying vec2 vAlong;
varying float vAge;
void main() {
  vec2 p = (gl_PointCoord - 0.5) * vec2(2.0, -2.0);
  vec2 turned = vec2(dot(p, vAlong), dot(p, vec2(-vAlong.y, vAlong.x)) * streak);
  float flake = 1.0 - smoothstep(0.45, 1.0, length(turned));
  float ripple = (1.0 - smoothstep(0.08, 0.2, abs(length(p * vec2(1.0, 1.3)) - vAge * 0.8))) * (1.0 - vAge);
  float shape = mix(flake, ripple, ring) * vOpacity;
  if (shape < 0.01) discard;
  gl_FragColor = vec4(color, shape);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export interface Breeze {
  x: number;
  z: number;
  strength: number;
}

export class Flakes {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  private look: FlakeLook | null = null;
  private density = 1;
  private calmShare = 1;
  private calmSpeed = 1;

  constructor(sight: SightUniforms) {
    const random = { seed: 12 };
    const roll = (): number => nextRandom(random);
    const positions = Array.from({ length: FLAKES * 3 }, roll);
    const seeds = Array.from({ length: FLAKES }, roll);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('seed', new Float32BufferAttribute(seeds, 1));
    const material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        ...sight,
        center: { value: new Vector3() },
        box: { value: new Vector3(1, 1, 1) },
        travelled: { value: new Vector3() },
        carriedTo: { value: { x: 1, y: 0 } },
        sway: { value: 0 },
        size: { value: 1 },
        ring: { value: 0 },
        opacity: { value: 0 },
        streak: { value: 1 },
        color: { value: new Color() },
        time: { value: 0 },
        pixelScale: { value: 1 },
      },
      transparent: true,
      depthWrite: false,
    });
    this.points = new Points(geometry, material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 8;
    this.points.visible = false;
  }

  setDensity(density: number): void {
    this.density = density;
    this.spread();
  }

  setKind(kind: FlakeKind, brightness: number, calmShare: number, calmSpeed: number): void {
    this.look = kind === 'none' ? null : FLAKE_LOOKS[kind];
    this.calmShare = calmShare;
    this.calmSpeed = calmSpeed;
    if (this.look) {
      const { uniforms } = this.points.material;
      const { box, sway, size, ring, opacity, streak, color } = this.look;
      uniforms.box.value.set(...box);
      uniforms.sway.value = sway * calmSpeed;
      uniforms.size.value = size;
      uniforms.ring.value = ring;
      uniforms.opacity.value = opacity;
      uniforms.streak.value = streak;
      uniforms.color.value.copy(color).multiplyScalar(brightness);
    }
    this.spread();
  }

  private spread(): void {
    const share = this.look?.share ?? 0;
    this.points.visible = share > 0;
    this.points.geometry.setDrawRange(0, Math.round(FLAKES * share * this.density * this.calmShare));
  }

  update(center: Vector3, breeze: Breeze, dt: number, pixelScale: number): void {
    if (!this.look) return;
    const { uniforms } = this.points.material;
    const pace = dt * this.calmSpeed;
    const speed = this.look.carried + this.look.gusty * breeze.strength;
    uniforms.travelled.value.x += breeze.x * speed * pace;
    uniforms.travelled.value.y -= this.look.fall * pace;
    uniforms.travelled.value.z += breeze.z * speed * pace;
    uniforms.carriedTo.value.x = breeze.x;
    uniforms.carriedTo.value.y = breeze.z;
    uniforms.center.value.copy(center);
    uniforms.time.value += pace;
    uniforms.pixelScale.value = pixelScale;
  }
}
