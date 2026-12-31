import { type BufferGeometry, Color, Vector3 } from 'three';
import { PALETTE } from '../../core/palette';
import { ShapeBuilder } from '../../core/ShapeBuilder';

const IRON = 0x2f3d44;
const RUST = 0x8a4a2c;
const LIT = 0xffc27a;
const GLASS = 0x22343b;

export const TIN_HOUSE = { width: 10, depth: 9 };
export const TRANSPORTER = { height: 17, reach: 20 };

export interface TinHouseLook {
  storeys: number;
  wall: number;
  trim: number;
  accent: number;
  roof: number;
}

export function tinHouse({ storeys, wall, trim, accent, roof }: TinHouseLook): BufferGeometry {
  const builder = new ShapeBuilder();
  const { width, depth } = TIN_HOUSE;
  const height = storeys * 3;
  const front = depth / 2;
  const fadedRoof = new Color(roof).lerp(new Color(PALETTE.ink), 0.3).getHex();
  for (let storey = 0; storey < storeys; storey++) {
    builder.box([width, storey === 0 ? 4 : 3, depth], storey % 2 === 0 ? wall : accent, { at: [0, storey === 0 ? 1 : storey * 3 + 1.5, 0] });
  }
  for (let i = 0; i <= 12; i++) {
    const x = -width / 2 + (i * width) / 12;
    for (const side of [-1, 1]) builder.box([0.14, height, 0.12], i % 2 === 0 ? trim : wall, { at: [x, height / 2, side * front] });
  }
  builder.box([width + 0.7, 0.35, depth + 0.7], trim, { at: [0, height + 0.1, 0] });
  for (let i = 0; i < 10; i++) {
    builder.box([0.94, i % 2 === 0 ? 0.3 : 0.18, depth - 0.2], i % 2 === 0 ? roof : fadedRoof, { at: [-4.23 + i * 0.94, height + 0.45, 0], turn: [0.07, 0, 0] });
  }
  for (let storey = 0; storey < storeys; storey++) {
    for (let i = 0; i < 3; i++) {
      const x = -3.2 + i * 3.2;
      const y = storey * 3 + 1.6;
      const door = storey === 0 && i === 1;
      const lit = (storey * 2 + i) % 3 === 0;
      builder.box([1.3, door ? 2.5 : 1.6, 0.24], door ? accent : lit ? LIT : GLASS, { at: [x, door ? 1.25 : y, front], glow: lit && !door ? 1.3 : 0 });
      if (door) continue;
      for (const side of [-1, 1]) builder.box([0.55, 1.7, 0.2], trim, { at: [x + side * 0.98, y, front + 0.1] });
    }
  }
  if (storeys > 1) {
    builder.box([7.4, 0.2, 1.4], RUST, { at: [0, 3.05, front + 0.7] });
    builder.box([7.4, 0.12, 0.1], trim, { at: [0, 4.05, front + 1.35] });
    for (let i = 0; i < 9; i++) builder.box([0.08, 1, 0.08], trim, { at: [-3.6 + i * 0.9, 3.55, front + 1.35] });
    for (let i = 0; i < 4; i++) {
      builder.box([0.6, 0.8, 0.06], [PALETTE.foam, PALETTE.maize, 0x4f9fc4, 0xd0563a][i], { at: [-2.6 + i * 0.85, 5, front + 1.1] });
    }
  }
  builder.cylinder(0.75, 0.75, 1.4, 9, RUST, { at: [2.8, height + 1.2, -2] });
  builder.box([0.3, 1.7, 0.3], IRON, { at: [-3, height + 0.9, -1.6] });
  return builder.build();
}

function addLattice(builder: ShapeBuilder, from: Vector3, to: Vector3, width: number, panels: number, across: Vector3): void {
  const lower = across.clone().multiplyScalar(-width / 2);
  const upper = across.clone().multiplyScalar(width / 2);
  builder.rod(from.clone().add(lower), to.clone().add(lower), 0.22, 4, IRON);
  builder.rod(from.clone().add(upper), to.clone().add(upper), 0.22, 4, IRON);
  for (let i = 0; i < panels; i++) {
    const start = from.clone().lerp(to, i / panels);
    const end = from.clone().lerp(to, (i + 1) / panels);
    const rising = i % 2 === 0;
    builder.rod(start.add(rising ? lower : upper), end.add(rising ? upper : lower), 0.12, 4, IRON);
  }
}

