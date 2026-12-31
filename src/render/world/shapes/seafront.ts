import { type BufferGeometry, Vector3 } from 'three';
import { nextRandom } from '../../../sim/random';
import { PALETTE } from '../../core/palette';
import { ShapeBuilder } from '../../core/ShapeBuilder';

const STUCCO = 0xf1e6cc;
const SEA_STONE = 0xb9b2a0;
const TERRACE = 0xc0785a;
const GLASS = 0x2b4247;
const CLOTHES = [PALETTE.foam, 0xf07f68, 0x4fb8b4, 0xf3cf6b];

export const FACADE = { width: 13, depth: 10 };

export interface FacadeLook {
  storeys: number;
  wall: number;
  shutters: number;
}

function addArcade(builder: ShapeBuilder, front: number): void {
  const bay = FACADE.width / 4;
  for (let i = 0; i <= 4; i++) {
    const x = -FACADE.width / 2 + 0.4 + i * (bay - 0.2);
    builder.box([1, 0.8, 1], STUCCO, { at: [x, 0.3, front - 0.4] });
    builder.cylinder(0.32, 0.4, 3.2, 9, STUCCO, { at: [x, 2.2, front - 0.4] });
    builder.box([0.95, 0.4, 0.95], STUCCO, { at: [x, 3.9, front - 0.4] });
  }
  builder.box([FACADE.width, 0.9, 1.2], STUCCO, { at: [0, 4.4, front - 0.5] });
}

export function facade({ storeys, wall, shutters }: FacadeLook): BufferGeometry {
  const builder = new ShapeBuilder();
  const { width, depth } = FACADE;
  const front = depth / 2;
  const height = 4.6 + storeys * 3.8;
  builder.box([width, 5.6, depth - 3], wall, { at: [0, 1.8, -1.5] });
  builder.box([width, height - 4.6, depth], wall, { at: [0, (height + 4.6) / 2, 0] });
  addArcade(builder, front);
  for (const x of [-3.2, 3.2]) builder.box([2, 2.9, 0.2], GLASS, { at: [x, 1.6, front - 3] });
  builder.box([2, 3.2, 0.2], shutters, { at: [0, 1.6, front - 3] });
  for (let storey = 0; storey < storeys; storey++) {
    const floor = 4.8 + storey * 3.8;
    builder.box([width + 0.3, 0.25, 1.3], STUCCO, { at: [0, floor, front + 0.45] });
    builder.box([width, 0.1, 0.08], 0x39474a, { at: [0, floor + 1.05, front + 1] });
    for (let i = 0; i < 14; i++) builder.box([0.06, 1, 0.06], 0x39474a, { at: [-width / 2 + 0.3 + i * 0.95, floor + 0.55, front + 1] });
    for (const x of [-4.3, 0, 4.3]) {
      const open = (storey * 2 + Math.round(x)) % 3 !== 0;
      builder.box([1.5, 2.5, 0.2], open ? GLASS : shutters, { at: [x, floor + 1.4, front] });
      for (const side of [-1, 1]) {
        builder.box([0.7, 2.5, 0.16], shutters, { at: [x + side * 1.1, floor + 1.4, front + 0.12] });
      }
      builder.box([2.6, 0.3, 0.5], STUCCO, { at: [x, floor + 2.9, front + 0.1] });
    }
    for (let i = 0; i < 4 && storey % 2 === 0; i++) {
      builder.box([0.7, 0.9 + (i % 2) * 0.35, 0.05], CLOTHES[(i + storey) % CLOTHES.length], { at: [-2.4 + i * 1.5, floor + 0.7, front + 1.12] });
    }
  }
  builder.box([width + 0.8, 0.5, depth + 0.8], STUCCO, { at: [0, height, 0] });
  builder.box([width - 0.7, 0.2, depth - 0.7], TERRACE, { at: [0, height + 0.3, 0] });
  for (const side of [-1, 1]) builder.box([0.35, 0.8, depth], wall, { at: [side * (width / 2 - 0.1), height + 0.55, 0] });
  builder.box([width, 0.8, 0.35], wall, { at: [0, height + 0.55, -front + 0.1] });
  builder.box([3.4, 2.3, 3], wall, { at: [-3.6, height + 1.3, -2.4] });
  builder.box([3.8, 0.2, 3.4], shutters, { at: [-3.6, height + 2.5, -2.4] });
  builder.cylinder(0.8, 0.8, 1.3, 10, 0x3f7f9c, { at: [4.4, height + 1, -3] });
  builder.box([7.4, 0.05, 0.05], STUCCO, { at: [1.6, height + 2.1, 0.8] });
  for (let i = 0; i < 5; i++) builder.box([1.05, 1.1, 0.06], CLOTHES[(i + storeys) % CLOTHES.length], { at: [-1.2 + i * 1.4, height + 1.5, 0.8], turn: [0.5, 0, 0] });
  for (let i = 0; i < 7; i++) builder.box([0.4, 1, 0.4], STUCCO, { at: [-width / 2 + 0.4 + i * 2.03, height + 0.7, front] });
  builder.box([width, 0.24, 0.6], STUCCO, { at: [0, height + 1.25, front] });
  return builder.build();
}

