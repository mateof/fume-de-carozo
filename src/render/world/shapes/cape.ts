import { type BufferGeometry, Vector3 } from 'three';
import { nextRandom } from '../../../sim/random';
import { PALETTE } from '../../core/palette';
import { ShapeBuilder } from '../../core/ShapeBuilder';

const ROSY = [0xb58f80, 0x9c7a6e, 0xc7a596];
const WHITEWASH = 0xe6e8de;

export function rosyGranite(seed: number): BufferGeometry {
  const random = { seed };
  const builder = new ShapeBuilder();
  const stones = 4;
  for (let i = 0; i < stones; i++) {
    const angle = i * 1.9 + nextRandom(random);
    const reach = i === 0 ? 0 : 1.3 + nextRandom(random) * 1.1;
    const size = i === 0 ? 1.9 : 0.8 + nextRandom(random) * 0.8;
    builder.blob(size, 1, ROSY[i % ROSY.length], {
      at: [Math.cos(angle) * reach, size * 0.15, Math.sin(angle) * reach],
      scale: [1.25, 0.72 + nextRandom(random) * 0.3, 1],
      turn: [0, angle, 0.2],
    });
  }
  return builder.build();
}

export function plainLighthouse(): BufferGeometry {
  const builder = new ShapeBuilder();
  builder.cylinder(8, 8.8, 1.8, 10, 0x9c7a6e, { at: [0, 0.2, 0] });
  builder.box([9.4, 4.4, 7.4], WHITEWASH, { at: [0, 3, 0] });
  builder.box([9.8, 0.4, 7.8], 0xa8877a, { at: [0, 5.3, 0] });
  for (const x of [-4.6, 4.6]) {
    for (const z of [-3.6, 3.6]) builder.box([0.6, 4.4, 0.6], 0xa8877a, { at: [x, 3, z] });
  }
  for (const x of [-2.7, 0, 2.7]) builder.box([1.1, 1.7, 7.5], x === 0 ? 0x33525c : 0xffbe6a, { at: [x, 3.2, 0], glow: x === 0 ? 0 : 1.1 });
  builder.cylinder(1.7, 1.9, 5, 12, WHITEWASH, { at: [0, 7.8, 0] });
  builder.cylinder(2.3, 2.1, 0.4, 12, 0xa8877a, { at: [0, 10.4, 0] });
  builder.cylinder(1.25, 1.25, 1.7, 10, 0xfff0c4, { at: [0, 11.4, 0], glow: 2.6 });
  builder.cone(1.65, 1.2, 10, 0x46606a, { at: [0, 12.8, 0] });
  builder.sphere(0.24, 0x46606a, { at: [0, 13.6, 0] });
  return builder.build();
}

export function memorialCross(): BufferGeometry {
  return new ShapeBuilder()
    .box([1.5, 0.7, 1.3], 0x9c7a6e, { at: [0, 0.2, 0] })
    .box([0.34, 3.2, 0.34], 0xf2f3ec, { at: [0, 2, 0] })
    .box([0.32, 0.34, 1.7], 0xf2f3ec, { at: [0, 2.75, 0] })
    .build();
}

export function windTurbineMast(): BufferGeometry {
  return new ShapeBuilder()
    .cylinder(0.42, 0.95, 30, 9, 0xdfe6e4, { at: [0, 14, 0] })
    .box([3, 1.2, 1.2], 0xdfe6e4, { at: [0.3, 29.2, 0] })
    .sphere(0.3, PALETTE.port, { at: [-0.8, 30.1, 0], glow: 3 })
    .build();
}

export function windTurbineRotor(): BufferGeometry {
  const builder = new ShapeBuilder().sphere(0.75, 0xdfe6e4);
  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI * 2) / 3;
    builder.box([0.22, 12, 0.95], 0xeef2f0, { at: [0, Math.cos(angle) * 6.3, Math.sin(angle) * 6.3], turn: [angle, 0, 0] });
  }
  return builder.build();
}

export function barnacleGatherer(): BufferGeometry {
  return new ShapeBuilder()
    .box([0.5, 0.9, 0.7], 0x1f2f36, { at: [0, 0.45, 0] })
    .box([0.6, 0.95, 0.85], 0xf0b429, { at: [0.05, 1.3, 0], turn: [0, 0, -0.25], glow: 0.15 })
    .sphere(0.3, 0xf0b429, { at: [0.25, 2, 0], glow: 0.15 })
    .rod(new Vector3(0.3, 1.5, 0.4), new Vector3(1.3, 0.3, 0.5), 0.05, 4, 0x8d7450)
    .rod(new Vector3(-0.1, 1.2, -0.4), new Vector3(-2.4, 0.5, -1.2), 0.04, 4, 0xe6e8de)
    .cylinder(0.34, 0.26, 0.5, 8, 0x2b7fa0, { at: [-0.5, 0.9, 0.55] })
    .build();
}

export function breakwater(length: number): BufferGeometry {
  const builder = new ShapeBuilder();
  const random = { seed: 14 };
  builder.box([length, 3, 5], 0x6d7472, { at: [0, 0.6, 0] });
  builder.box([length, 1.3, 0.8], 0x868d8a, { at: [0, 2.7, 2.1] });
  for (let x = -length / 2; x < length / 2; x += 2.4) {
    builder.box([2, 2, 2], 0x8f8a84, {
      at: [x, 0.2 + nextRandom(random), 4 + nextRandom(random) * 1.6],
      turn: [nextRandom(random), nextRandom(random) * 2, nextRandom(random)],
    });
  }
  builder.cylinder(0.7, 0.9, 4.4, 8, PALETTE.port, { at: [-length / 2 + 2, 4, 0], glow: 0.2 });
  builder.sphere(0.42, PALETTE.port, { at: [-length / 2 + 2, 6.5, 0], glow: 4 });
  return builder.build();
}

export function guardStones(): BufferGeometry {
  const builder = new ShapeBuilder();
  for (const x of [-1.6, 0, 1.6]) builder.box([0.9, 1.1, 0.7], WHITEWASH, { at: [x, 0.35, 0] });
  return builder.build();
}
