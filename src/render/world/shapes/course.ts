import { type BufferGeometry, Vector3 } from 'three';
import { PALETTE } from '../../core/palette';
import { ShapeBuilder } from '../../core/ShapeBuilder';
import { addNeonText } from './harbour';

export function cornerBoard(): BufferGeometry {
  const builder = new ShapeBuilder();
  builder.box([0.18, 1.7, 2.5], PALETTE.ink, { at: [0, 1.7, 0] });
  for (const z of [-1, 1]) builder.box([0.14, 1.4, 0.14], PALETTE.granite, { at: [0, 0.5, z] });
  for (const offset of [-0.55, 0.35]) {
    for (const side of [-1, 1]) {
      builder.box([0.24, 0.26, 0.95], PALETTE.maize, {
        at: [0, 1.7 + side * 0.31, offset + 0.1],
        turn: [side * 0.72, 0, 0],
        glow: 2.1,
      });
    }
  }
  return builder.build();
}

export function puddleSign(): BufferGeometry {
  const builder = new ShapeBuilder();
  builder.box([0.14, 2, 0.14], PALETTE.granite, { at: [0.12, 0.7, 0] });
  builder.box([0.16, 1.7, 1.9], PALETTE.ink, { at: [0, 2.2, 0] });
  for (const y of [1.85, 2.45]) {
    for (let step = 0; step < 4; step++) {
      builder.box([0.24, 0.2, 0.5], PALETTE.foam, {
        at: [0, y, (step - 1.5) * 0.4],
        turn: [step % 2 === 0 ? 0.65 : -0.65, 0, 0],
        glow: 1.2,
      });
    }
  }
  return builder.build();
}

function addWave(builder: ShapeBuilder, width: number, radius: number, place: (across: number, rise: number) => Vector3): void {
  const crests = Math.max(3, Math.round(width / (radius * 14)));
  const at = (step: number): Vector3 => place((step / (crests * 2) - 0.5) * width, step % 2 === 0 ? -radius * 2.4 : radius * 2.4);
  for (let step = 0; step < crests * 2; step++) builder.rod(at(step), at(step + 1), radius, 5, PALETTE.foam, 1.6);
}

export function surgeSign(): BufferGeometry {
  const builder = new ShapeBuilder();
  builder.box([0.2, 3.6, 0.2], PALETTE.granite, { at: [0.16, 1.4, 0] });
  builder.box([0.14, 3.1, 3.3], PALETTE.maize, { at: [0.05, 3.9, 0], glow: 1.4 });
  builder.box([0.2, 2.7, 2.9], PALETTE.ink, { at: [0, 3.9, 0] });
  for (const y of [3.25, 3.95, 4.65]) addWave(builder, 2.4, 0.13, (across, rise) => new Vector3(-0.14, y + rise, across));
  return builder.build();
}

export function surgePaint(width: number): BufferGeometry {
  const builder = new ShapeBuilder();
  builder.box([3.2, 0.05, width], PALETTE.ink, { at: [0, 0.05, 0] });
  for (const x of [-0.8, 0.8]) addWave(builder, width - 0.5, 0.16, (across, rise) => new Vector3(x + rise, 0.1, across));
  return builder.build();
}

export function windsockPole(): BufferGeometry {
  return new ShapeBuilder()
    .cylinder(0.1, 0.16, 5.6, 6, PALETTE.graniteDark, { at: [0, 2.6, 0] })
    .sphere(0.2, PALETTE.foam, { at: [0, 5.45, 0], glow: 0.6 })
    .build();
}

export function windsockCloth(): BufferGeometry {
  const builder = new ShapeBuilder();
  const rings = 5;
  const length = 0.68;
  const widthAt = (ring: number): number => 0.52 - ring * 0.066;
  for (let ring = 0; ring < rings; ring++) {
    builder.cylinder(widthAt(ring), widthAt(ring + 1), length, 9, ring % 2 === 0 ? PALETTE.ember : PALETTE.foam, {
      at: [(ring + 0.5) * length, 0, 0],
      turn: [0, 0, Math.PI / 2],
      glow: 0.7,
    });
  }
  return builder.build();
}

