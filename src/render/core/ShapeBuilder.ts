import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  ExtrudeGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  Matrix4,
  Path,
  Quaternion,
  Shape,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface PlaceOptions {
  at?: [x: number, y: number, z: number];
  turn?: [x: number, y: number, z: number];
  scale?: [x: number, y: number, z: number];
  glow?: number;
}

const BOX_FACES = ['right', 'left', 'top', 'bottom', 'front', 'back'] as const;

export type BoxFace = (typeof BOX_FACES)[number];

export type Outline = readonly (readonly [x: number, z: number])[];

const UP = new Vector3(0, 1, 0);

export class ShapeBuilder {
  private readonly parts: BufferGeometry[] = [];

  add(source: BufferGeometry, color: number, options: PlaceOptions = {}): this {
    const geometry = source.index ? source.toNonIndexed() : source;
    const { at = [0, 0, 0], turn = [0, 0, 0], scale = [1, 1, 1], glow = 0 } = options;
    geometry.applyMatrix4(
      new Matrix4().compose(
        new Vector3(...at),
        new Quaternion().setFromEuler(new Euler(...turn)),
        new Vector3(...scale),
      ),
    );
    return this.addPainted(geometry, color, glow);
  }

  addPainted(geometry: BufferGeometry, color: number, glow = 0): this {
    const count = geometry.getAttribute('position').count;
    const { r, g, b } = new Color(color);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    geometry.setAttribute('glow', new Float32BufferAttribute(new Float32Array(count).fill(glow), 1));
    geometry.deleteAttribute('uv');
    this.parts.push(geometry);
    return this;
  }

  box(size: [number, number, number], color: number, options?: PlaceOptions): this {
    return this.add(new BoxGeometry(...size), color, options);
  }

  openBox(size: [number, number, number], faces: readonly BoxFace[], color: number, options?: PlaceOptions): this {
    const geometry = new BoxGeometry(...size);
    const corners = [...(geometry.index?.array ?? [])];
    geometry.setIndex(corners.filter((_, index) => faces.includes(BOX_FACES[Math.floor(index / 6)])));
    return this.add(geometry, color, options);
  }

  cylinder(top: number, bottom: number, height: number, sides: number, color: number, options?: PlaceOptions): this {
    return this.add(new CylinderGeometry(top, bottom, height, sides), color, options);
  }

  cone(radius: number, height: number, sides: number, color: number, options?: PlaceOptions): this {
    return this.add(new ConeGeometry(radius, height, sides), color, options);
  }

  blob(radius: number, detail: number, color: number, options?: PlaceOptions): this {
    return this.add(new IcosahedronGeometry(radius, detail), color, options);
  }

  sphere(radius: number, color: number, options?: PlaceOptions): this {
    return this.add(new SphereGeometry(radius, 14, 10), color, options);
  }

  rod(from: Vector3, to: Vector3, radius: number, sides: number, color: number, glow = 0): this {
    const direction = to.clone().sub(from);
    const length = direction.length();
    const geometry = new CylinderGeometry(radius, radius, Math.max(length, 0.001), sides).toNonIndexed();
    const rotation = new Quaternion().setFromUnitVectors(UP, length > 0 ? direction.normalize() : UP);
    const middle = from.clone().lerp(to, 0.5);
    geometry.applyMatrix4(new Matrix4().compose(middle, rotation, new Vector3(1, 1, 1)));
    return this.addPainted(geometry, color, glow);
  }

  slab(outline: Outline, height: number, color: number, options?: PlaceOptions, hole?: Outline): this {
    const corners = (points: Outline): Vector2[] => points.map(([x, z]) => new Vector2(x, z));
    const shape = new Shape(corners(outline));
    if (hole) shape.holes.push(new Path(corners(hole)));
    const geometry = new ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
    geometry.rotateX(Math.PI / 2).translate(0, height, 0);
    return this.add(geometry, color, options);
  }

  roof(width: number, height: number, length: number, color: number, options?: PlaceOptions): this {
    const prism = new CylinderGeometry(1, 1, length, 3, 1);
    prism.rotateX(Math.PI / 2);
    prism.rotateZ(Math.PI);
    prism.computeBoundingBox();
    const box = prism.boundingBox;
    if (!box) throw new Error('The roof has no size');
    prism.translate(0, -box.min.y, 0);
    prism.scale(width / (box.max.x - box.min.x), height / (box.max.y - box.min.y), 1);
    return this.add(prism, color, options);
  }

  merge(other: BufferGeometry): this {
    this.parts.push(other.clone());
    return this;
  }

  build(): BufferGeometry {
    const merged = mergeGeometries(this.parts, false);
    if (!merged) throw new Error('The parts of the shape do not share the same attributes');
    this.parts.forEach((part) => part.dispose());
    return merged;
  }
}
