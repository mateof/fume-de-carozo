import { type BufferGeometry, Vector3 } from 'three';
import { nextRandom } from '../../../sim/random';
import { PALETTE } from '../../core/palette';
import { type BoxFace, ShapeBuilder } from '../../core/ShapeBuilder';

const SCHIST = [0x7f8080, 0x949389, 0x636668];
const COPING = 0xc2c0b4;
const SLATE = 0x3b444b;
const VINE = [0x6fa53c, 0x8fbf48, 0x4f8a35, 0xd2a93a];
const ROSE = 0xf2b8c0;
const GRAPE = 0x5a2f6e;
const IRON = 0x3a4347;

const BUSH_FACES: readonly BoxFace[] = ['top', 'front', 'back', 'right', 'left'];

export const VINE_ROW = 6;

export function vineRow(seed: number): BufferGeometry {
  const random = { seed };
  const builder = new ShapeBuilder();
  for (const x of [-VINE_ROW / 2 + 0.4, 0.2]) builder.openBox([0.12, 1.7, 0.12], ['front', 'back'], 0x8a7658, { at: [x, 0.6, 0] });
  for (let i = 0; i < 3; i++) {
    builder.openBox([2.1, 0.8 + nextRandom(random) * 0.4, 1.15], BUSH_FACES, VINE[(i + seed) % VINE.length], {
      at: [-2 + i * 2, 1.05 + nextRandom(random) * 0.2, 0],
      turn: [nextRandom(random) * 0.6 - 0.3, nextRandom(random) * 0.2 - 0.1, nextRandom(random) * 0.16 - 0.08],
    });
  }
  return builder.build();
}

export function terraceWall(height: number): BufferGeometry {
  const random = { seed: 9 };
  const builder = new ShapeBuilder();
  builder.openBox([6.6, height + 1, 0.9], ['front', 'back', 'right', 'left'], SCHIST[2], { at: [0, height / 2 - 0.5, 0] });
  const courses = 2;
  for (let course = 0; course < courses; course++) {
    const tall = height / courses;
    for (let i = 0; i < 3; i++) {
      const wide = 1.7 + nextRandom(random) * 0.45;
      builder.openBox([wide, tall * 0.84, 1.1 + nextRandom(random) * 0.14], ['front'], SCHIST[(i + course) % 2], {
        at: [-2.1 + i * 2.1 + (course % 2) * 0.35, tall * (course + 0.5), 0],
      });
    }
  }
  for (let i = 0; i < 4; i++) {
    builder.openBox([1.56, 0.3 + nextRandom(random) * 0.16, 1.5], ['top', 'front', 'back'], COPING, { at: [-2.4 + i * 1.6, height + 0.1, 0] });
  }
  return builder.build();
}

export function roseBush(): BufferGeometry {
  const random = { seed: 4 };
  const builder = new ShapeBuilder().blob(0.8, 0, 0x4d7a45, { at: [0, 0.6, 0] });
  for (let i = 0; i < 8; i++) {
    const angle = nextRandom(random) * Math.PI * 2;
    builder.blob(0.24, 0, ROSE, { at: [Math.cos(angle) * 0.65, 0.6 + nextRandom(random) * 0.75, Math.sin(angle) * 0.65], glow: 0.2 });
  }
  return builder.build();
}

export function chestnutTree(seed: number): BufferGeometry {
  const random = { seed };
  const builder = new ShapeBuilder();
  builder.cylinder(0.35, 0.6, 4.4, 6, 0x5d4b3a, { at: [0, 1.4, 0] });
  for (let i = 0; i < 6; i++) {
    const angle = i * 1.25;
    const reach = i === 0 ? 0 : 1.9;
    builder.blob(1.9 + nextRandom(random) * 0.7, 1, i % 2 === 0 ? 0x4c7036 : 0x638541, {
      at: [Math.cos(angle) * reach, 4.6 + nextRandom(random) * 1.8, Math.sin(angle) * reach],
      scale: [1.1, 0.85, 1.1],
    });
  }
  return builder.build();
}