export function gantryFrame(halfSpan: number): BufferGeometry {
  const builder = new ShapeBuilder();
  for (const side of [-1, 1]) {
    builder.box([0.7, 9, 0.7], PALETTE.graniteDark, { at: [0, 3.6, side * halfSpan] });
    builder.box([1.6, 1.2, 1.6], PALETTE.granite, { at: [0, 0, side * halfSpan] });
  }
  builder.box([0.3, 0.3, halfSpan * 2], PALETTE.graniteDark, { at: [-0.5, 8, 0] });
  builder.box([0.3, 0.3, halfSpan * 2], PALETTE.graniteDark, { at: [0.5, 8, 0] });
  const braces = 14;
  for (let i = 0; i < braces; i++) {
    const z = -halfSpan + (i * halfSpan * 2) / braces;
    builder.rod(
      new Vector3(i % 2 === 0 ? -0.5 : 0.5, 8, z),
      new Vector3(i % 2 === 0 ? 0.5 : -0.5, 8, z + (halfSpan * 2) / braces),
      0.07,
      4,
      PALETTE.graniteDark,
    );
  }
  return builder.build();
}

export function ramp(length: number, height: number, width: number): BufferGeometry {
  const builder = new ShapeBuilder();
  const steps = 8;
  const profile = (share: number): number => share ** 1.5 * height;
  for (let i = 0; i < steps; i++) {
    const from = i / steps;
    const to = (i + 1) / steps;
    const slope = Math.atan2(profile(to) - profile(from), length / steps);
    const middle = (profile(from) + profile(to)) / 2;
    builder.box([length / steps + 0.06, 0.12, width], i % 2 === 0 ? 0x35494e : 0x2a3b40, {
      at: [((from + to) / 2) * length, middle + 0.03, 0],
      turn: [0, 0, slope],
    });
  }
  const chevrons = Math.max(2, Math.round(width / 3.6));
  for (let i = 0; i < chevrons; i++) {
    const z = ((i + 0.5) / chevrons - 0.5) * width;
    for (const at of [0.3, 0.62]) {
      const slope = Math.atan2(profile(at + 0.05) - profile(at - 0.05), length * 0.1);
      for (const side of [-1, 1]) {
        builder.box([1.5, 0.08, 0.34], PALETTE.maize, {
          at: [at * length, profile(at) + 0.13, z + side * 0.5],
          turn: [0, side * 0.72, slope],
          glow: 1.5,
        });
      }
    }
  }
  builder.box([0.16, 0.2, width], PALETTE.maize, { at: [length, height + 0.08, 0], glow: 2.4 });
  builder.box([0.12, height, width], PALETTE.graniteDark, { at: [length, height / 2, 0] });
  for (const side of [-1, 1]) {
    for (let i = 0; i < steps; i++) {
      const share = (i + 0.5) / steps;
      const tall = profile(share);
      builder.box([length / steps, tall, 0.12], PALETTE.graniteDark, {
        at: [share * length, tall / 2, (side * width) / 2],
      });
    }
  }
  return builder.build();
}

export function turboPaint(): BufferGeometry {
  const builder = new ShapeBuilder();
  addNeonText(builder, 'TURBO', {
    size: 0.26,
    color: PALETTE.maize,
    glow: 1.3,
    radius: 0.13,
    place: (x, y) => new Vector3(y * 2.2, 0.06, x),
  });
  return builder.build();
}

