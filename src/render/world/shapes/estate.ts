import { type BufferGeometry, TorusGeometry, Vector3 } from 'three';
import { PALETTE } from '../../core/palette';
import { ShapeBuilder } from '../../core/ShapeBuilder';
import { addNeonText } from './harbour';

const LIT = 0xffc27a;
const COLD_LIGHT = 0xdff3ff;
const RUBBER = 0x14191b;
const STEEL = 0x7f9296;

export interface WarehouseLook {
  length: number;
  width: number;
  height: number;
  wall: number;
  trim: number;
  doors: number;
}

export function warehouse({ length, width, height, wall, trim, doors }: WarehouseLook): BufferGeometry {
  const builder = new ShapeBuilder();
  builder.box([length, height + 1, width], wall, { at: [0, height / 2 - 0.5, 0] });
  builder.box([length + 0.3, 0.7, width + 0.3], trim, { at: [0, height - 0.2, 0] });
  const bays = Math.max(2, Math.round(length / 8));
  const bay = length / bays;
  for (let i = 0; i < bays; i++) {
    const x = -length / 2 + (i + 0.5) * bay;
    builder.roof(bay, 1.5, width, i % 2 === 0 ? 0x4c5f66 : 0x43555c, { at: [x, height + 0.1, 0] });
    builder.box([0.5, 0.1, width * 0.72], COLD_LIGHT, { at: [x - bay * 0.24, height + 0.98, 0], turn: [0, 0, 0.55], glow: i % 3 === 1 ? 1.5 : 0.35 });
  }
  const gap = length / doors;
  for (let i = 0; i < doors; i++) {
    const x = -length / 2 + (i + 0.5) * gap;
    const open = i % 3 !== 2;
    for (const side of [-1, 1]) {
      builder.box([3.4, 3.4, 0.3], open ? LIT : STEEL, { at: [x, 2.3, side * (width / 2 + 0.06)], glow: open ? 1.2 : 0 });
      builder.box([4.1, 0.35, 0.8], trim, { at: [x, 4.2, side * (width / 2 + 0.3)] });
      builder.box([0.8, 0.16, 0.5], COLD_LIGHT, { at: [x, 4.7, side * (width / 2 + 0.35)], glow: 2.6 });
      for (const edge of [-1, 1]) {
        builder.box([0.3, 1, 0.5], PALETTE.maize, { at: [x + edge * 1.95, 0.5, side * (width / 2 + 0.25)], glow: 0.35 });
      }
    }
  }
  return builder.build();
}

export function reversingTruck(): BufferGeometry {
  const builder = new ShapeBuilder();
  builder.box([8, 2.7, 2.5], 0xd9e0dc, { at: [2.6, 2.35, 0] });
  builder.box([8.04, 0.4, 2.54], 0x2b7fa0, { at: [2.6, 1.5, 0] });
  builder.box([8.2, 0.3, 2.2], RUBBER, { at: [2.8, 0.85, 0] });
  builder.box([2.1, 2.2, 2.4], 0x2b7fa0, { at: [8, 1.85, 0] });
  builder.box([0.9, 0.9, 2.44], 0x18272d, { at: [8.5, 2.35, 0] });
  builder.box([0.12, 0.35, 0.5], 0xfff2cf, { at: [9.08, 1.1, 0.8], glow: 2.4 });
  builder.box([0.12, 0.35, 0.5], 0xfff2cf, { at: [9.08, 1.1, -0.8], glow: 2.4 });
  for (const x of [-0.4, 0.8, 5.6, 8]) {
    for (const z of [-1.05, 1.05]) builder.cylinder(0.52, 0.52, 0.4, 10, RUBBER, { at: [x, 0.52, z], turn: [Math.PI / 2, 0, 0] });
  }
  for (let i = 0; i < 6; i++) {
    const bright = i % 2 === 0;
    builder.box([0.12, 0.5, 0.42], bright ? PALETTE.foam : PALETTE.port, { at: [-1.46, 1.02, -1.05 + i * 0.42], glow: bright ? 0.9 : 0.8 });
    for (const side of [-1, 1]) {
      builder.box([0.7, 0.3, 0.08], bright ? PALETTE.maize : RUBBER, { at: [-1 + i * 1.4, 1.05, side * 1.29], glow: bright ? 1.1 : 0 });
    }
  }
  for (const z of [-0.95, 0.95]) {
    builder.box([0.14, 0.34, 0.34], 0xffffff, { at: [-1.48, 1.62, z], glow: 4 });
    builder.box([0.14, 0.3, 0.3], PALETTE.port, { at: [-1.48, 3.4, z], glow: 3 });
    builder.cylinder(0.2, 0.24, 0.3, 8, PALETTE.sodium, { at: [-1.1, 3.85, z], glow: 5 });
  }
  return builder.build();
}