export function wineCellar(): BufferGeometry {
  const builder = new ShapeBuilder();
  builder.box([9, 5, 7], SCHIST[1], { at: [0, 1.2, 0] });
  for (const x of [-4.4, 4.4]) builder.box([0.7, 5, 7.2], SCHIST[2], { at: [x, 1.2, 0] });
  builder.roof(8, 1.8, 10, SLATE, { at: [0, 3.6, 0], turn: [0, Math.PI / 2, 0] });
  builder.box([2.4, 2.6, 0.3], 0x5a3624, { at: [-1.4, 1.3, 3.5] });
  builder.cylinder(1.2, 1.2, 0.3, 12, 0x5a3624, { at: [-1.4, 2.5, 3.5], turn: [Math.PI / 2, 0, 0] });
  builder.box([1, 1, 0.3], 0xffbe6a, { at: [2.4, 2.2, 3.45], glow: 1.4 });
  for (const x of [1.3, 2.8]) {
    builder.cylinder(0.75, 0.75, 1.6, 10, 0x8a5a34, { at: [x, 0.8, 4.7], turn: [Math.PI / 2, 0, 0] });
    builder.cylinder(0.79, 0.79, 0.14, 10, IRON, { at: [x, 0.8, 5.2], turn: [Math.PI / 2, 0, 0] });
  }
  return builder.build();
}

export function hillsideChapel(): BufferGeometry {
  const builder = new ShapeBuilder();
  const stone = 0xa79f8c;
  builder.box([15, 7, 8], stone, { at: [0, 2.6, 0] });
  builder.roof(9, 2.6, 15.6, SLATE, { at: [0, 6, 0], turn: [0, Math.PI / 2, 0] });
  builder.cylinder(3.4, 3.4, 6, 12, stone, { at: [-7.6, 2.1, 0] });
  builder.cone(3.8, 1.8, 12, SLATE, { at: [-7.6, 5.9, 0] });
  builder.box([1.2, 10.4, 8.6], stone, { at: [7.6, 4.2, 0] });
  for (const z of [-2.6, 0, 2.6]) builder.box([1.2, 3, 0.8], stone, { at: [7.6, 10.8, z] });
  builder.box([1.3, 0.7, 6.4], stone, { at: [7.6, 12.5, 0] });
  builder.box([1.1, 1, 4], stone, { at: [7.6, 13.2, 0] });
  for (const z of [-1.3, 1.3]) builder.cone(0.6, 1.1, 8, 0xc08a3a, { at: [7.6, 11, z], glow: 0.3 });
  builder.cylinder(1.7, 1.7, 0.2, 14, 0x5a3624, { at: [8.2, 2.6, 0], turn: [0, 0, Math.PI / 2] });
  builder.box([0.2, 2.6, 3.4], 0x5a3624, { at: [8.2, 1.3, 0] });
  builder.cylinder(1, 1, 0.24, 12, 0xffc98a, { at: [8.24, 6.4, 0], turn: [0, 0, Math.PI / 2], glow: 1.2 });
  return builder.build();
}

export function grapeRail(points: Vector3[]): BufferGeometry {
  const builder = new ShapeBuilder();
  points.slice(1).forEach((to, index) => {
    const from = points[index];
    for (const drop of [0, 0.22]) {
      builder.rod(from.clone().setY(from.y - drop), to.clone().setY(to.y - drop), 0.14, 4, 0xd6ded8);
    }
    builder.box([0.16, 1.4, 0.16], IRON, { at: [from.x, from.y - 0.8, from.z] });
  });
  return builder.build();
}

export function grapeWagon(): BufferGeometry {
  const builder = new ShapeBuilder();
  builder.box([3.3, 0.24, 1.9], IRON, { at: [0, 0.42, 0] });
  for (const x of [-0.72, 0.62]) {
    builder.box([1.24, 0.75, 1.75], 0xa9793f, { at: [x, 0.95, 0] });
    for (let i = 0; i < 5; i++) {
      builder.blob(0.42, 0, i % 2 === 0 ? GRAPE : 0x7b3f8c, { at: [x + (i % 3) * 0.32 - 0.32, 1.42, i * 0.34 - 0.68], glow: 0.15 });
    }
  }
  for (const x of [-1.64, 1.64]) {
    for (let i = 0; i < 5; i++) {
      const bright = i % 2 === 0;
      builder.box([0.14, 0.62, 0.38], bright ? PALETTE.maize : 0x14191b, { at: [x, 0.66, -0.76 + i * 0.38], glow: bright ? 1.9 : 0 });
    }
    builder.box([0.1, 1.6, 0.1], IRON, { at: [x * 0.9, 1.6, 0.8] });
    builder.sphere(0.22, PALETTE.sodium, { at: [x * 0.9, 2.45, 0.8], glow: 5 });
  }
  for (const side of [-1, 1]) builder.box([3.4, 0.4, 0.34], PALETTE.foam, { at: [0, 1.3, side * 0.96], glow: 0.7 });
  return builder.build();
}