export function crate(): BufferGeometry {
  const builder = new ShapeBuilder();
  builder.box([1.35, 0.9, 1.05], 0x2f8fb0, { at: [0, 0.45, 0] });
  builder.box([1.42, 0.12, 1.12], 0x8fd6e6, { at: [0, 0.86, 0], glow: 0.35 });
  builder.box([1.1, 0.1, 0.8], PALETTE.foam, { at: [0, 0.9, 0], glow: 0.15 });
  return builder.build();
}

export function bollard(): BufferGeometry {
  return new ShapeBuilder()
    .cylinder(0.42, 0.6, 1, 10, 0x26363a, { at: [0, 0.4, 0] })
    .cylinder(0.72, 0.52, 0.36, 10, PALETTE.maize, { at: [0, 1.02, 0], glow: 0.55 })
    .cylinder(0.78, 0.78, 0.1, 12, PALETTE.maize, { at: [0, 0.08, 0], glow: 1.5 })
    .build();
}

export function graniteBlock(): BufferGeometry {
  return new ShapeBuilder()
    .box([2.1, 1.2, 2.1], PALETTE.granite, { at: [0, 0.5, 0], turn: [0, 0.18, 0] })
    .box([1.5, 0.5, 1.5], 0x6d7f81, { at: [0.05, 1.3, 0], turn: [0, 0.5, 0] })
    .box([2.3, 0.22, 2.3], PALETTE.maize, { at: [0, 0.72, 0], turn: [0, 0.18, 0], glow: 1.1 })
    .build();
}

export function hangingBuoy(): BufferGeometry {
  return new ShapeBuilder()
    .sphere(1.5, PALETTE.ember, { at: [0, 1.6, 0], glow: 0.55 })
    .cylinder(1.54, 1.54, 0.5, 14, PALETTE.foam, { at: [0, 1.6, 0], glow: 0.5 })
    .cylinder(0.3, 0.3, 0.6, 8, PALETTE.graniteDark, { at: [0, 3.2, 0] })
    .sphere(0.26, PALETTE.maize, { at: [0, 3.6, 0], glow: 4 })
    .build();
}

export function palletTruck(): BufferGeometry {
  const builder = new ShapeBuilder()
    .box([1.9, 0.16, 1.7], 0xa9793f, { at: [0.2, 0.34, 0] })
    .box([1.9, 0.12, 1.7], 0xa9793f, { at: [0.2, 1.3, 0] })
    .box([0.5, 0.9, 0.9], 0x26363a, { at: [-1.06, 0.6, 0] })
    .rod(new Vector3(-1.1, 1, 0), new Vector3(-1.44, 1.7, 0), 0.07, 6, PALETTE.granite)
    .box([0.12, 0.12, 0.7], 0x26363a, { at: [-1.44, 1.72, 0] })
    .cylinder(0.2, 0.24, 0.3, 10, PALETTE.sodium, { at: [0.2, 2.42, 0], glow: 5 });
  const boxes = [0xb98a55, 0xcfa56c, 0xa87a48];
  for (const [level, y] of [0.82, 1.78].entries()) {
    for (const [i, x] of [-0.28, 0.66].entries()) {
      for (const [j, z] of [-0.42, 0.42].entries()) {
        builder.box([0.88, 0.84, 0.78], boxes[(level + i + j) % 3], { at: [x, y, z] });
        builder.box([0.9, 0.03, 0.12], PALETTE.foam, { at: [x, y + 0.42, z] });
      }
    }
  }
  const stripes = 6;
  for (let i = 0; i < stripes; i++) {
    const color = i % 2 === 0 ? PALETTE.maize : 0x11181b;
    const glow = i % 2 === 0 ? 0.9 : 0;
    const offset = -0.7 + i * 0.28;
    for (const side of [-1, 1]) {
      builder.box([0.32, 0.26, 0.06], color, { at: [0.2 + offset * 1.12, 0.36, side * 0.88], glow });
      builder.box([0.06, 0.26, 0.28], color, { at: [0.2 + side * 0.98, 0.36, offset], glow });
    }
  }
  return builder.build();
}
