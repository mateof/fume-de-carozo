import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  type Color,
  DynamicDrawUsage,
  NormalBlending,
  Points,
  ShaderMaterial,
  type Texture,
} from 'three';

const VERTEX = `
attribute vec4 tint;
attribute vec2 shape;
uniform float pixelScale;
varying vec4 vTint;
varying float vTurn;
void main() {
  vTint = tint;
  vTurn = shape.y;
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * view;
  gl_PointSize = min(shape.x * pixelScale / -view.z, 420.0);
}`;

const PUFF_FRAGMENT = `
uniform sampler2D puffMap;
varying vec4 vTint;
varying float vTurn;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float c = cos(vTurn);
  float s = sin(vTurn);
  vec2 turned = vec2(p.x * c - p.y * s, p.x * s + p.y * c) + 0.5;
  float puff = texture2D(puffMap, clamp(turned, 0.0, 1.0)).a;
  float edge = 1.0 - smoothstep(0.34, 0.5, length(p));
  float light = 0.72 + 0.4 * smoothstep(0.4, -0.4, p.y + p.x * 0.4);
  gl_FragColor = vec4(vTint.rgb * light, puff * edge * vTint.a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const SPARK_FRAGMENT = `
varying vec4 vTint;
void main() {
  float distance = length(gl_PointCoord - 0.5) * 2.0;
  float core = pow(max(1.0 - distance, 0.0), 1.6);
  gl_FragColor = vec4(vTint.rgb * core * vTint.a, 1.0);
}`;

export interface ParticleSpawn {
  x: number;
  y: number;
  z: number;
  vx?: number;
  vy?: number;
  vz?: number;
  life: number;
  size: number;
  growth?: number;
  color: Color;
  alpha: number;
  gravity?: number;
  drag?: number;
}

interface Particle {
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size: number;
  growth: number;
  alpha: number;
  gravity: number;
  drag: number;
  floor: number;
}

export class Particles {
  readonly points: Points;
  private readonly particles: Particle[];
  private readonly positions: BufferAttribute;
  private readonly tints: BufferAttribute;
  private readonly shapes: BufferAttribute;
  private readonly material: ShaderMaterial;
  private cursor = 0;
  private limit: number;

  constructor(capacity: number, puff: Texture | null) {
    this.limit = capacity;
    this.particles = Array.from({ length: capacity }, () => ({
      vx: 0,
      vy: 0,
      vz: 0,
      age: 1,
      life: 1,
      size: 0,
      growth: 0,
      alpha: 0,
      gravity: 0,
      drag: 0,
      floor: 0,
    }));
    this.positions = new BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(DynamicDrawUsage);
    this.tints = new BufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage);
    this.shapes = new BufferAttribute(new Float32Array(capacity * 2), 2).setUsage(DynamicDrawUsage);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', this.positions);
    geometry.setAttribute('tint', this.tints);
    geometry.setAttribute('shape', this.shapes);
    this.material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: puff ? PUFF_FRAGMENT : SPARK_FRAGMENT,
      uniforms: { pixelScale: { value: 1 }, puffMap: { value: puff } },
      transparent: true,
      depthWrite: false,
      blending: puff ? NormalBlending : AdditiveBlending,
    });
    this.points = new Points(geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = puff ? 6 : 7;
  }

  setShare(share: number): void {
    this.limit = Math.max(1, Math.round(this.particles.length * share));
  }

  spawn(options: ParticleSpawn): void {
    const index = this.cursor % this.limit;
    this.cursor = (index + 1) % this.limit;
    const particle = this.particles[index];
    particle.vx = options.vx ?? 0;
    particle.vy = options.vy ?? 0;
    particle.vz = options.vz ?? 0;
    particle.age = 0;
    particle.life = options.life;
    particle.size = options.size;
    particle.growth = options.growth ?? 0;
    particle.alpha = options.alpha;
    particle.gravity = options.gravity ?? 0;
    particle.drag = options.drag ?? 0;
    particle.floor = options.y - 0.6;
    this.positions.setXYZ(index, options.x, options.y, options.z);
    this.tints.setXYZW(index, options.color.r, options.color.g, options.color.b, 0);
    this.shapes.setXY(index, options.size, Math.random() * 6.28);
  }

  update(dt: number, pixelScale: number): void {
    this.material.uniforms.pixelScale.value = pixelScale;
    for (let i = 0; i < this.particles.length; i++) {
      const particle = this.particles[i];
      if (particle.age >= particle.life) {
        this.shapes.setX(i, 0);
        this.tints.setW(i, 0);
        continue;
      }
      particle.age += dt;
      const share = Math.min(particle.age / particle.life, 1);
      const slow = Math.exp(-particle.drag * dt);
      particle.vx *= slow;
      particle.vz *= slow;
      particle.vy = particle.vy * slow - particle.gravity * dt;
      const y = this.positions.getY(i) + particle.vy * dt;
      this.positions.setXYZ(
        i,
        this.positions.getX(i) + particle.vx * dt,
        particle.gravity > 0 ? Math.max(y, particle.floor) : y,
        this.positions.getZ(i) + particle.vz * dt,
      );
      this.shapes.setX(i, particle.size + particle.growth * Math.sqrt(share));
      this.tints.setW(i, particle.alpha * Math.min(share * 8, 1) * (1 - share) ** 1.3);
    }
    this.positions.needsUpdate = true;
    this.tints.needsUpdate = true;
    this.shapes.needsUpdate = true;
  }
}