export function tyreStack(): BufferGeometry {
  const builder = new ShapeBuilder();
  for (const [x, z] of [[-0.62, -0.6], [0.62, -0.6], [0, 0.55]]) {
    for (let level = 0; level < 3; level++) {
      const painted = level !== 1;
      builder.add(new TorusGeometry(0.42, 0.2, 6, 12), painted ? PALETTE.foam : RUBBER, {
        at: [x, 0.22 + level * 0.38, z],
        turn: [Math.PI / 2, 0, 0],
        glow: painted ? 0.75 : 0,
      });
    }
  }
  builder.cylinder(1.36, 1.36, 0.08, 16, PALETTE.maize, { at: [0, 0.05, 0], glow: 1.1 });
  return builder.build();
}

export function tyreWall(): BufferGeometry {
  const builder = new ShapeBuilder();
  for (let i = 0; i < 6; i++) {
    const painted = i % 2 === 0;
    builder.cylinder(0.48, 0.48, 1.05, 9, painted ? 0xc94436 : 0xdfe4dc, { at: [(i - 2.5) * 1, 0.5, 0] });
    builder.cylinder(0.24, 0.24, 1.08, 7, RUBBER, { at: [(i - 2.5) * 1, 0.52, 0] });
  }
  return builder.build();
}

export function floodlight(): BufferGeometry {
  const builder = new ShapeBuilder();
  builder.cylinder(0.2, 0.36, 15, 7, STEEL, { at: [0, 6.5, 0] });
  builder.box([0.5, 2.2, 4.4], 0x2a383d, { at: [0.2, 14.4, 0], turn: [0, 0, 0.35] });
  for (const y of [-0.55, 0.55]) {
    for (let i = 0; i < 4; i++) {
      builder.box([0.12, 0.8, 0.84], COLD_LIGHT, { at: [0.52 - y * 0.35, 14.35 + y, -1.6 + i * 1.06], turn: [0, 0, 0.35], glow: 4.5 });
    }
  }
  return builder.build();
}

export function grandstand(): BufferGeometry {
  const builder = new ShapeBuilder();
  const seats = [0xc94436, 0xe0e4da, 0x2b7fa0];
  for (let row = 0; row < 5; row++) {
    builder.box([22, 0.7 + row * 0.7, 1.2], 0x5a6a6e, { at: [0, (0.7 + row * 0.7) / 2, -row * 1.2] });
    for (let i = 0; i < 14; i++) {
      if ((i * 7 + row * 3) % 5 === 0) continue;
      builder.box([0.9, 0.5, 0.6], seats[(i + row * 2) % 3], { at: [-10 + i * 1.54, 0.95 + row * 0.7, -row * 1.2], glow: 0.12 });
    }
  }
  for (const x of [-10.6, 0, 10.6]) builder.rod(new Vector3(x, 0, -5.8), new Vector3(x, 7.4, -5.8), 0.16, 6, STEEL);
  builder.box([22.6, 0.25, 7], 0x2b7fa0, { at: [0, 7.2, -2.8], turn: [0.12, 0, 0] });
  builder.box([20, 0.14, 0.3], COLD_LIGHT, { at: [0, 6.6, 0.3], glow: 2.6 });
  return builder.build();
}

