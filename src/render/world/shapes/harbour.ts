import { type BufferGeometry, Vector3 } from 'three';
import { glyphFor, SPACE_WIDTH } from '../../../lettering/glyphs';
import { PALETTE } from '../../core/palette';
import { ShapeBuilder } from '../../core/ShapeBuilder';

export function addNeonText(
  builder: ShapeBuilder,
  text: string,
  options: { size: number; color: number; glow: number; radius: number; place: (x: number, y: number) => Vector3 },
): void {
  const { size, color, glow, radius, place } = options;
  const glyphs = [...text].map((character) => glyphFor(character));
  const width = glyphs.reduce((sum, glyph) => sum + (glyph?.width ?? SPACE_WIDTH) + 2, -2);
  let cursor = -width / 2;
  for (const glyph of glyphs) {
    for (const stroke of glyph?.strokes ?? []) {
      for (let i = 1; i < stroke.length; i++) {
        const [fromX, fromY] = stroke[i - 1];
        const [toX, toY] = stroke[i];
        const from = place((cursor + fromX) * size, (fromY - 3) * size);
        const to = place((cursor + toX) * size, (toY - 3) * size);
        const reach = to.clone().sub(from).setLength(radius * 0.7);
        builder.rod(from.sub(reach), to.add(reach), radius, 6, color, glow);
      }
    }
    cursor += (glyph?.width ?? SPACE_WIDTH) + 2;
  }
}

export function fishMarket(): BufferGeometry {
  const builder = new ShapeBuilder();
  builder.box([46, 6.4, 15], PALETTE.lime, { at: [0, 2.2, 0] });
  builder.box([46.2, 1, 15.2], 0x1f6f77, { at: [0, 0.6, 0] });
  for (let i = 0; i < 5; i++) {
    builder.roof(9.2, 1.7, 15.6, i % 2 === 0 ? 0x3c5a60 : 0x344f55, { at: [-18.4 + i * 9.2, 5.4, 0] });
    builder.box([5.4, 3.6, 15.3], i === 1 || i === 3 ? 0xffc27a : 0x22383d, {
      at: [-18.4 + i * 9.2, 1.9, 0],
      glow: i === 1 || i === 3 ? 1.1 : 0,
    });
  }
  for (const x of [-16, -8, 0, 8, 16]) builder.box([0.3, 3.4, 0.3], PALETTE.graniteDark, { at: [x, 7.2, 5.4] });
  builder.box([36, 0.3, 0.3], PALETTE.graniteDark, { at: [0, 7.4, 5.4] });
  addNeonText(builder, 'LONXA', {
    size: 1.12,
    color: 0x7df3e1,
    glow: 2.4,
    radius: 0.34,
    place: (x, y) => new Vector3(x, 9.3 + y * 0.72, 5.4 - y * 0.62),
  });
  return builder.build();
}

export function dockCrane(): BufferGeometry {
  const builder = new ShapeBuilder();
  const yellow = 0xc78a1e;
  for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
    builder.rod(new Vector3(x, -1, z), new Vector3(x * 0.6, 9, z * 0.6), 0.24, 5, yellow);
  }
  builder.box([3.6, 1.1, 3.6], yellow, { at: [0, 9.4, 0] });
  builder.box([2.4, 2.4, 2.6], PALETTE.lime, { at: [-0.4, 11.1, 0] });
  builder.box([0.2, 1.1, 2], 0xffd28a, { at: [0.85, 11.3, 0], glow: 1.3 });
  builder.rod(new Vector3(0.8, 10.4, -0.7), new Vector3(15, 19, 0), 0.2, 5, yellow);
  builder.rod(new Vector3(0.8, 10.4, 0.7), new Vector3(15, 19, 0), 0.2, 5, yellow);
  builder.rod(new Vector3(-1.4, 12.2, 0), new Vector3(15, 19, 0), 0.07, 4, PALETTE.graniteDark);
  builder.rod(new Vector3(15, 19, 0), new Vector3(15, 8, 0), 0.06, 4, PALETTE.graniteDark);
  builder.box([0.8, 0.8, 0.8], PALETTE.graniteDark, { at: [15, 7.8, 0] });
  builder.sphere(0.3, PALETTE.port, { at: [15, 19.4, 0], glow: 4 });
  return builder.build();
}

export function musselRaft(): BufferGeometry {
  const builder = new ShapeBuilder();
  for (const z of [-5.4, 0, 5.4]) builder.box([15, 0.75, 1.5], 0x3c3f38, { at: [0, 0.2, z] });
  for (let i = 0; i < 13; i++) builder.box([0.24, 0.24, 14.4], 0x7d6a4d, { at: [-7 + i * 1.17, 0.75, 0] });
  for (const z of [-3.6, 3.6]) builder.box([15, 0.2, 0.24], 0x6b5a41, { at: [0, 0.95, z] });
  builder.box([2, 1.7, 1.9], PALETTE.lime, { at: [3.6, 1.7, 0] });
  builder.box([2.2, 0.18, 2.1], PALETTE.tile, { at: [3.6, 2.6, 0] });
  builder.rod(new Vector3(-5.6, 0.8, 0), new Vector3(-5.6, 3.4, 0), 0.07, 4, PALETTE.lime);
  builder.sphere(0.3, PALETTE.maize, { at: [-5.6, 3.6, 0], glow: 4 });
  return builder.build();
}

