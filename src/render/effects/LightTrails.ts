import { AdditiveBlending, BufferAttribute, BufferGeometry, type Color, DoubleSide, DynamicDrawUsage, Mesh, ShaderMaterial } from 'three';

const LINKS = 26;

const VERTEX = `
attribute vec4 tint;
varying vec4 vTint;
void main() {
  vTint = tint;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAGMENT = `
varying vec4 vTint;
void main() {
  gl_FragColor = vec4(vTint.rgb * vTint.a, 1.0);
}`;

interface Link {
  x: number;
  y: number;
  z: number;
  sideX: number;
  sideZ: number;
  power: number;
}

export class LightTrails {
  readonly mesh: Mesh;
  private readonly links: Link[][];
  private readonly positions: BufferAttribute;
  private readonly tints: BufferAttribute;

  constructor(trails: number) {
    this.links = Array.from({ length: trails }, () => []);
    this.positions = new BufferAttribute(new Float32Array(trails * LINKS * 6), 3).setUsage(DynamicDrawUsage);
    this.tints = new BufferAttribute(new Float32Array(trails * LINKS * 8), 4).setUsage(DynamicDrawUsage);
    const indices: number[] = [];
    for (let trail = 0; trail < trails; trail++) {
      for (let link = 0; link < LINKS - 1; link++) {
        const base = (trail * LINKS + link) * 2;
        indices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', this.positions);
    geometry.setAttribute('tint', this.tints);
    geometry.setIndex(indices);
    const material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
    });
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }

  push(trail: number, x: number, y: number, z: number, heading: number, width: number, power: number): void {
    const links = this.links[trail];
    const newest = links[0];
    if (newest && Math.hypot(newest.x - x, newest.z - z) > 10) links.length = 0;
    links.unshift({
      x,
      y,
      z,
      sideX: -Math.sin(heading) * width * 0.5,
      sideZ: Math.cos(heading) * width * 0.5,
      power,
    });
    if (links.length > LINKS) links.length = LINKS;
  }

  update(colorOf: (trail: number) => Color): void {
    this.links.forEach((links, trail) => {
      const color = colorOf(trail);
      for (let i = 0; i < LINKS; i++) {
        const link = links[Math.min(i, links.length - 1)];
        const base = (trail * LINKS + i) * 2;
        if (!link) continue;
        const fade = i >= links.length ? 0 : (1 - i / LINKS) ** 1.7;
        const taper = 0.35 + 0.65 * fade;
        this.positions.setXYZ(base, link.x - link.sideX * taper, link.y, link.z - link.sideZ * taper);
        this.positions.setXYZ(base + 1, link.x + link.sideX * taper, link.y, link.z + link.sideZ * taper);
        const alpha = link.power * fade;
        this.tints.setXYZW(base, color.r, color.g, color.b, alpha);
        this.tints.setXYZW(base + 1, color.r, color.g, color.b, alpha);
      }
    });
    this.positions.needsUpdate = true;
    this.tints.needsUpdate = true;
  }
}
