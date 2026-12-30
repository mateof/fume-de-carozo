import { Vector3, type BufferGeometry } from 'three';
import { nextRandom } from '../../../sim/random';
import { PALETTE } from '../../core/palette';
import { ShapeBuilder } from '../../core/ShapeBuilder';

export function eucalyptus(seed: number): BufferGeometry {
  const random = { seed };
  const builder = new ShapeBuilder();
  const lean = (nextRandom(random) - 0.5) * 1.6;
  const height = 11 + nextRandom(random) * 4;
  const top = new Vector3(lean, height, (nextRandom(random) - 0.5) * 1.4);
  builder.rod(new Vector3(0, -1, 0), top, 0.2, 5, PALETTE.bark);
  const clumps = 6;
  for (let i = 0; i < clumps; i++) {
    const share = 0.5 + (i / clumps) * 0.55;
    const angle = i * 2.4 + nextRandom(random);
    const reach = 1.1 + nextRandom(random) * 1.5 * (1.25 - share * 0.6);
    const center = top.clone().multiplyScalar(share);
    const x = center.x + Math.cos(angle) * reach;
    const z = center.z + Math.sin(angle) * reach;
    const size = 1.15 + nextRandom(random) * 0.85;
    builder.rod(center, new Vector3(x, center.y + 0.5, z), 0.07, 4, PALETTE.bark);
    builder.blob(size, 1, i % 3 === 0 ? PALETTE.leafPale : PALETTE.leaf, {
      at: [x, center.y + 0.7, z],
      scale: [1.15, 0.8, 1.05],
      turn: [0, angle, 0.2],
    });
  }
  return builder.build();
}

export function boulder(seed: number): BufferGeometry {
  const random = { seed };
  return new ShapeBuilder()
    .blob(1.5, 0, PALETTE.granite, { scale: [1.2, 0.8, 1], turn: [0, nextRandom(random) * 3, 0.3] })
    .blob(0.9, 0, PALETTE.graniteDark, { at: [1.4, 0, 0.6], scale: [1, 0.7, 1.1] })
    .build();
}

export function gorseBush(seed: number): BufferGeometry {
  const random = { seed };
  const builder = new ShapeBuilder();
  for (let i = 0; i < 3; i++) {
    const angle = i * 2.1;
    builder.blob(0.75 + nextRandom(random) * 0.4, 0, i === 1 ? 0x2f6b4c : 0x28573f, {
      at: [Math.cos(angle) * 0.7, 0.35, Math.sin(angle) * 0.7],
      scale: [1.1, 0.75, 1],
      turn: [0, angle, 0],
    });
  }
  for (let i = 0; i < 9; i++) {
    const angle = nextRandom(random) * Math.PI * 2;
    const reach = nextRandom(random) * 1.25;
    builder.blob(0.12, 0, PALETTE.maize, {
      at: [Math.cos(angle) * reach, 1 - reach * 0.3, Math.sin(angle) * reach],
      glow: 0.25,
    });
  }
  return builder.build();
}