export function seaWall(length: number): BufferGeometry {
  return new ShapeBuilder()
    .box([length, 3.2, 1.5], SEA_STONE, { at: [0, -0.5, 0] })
    .box([length, 0.24, 1.9], 0xd2cab6, { at: [0, 1.15, 0] })
    .build();
}

export function reefRocks(seed: number): BufferGeometry {
  const random = { seed };
  const builder = new ShapeBuilder();
  for (let i = 0; i < 4; i++) {
    const size = 1.1 + nextRandom(random) * 0.9;
    builder.blob(size, 0, i % 2 === 0 ? 0x5f6a6b : 0x747d7a, {
      at: [i * 2.1 - 3.2, 0.1, nextRandom(random) * 2.4],
      scale: [1.3, 0.6, 1],
      turn: [0.2, nextRandom(random) * 3, 0],
    });
  }
  return builder.build();
}

export function openArcade(seed: number): BufferGeometry {
  const builder = new ShapeBuilder();
  for (const x of [-2.6, 0.5]) {
    builder.box([0.95, 0.7, 0.95], STUCCO, { at: [x, 0.2, 0] });
    builder.cylinder(0.31, 0.39, 4, 9, STUCCO, { at: [x, 2.4, 0] });
    builder.box([0.95, 0.4, 0.95], STUCCO, { at: [x, 4.5, 0] });
  }
  const whole = seed % 2 === 0;
  builder.box([whole ? 6.2 : 4.2, 0.8, 0.85], 0xf08a72, { at: [whole ? 0 : -1, 5.1, 0] });
  builder.box([whole ? 6.2 : 4.6, 0.24, 1.15], STUCCO, { at: [whole ? 0 : -0.8, 5.6, 0] });
  return builder.build();
}

export function palmTree(seed: number): BufferGeometry {
  const random = { seed };
  const builder = new ShapeBuilder();
  const lean = nextRandom(random) * 1.6 - 0.8;
  const height = 8.5 + nextRandom(random) * 2.5;
  const top = new Vector3(lean, height, 0);
  builder.rod(new Vector3(0, -0.6, 0), top, 0.26, 6, 0x9c8e78);
  for (let i = 0; i < 9; i++) {
    const angle = (i * Math.PI * 2) / 9 + nextRandom(random) * 0.3;
    const out = new Vector3(Math.cos(angle), 0, Math.sin(angle));
    const middle = top.clone().addScaledVector(out, 1.9).setY(height + 0.65);
    const tip = top.clone().addScaledVector(out, 3.7).setY(height - 0.9);
    builder.rod(top, middle, 0.2, 3, 0x4b8a4d);
    builder.rod(middle, tip, 0.15, 3, 0x5ea055);
  }
  return builder.build();
}

export function clothesLine(): BufferGeometry {
  const builder = new ShapeBuilder();
  for (const x of [-4, 4]) builder.box([0.14, 3.6, 0.14], 0x8a7658, { at: [x, 1.5, 0] });
  builder.box([8, 0.05, 0.05], 0xdfe4dc, { at: [0, 3.1, 0] });
  for (let i = 0; i < 6; i++) {
    const long = 0.9 + ((i * 7) % 4) * 0.22;
    builder.box([0.95, long, 0.05], CLOTHES[i % CLOTHES.length], { at: [-3.1 + i * 1.22, 3.05 - long / 2, 0], turn: [0.12, 0, 0] });
  }
  return builder.build();
}

export function harbourFort(): BufferGeometry {
  const builder = new ShapeBuilder();
  const stone = 0xc7b592;
  builder.slab([[-17, -10], [12, -13], [20, 0], [12, 13], [-17, 10]], 8, stone, { at: [0, -2, 0] });
  builder.slab([[-13, -7], [9, -9], [14, 0], [9, 9], [-13, 7]], 3.4, 0xb3a27f, { at: [0, 6, 0] });
  builder.cylinder(1.9, 2.4, 15, 12, 0xe9e1cd, { at: [9, 16, 0] });
  builder.cylinder(2.5, 2.3, 0.6, 12, 0xb3a27f, { at: [9, 23.6, 0] });
  builder.cylinder(1.4, 1.4, 1.9, 10, 0xfff0c4, { at: [9, 24.8, 0], glow: 2.6 });
  builder.cone(1.8, 1.4, 10, 0x4f7c80, { at: [9, 26.4, 0] });
  return builder.build();
}