export function metalRings(): BufferGeometry {
  const builder = new ShapeBuilder();
  builder.cylinder(10.6, 11, 1.1, 28, PALETTE.granite, { at: [0, 0.35, 0] });
  builder.cylinder(9.9, 9.9, 0.3, 28, 0x2c6a48, { at: [0, 0.95, 0] });
  builder.cylinder(3.4, 3.8, 1, 14, PALETTE.graniteDark, { at: [0, 1.4, 0] });
  const metals: [number, number, number][] = [[0xd9824a, 4.1, 0], [0xc8d6dc, 3.1, 1.05], [0x77868f, 2.15, 2.1]];
  for (const [color, radius, turn] of metals) {
    builder.add(new TorusGeometry(radius, 0.34, 8, 34), color, { at: [0, 5.9, 0], turn: [0.25, turn, 0], glow: 0.55 });
  }
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    builder.box([0.7, 0.5, 0.7], COLD_LIGHT, { at: [Math.cos(angle) * 6, 1.2, Math.sin(angle) * 6], glow: 2.2 });
  }
  for (let i = 0; i < 18; i++) {
    const angle = (i * Math.PI) / 9;
    builder.box([0.4, 0.5, 2.2], i % 2 === 0 ? PALETTE.maize : RUBBER, {
      at: [Math.cos(angle) * 10.9, 0.95, Math.sin(angle) * 10.9],
      turn: [0, -angle, 0],
      glow: i % 2 === 0 ? 0.9 : 0,
    });
  }
  return builder.build();
}

export function streetSignWidth(name: string): number {
  return name.length * 1.02 + 1.2;
}

export function streetSign(name: string): BufferGeometry {
  const builder = new ShapeBuilder();
  const width = streetSignWidth(name);
  for (const z of [-1, 1]) builder.box([0.16, 3.6, 0.16], STEEL, { at: [0.12, 1.6, z * (width / 2 - 0.4)] });
  builder.box([0.2, 1.8, width], 0x14507a, { at: [0, 3.9, 0], glow: 0.35 });
  builder.box([0.16, 2, width + 0.2], PALETTE.foam, { at: [0.06, 3.9, 0], glow: 0.35 });
  addNeonText(builder, name, {
    size: 0.17,
    color: PALETTE.foam,
    glow: 1.6,
    radius: 0.075,
    place: (x, y) => new Vector3(-0.16, 3.9 + y, x),
  });
  return builder.build();
}

export function roofSign(text: string, size: number, color: number): BufferGeometry {
  const builder = new ShapeBuilder();
  addNeonText(builder, text, {
    size,
    color,
    glow: 2.4,
    radius: size * 0.3,
    place: (x, y) => new Vector3(x, y * 0.8, -y * 0.6),
  });
  return builder.build();
}

export function dockSide(length: number): BufferGeometry {
  const builder = new ShapeBuilder();
  builder.box([length, 2.4, 3.4], 0x5a6a6e, { at: [0, 0.5, 0] });
  const stripes = Math.floor(length / 1.4);
  for (let i = 0; i < stripes; i++) {
    const bright = i % 2 === 0;
    for (const z of [-1.72, 1.72]) {
      builder.box([1.4, 0.42, 0.1], bright ? PALETTE.maize : RUBBER, { at: [-length / 2 + (i + 0.5) * 1.4, 1.45, z], glow: bright ? 0.8 : 0 });
    }
  }
  return builder.build();
}

export function pylon(): BufferGeometry {
  const builder = new ShapeBuilder();
  const height = 20;
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    builder.rod(new Vector3(x * 2, -0.5, z * 2), new Vector3(x * 0.4, height, z * 0.4), 0.14, 4, STEEL);
  }
  for (let level = 0; level < 5; level++) {
    const y = level * 3.8 + 1;
    const reach = 2 - (y / height) * 1.6;
    for (const z of [-1, 1]) {
      builder.rod(new Vector3(-reach, y, z * reach), new Vector3(reach * 0.8, y + 3.4, z * reach * 0.8), 0.07, 4, STEEL);
      builder.rod(new Vector3(z * reach, y, -reach), new Vector3(z * reach * 0.8, y + 3.4, reach * 0.8), 0.07, 4, STEEL);
    }
  }
  for (const y of [13.5, 16.5, 19.2]) builder.rod(new Vector3(-4.2, y, 0), new Vector3(4.2, y, 0), 0.12, 4, STEEL);
  builder.sphere(0.3, PALETTE.port, { at: [0, height + 0.4, 0], glow: 4 });
  return builder.build();
}
