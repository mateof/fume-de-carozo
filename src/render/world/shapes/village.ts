import { type BufferGeometry, Color } from 'three';
import { PALETTE } from '../../core/palette';
import { ShapeBuilder } from '../../core/ShapeBuilder';

const WINDOW_WARM = 0xffbe6a;
const WINDOW_COLD = 0xa8ddd2;

function addTileRows(
  builder: ShapeBuilder,
  width: number,
  height: number,
  length: number,
  base: number,
  color: number,
): void {
  const slope = Math.atan2(height, width / 2);
  const lighter = new Color(color).lerp(new Color(PALETTE.sodium), 0.28).getHex();
  for (const side of [-1, 1]) {
    for (let row = 0; row < 5; row++) {
      const share = (row + 0.6) / 5.2;
      builder.box([length + 0.1, 0.09, 0.22], lighter, {
        at: [0, base + height * (1 - share) + 0.05, (side * share * width) / 2],
        turn: [side * slope, 0, 0],
      });
    }
  }
  builder.box([length + 0.2, 0.2, 0.34], lighter, { at: [0, base + height, 0] });
}

export function granary(): BufferGeometry {
  const builder = new ShapeBuilder();
  for (const x of [-2.6, 0, 2.6]) {
    for (const z of [-0.85, 0.85]) {
      builder.cylinder(0.2, 0.32, 1.7, 6, PALETTE.granite, { at: [x, 0.85, z] });
      builder.cylinder(0.55, 0.55, 0.16, 8, PALETTE.granite, { at: [x, 1.76, z] });
    }
  }
  builder.box([7, 0.26, 2.5], PALETTE.granite, { at: [0, 1.95, 0] });
  builder.box([6.4, 1.75, 2.05], PALETTE.wood, { at: [0, 2.9, 0] });
  for (let i = 0; i < 9; i++) {
    builder.box([0.1, 1.6, 2.14], 0x4b2c1b, { at: [-2.9 + i * 0.725, 2.9, 0] });
  }
  for (const x of [-3.35, 3.35]) builder.box([0.32, 1.95, 2.35], PALETTE.granite, { at: [x, 2.95, 0] });
  builder.roof(3.1, 1.25, 7.5, PALETTE.tile, { at: [0, 3.85, 0], turn: [0, Math.PI / 2, 0] });
  addTileRows(builder, 3.1, 1.25, 7.5, 3.85, PALETTE.tile);
  builder.cone(0.18, 0.9, 4, PALETTE.granite, { at: [-3.4, 5.45, 0] });
  builder.box([0.14, 0.95, 0.14], PALETTE.granite, { at: [3.4, 5.5, 0] });
  builder.box([0.14, 0.14, 0.55], PALETTE.granite, { at: [3.4, 5.65, 0] });
  return builder.build();
}

export function house(storeys: number, wall: number, roof: number): BufferGeometry {
  const builder = new ShapeBuilder();
  const height = storeys * 2.7;
  builder.box([8, height + 1.5, 7], wall, { at: [0, height / 2 - 0.75, 0] });
  builder.roof(8.2, 2.1, 9, roof, { at: [0, height, 0], turn: [0, Math.PI / 2, 0] });
  addTileRows(builder, 8.2, 2.1, 9, height, roof);
  builder.box([0.8, 1.7, 0.8], PALETTE.granite, { at: [-2.4, height + 1.8, 1.4] });
  builder.box([1.1, 0.12, 0.9], WINDOW_WARM, {
    at: [1.7, height + 1.12, 2],
    turn: [Math.atan2(2.1, 4.1), 0, 0],
    glow: 1.3,
  });
  for (let storey = 0; storey < storeys; storey++) {
    const y = storey * 2.7 + 1.45;
    for (let i = 0; i < 3; i++) {
      const x = -2.6 + i * 2.6;
      const lit = (storey * 3 + i * 2) % 5 < 2;
      const color = lit ? WINDOW_WARM : 0x24383d;
      builder.box([1.15, 1.25, 7.14], color, { at: [x, y, 0], glow: lit ? 1.5 : 0 });
    }
    const sideLit = storey % 2 === 0;
    builder.box([8.14, 1.25, 1.3], sideLit ? WINDOW_COLD : 0x24383d, {
      at: [0, y, storey % 2 === 0 ? 1.5 : -1.5],
      glow: sideLit ? 0.9 : 0,
    });
  }
  if (storeys > 1) {
    builder.box([6.6, 2.3, 0.9], PALETTE.lime, { at: [0, height - 1.5, 3.7] });
    for (let i = 0; i < 6; i++) {
      builder.box([0.86, 1.7, 0.95], WINDOW_WARM, { at: [-2.65 + i * 1.06, height - 1.45, 3.75], glow: i % 3 === 1 ? 0.35 : 1.1 });
    }
  }
  return builder.build();
}

export function lighthouse(): BufferGeometry {
  const builder = new ShapeBuilder();
  builder.cylinder(8.5, 9.5, 2.4, 8, PALETTE.granite, { at: [0, 0.4, 0] });
  builder.box([7, 7, 7], PALETTE.granite, { at: [0, 5, 0] });
  builder.box([6, 7, 6], PALETTE.lime, { at: [0, 12, 0] });
  for (let i = 0; i < 4; i++) {
    builder.box([6.16, 0.5, 6.16], PALETTE.port, { at: [0, 9.6 + i * 1.7, 0], glow: 0.12 });
  }
  builder.box([7.4, 0.5, 7.4], PALETTE.granite, { at: [0, 15.7, 0] });
  builder.cylinder(1.9, 1.9, 2.4, 8, 0xfff0c4, { at: [0, 17.1, 0], glow: 3.4 });
  builder.cone(2.5, 1.7, 8, PALETTE.port, { at: [0, 19.1, 0] });
  builder.sphere(0.35, PALETTE.maize, { at: [0, 20.2, 0], glow: 1 });
  builder.box([7, 3.4, 5], PALETTE.lime, { at: [8.5, 1.9, 0] });
  builder.roof(5.4, 1.6, 7.6, PALETTE.tile, { at: [8.5, 3.6, 0], turn: [0, Math.PI / 2, 0] });
  builder.box([1.2, 1.2, 5.12], WINDOW_WARM, { at: [8, 2.2, 0], glow: 1.5 });
  return builder.build();
}