export function fishingBoat(hull: number, trim: number): BufferGeometry {
  const builder = new ShapeBuilder();
  builder.box([7.4, 1.5, 3], hull, { at: [-0.4, 0.5, 0] });
  builder.cone(1.52, 3.2, 4, hull, { at: [4.7, 0.5, 0], turn: [0, 0, -Math.PI / 2], scale: [1, 1, 1.38] });
  builder.box([7.6, 0.2, 3.14], trim, { at: [-0.4, 1.28, 0] });
  builder.box([6.6, 0.16, 2.4], 0x8d7450, { at: [-0.4, 1.36, 0] });
  builder.box([2.5, 1.9, 2.1], PALETTE.lime, { at: [-1.7, 2.3, 0] });
  builder.box([2.56, 0.6, 1.7], 0xffcf8a, { at: [-1.7, 2.6, 0], glow: 1.4 });
  builder.box([2.9, 0.18, 2.4], trim, { at: [-1.7, 3.3, 0] });
  builder.rod(new Vector3(-0.8, 3.2, 0), new Vector3(-0.8, 6.4, 0), 0.08, 4, PALETTE.lime);
  builder.sphere(0.2, 0xffffff, { at: [-0.8, 6.5, 0], glow: 3 });
  builder.sphere(0.2, PALETTE.port, { at: [2.6, 1.7, -1.4], glow: 3.5 });
  builder.sphere(0.2, PALETTE.starboard, { at: [2.6, 1.7, 1.4], glow: 3.5 });
  return builder.build();
}

export function portBuoy(): BufferGeometry {
  return new ShapeBuilder()
    .cylinder(1.25, 1.4, 1.1, 10, PALETTE.port, { at: [0, 0.5, 0], glow: 0.25 })
    .cylinder(0.62, 0.62, 1.5, 10, PALETTE.port, { at: [0, 1.8, 0], glow: 0.35 })
    .cylinder(0.65, 0.65, 0.3, 10, PALETTE.lime, { at: [0, 1.7, 0] })
    .sphere(0.3, PALETTE.port, { at: [0, 2.8, 0], glow: 4.5 })
    .build();
}

export function starboardBuoy(): BufferGeometry {
  return new ShapeBuilder()
    .cylinder(1.25, 1.4, 1.1, 10, PALETTE.starboard, { at: [0, 0.5, 0], glow: 0.18 })
    .cone(0.95, 1.9, 10, PALETTE.starboard, { at: [0, 2, 0], glow: 0.25 })
    .sphere(0.3, PALETTE.starboard, { at: [0, 3.1, 0], glow: 3.6 })
    .build();
}

export function lampPost(): BufferGeometry {
  const builder = new ShapeBuilder();
  builder.cylinder(0.1, 0.17, 9.2, 6, PALETTE.graniteDark, { at: [0, 3.6, 0] });
  builder.rod(new Vector3(0, 8.1, 0), new Vector3(2.9, 8.5, 0), 0.08, 5, PALETTE.graniteDark);
  builder.box([1.3, 0.16, 0.5], PALETTE.graniteDark, { at: [3.1, 8.55, 0] });
  builder.box([1.1, 0.1, 0.38], 0xffe0b0, { at: [3.1, 8.43, 0], glow: 4 });
  return builder.build();
}

export function crateStack(): BufferGeometry {
  const builder = new ShapeBuilder();
  const blue = 0x2b7fa0;
  builder.box([2, 0.9, 1.4], blue, { at: [0, 0.45, 0] });
  builder.box([2, 0.9, 1.4], 0xd8742c, { at: [0.2, 1.35, 0.1], turn: [0, 0.2, 0] });
  builder.box([2, 0.9, 1.4], blue, { at: [2.3, 0.45, 0.2], turn: [0, -0.15, 0] });
  builder.box([1.8, 0.1, 1.2], PALETTE.lime, { at: [2.3, 0.92, 0.2], turn: [0, -0.15, 0] });
  return builder.build();
}

export function seaContainer(paint: number): BufferGeometry {
  const builder = new ShapeBuilder();
  const stack = (height: number, x: number, z: number, turn: number, color: number): void => {
    builder.box([6.4, 2.5, 2.5], color, { at: [x, height + 1.25, z], turn: [0, turn, 0] });
    const along = Math.cos(turn);
    const across = -Math.sin(turn);
    for (let rib = -3; rib <= 3; rib++) {
      builder.box([0.12, 2.56, 2.6], PALETTE.graniteDark, {
        at: [x + rib * 0.95 * along, height + 1.25, z + rib * 0.95 * across],
        turn: [0, turn, 0],
      });
    }
  };
  stack(0, 0, 0, 0, paint);
  stack(0, 0.3, 3, 0.04, 0x9b3f2f);
  stack(2.5, 0.2, 1.4, 0.12, 0xc9b27a);
  return builder.build();
}

export function dryingNets(): BufferGeometry {
  const builder = new ShapeBuilder();
  for (const x of [-3, 0, 3]) builder.box([0.14, 2, 0.14], PALETTE.wood, { at: [x, 1, 0] });
  builder.box([6.4, 0.1, 0.1], PALETTE.wood, { at: [0, 1.95, 0] });
  for (let i = 0; i < 11; i++) {
    builder.box([0.06, 0.06, 2.6], 0x2f8b84, { at: [-3 + i * 0.6, 1.05, 0.95], turn: [0.75, 0, 0] });
  }
  for (let i = 0; i < 5; i++) {
    builder.box([6, 0.05, 0.05], 0x2f8b84, { at: [0, 1.85 - i * 0.42, 0.15 + i * 0.44] });
    builder.sphere(0.17, PALETTE.ember, { at: [-2.6 + i * 1.3, 0.2, 2], glow: 0.3 });
  }
  return builder.build();
}