export function transporterBridge(): BufferGeometry {
  const builder = new ShapeBuilder();
  const { height, reach } = TRANSPORTER;
  const up = new Vector3(0, 1, 0);
  const ahead = new Vector3(1, 0, 0);
  for (const side of [-1, 1]) {
    for (const z of [reach - 1.6, reach + 1.6]) {
      addLattice(builder, new Vector3(0, -1, side * z), new Vector3(0, height + 4, side * z), 3, 6, ahead);
    }
    builder.box([5, 1.2, 5], 0x6d6257, { at: [0, 0.1, side * reach] });
    builder.box([3.6, 0.4, 4], IRON, { at: [0, height + 4, side * reach] });
    builder.sphere(0.34, PALETTE.port, { at: [0, height + 4.8, side * reach], glow: 4 });
  }
  for (const x of [-1.4, 1.4]) {
    addLattice(builder, new Vector3(x, height + 1.3, -reach), new Vector3(x, height + 1.3, reach), 2.4, 10, up);
  }
  for (let i = -4; i <= 4; i++) builder.box([0.24, 0.24, 0.24], LIT, { at: [1.6, height, i * 4.4], glow: 3 });
  return builder.build();
}

export function hangingPlatform(): BufferGeometry {
  const builder = new ShapeBuilder();
  const { height } = TRANSPORTER;
  builder.box([3.8, 0.4, 3.4], 0x7a4a2c, { at: [0, 0.4, 0] });
  for (const side of [-1, 1]) {
    builder.box([3.8, 1, 0.14], PALETTE.maize, { at: [0, 1.2, side * 1.7], glow: 0.7 });
    for (let i = 0; i < 6; i++) {
      const bright = i % 2 === 0;
      builder.box([0.16, 0.62, 0.56], bright ? PALETTE.maize : 0x14191b, { at: [side * 1.94, 0.5, -1.4 + i * 0.56], glow: bright ? 1.1 : 0 });
    }
    for (const x of [-1.8, 1.8]) builder.rod(new Vector3(x, 0.4, side * 1.6), new Vector3(x * 0.6, height, side * 1.2), 0.06, 4, 0xaab4b4);
  }
  builder.box([1.5, 1.9, 1.7], 0xb5482f, { at: [-0.8, 1.5, 0] });
  builder.box([1.54, 0.7, 1.2], LIT, { at: [-0.8, 1.9, 0], glow: 1.5 });
  builder.box([1.8, 0.18, 2], IRON, { at: [-0.8, 2.55, 0] });
  builder.cylinder(0.22, 0.26, 0.34, 8, PALETTE.sodium, { at: [-0.8, 2.85, 0], glow: 5 });
  builder.box([3.4, 0.6, 3.2], IRON, { at: [0, height, 0] });
  return builder.build();
}

export function ironBridge(span: number): BufferGeometry {
  const builder = new ShapeBuilder();
  const up = new Vector3(0, 1, 0);
  builder.box([7, 0.6, span], 0x4a4f50, { at: [0, 5, 0] });
  for (const x of [-3.6, 3.6]) {
    addLattice(builder, new Vector3(x, 7.4, -span / 2), new Vector3(x, 7.4, span / 2), 4.4, 14, up);
    for (const end of [-1, 1]) {
      builder.rod(new Vector3(x, 9.6, end * 15), new Vector3(x, 15, end * 8), 0.24, 4, IRON);
      builder.rod(new Vector3(x, 15, end * 8), new Vector3(x, 15, 0), 0.24, 4, IRON);
    }
  }
  for (const z of [-span / 3, 0, span / 3]) builder.box([8, 9, 2.6], 0x6d6257, { at: [0, 0.4, z] });
  for (const z of [-8, 8]) builder.rod(new Vector3(-3.6, 15, z), new Vector3(3.6, 15, z), 0.2, 4, IRON);
  return builder.build();
}

export function barge(hull: number, load: number): BufferGeometry {
  const builder = new ShapeBuilder();
  builder.slab([[-11, -2.6], [8, -2.6], [11, 0], [8, 2.6], [-11, 2.6]], 1.7, hull, { at: [0, -0.4, 0] });
  builder.box([19, 0.24, 5.5], PALETTE.foam, { at: [-1.5, 1.2, 0] });
  for (let i = 0; i < 3; i++) builder.box([3.4, 1, 3.8], i === 1 ? RUST : load, { at: [-2.4 + i * 3.8, 1.7, 0] });
  builder.box([3, 2.4, 3.4], 0xd8cdb4, { at: [-8.4, 2.4, 0] });
  builder.box([3.06, 0.7, 2.6], LIT, { at: [-8.4, 2.9, 0], glow: 1.4 });
  builder.box([3.5, 0.2, 3.9], hull, { at: [-8.4, 3.7, 0] });
  builder.cylinder(0.3, 0.34, 1.5, 8, IRON, { at: [-9.2, 4.5, 0] });
  return builder.build();
}
