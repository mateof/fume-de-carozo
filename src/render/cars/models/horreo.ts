import { ShapeBuilder } from '../../core/ShapeBuilder';
import { GLASS, WOOD_DARK } from './materials';
import { addDriver, addHeadlights, addNumber, addStripes } from './modelParts';
import { mirrored, SIDES, type VehicleBuilder } from './vehicleModel';

const STONE = 0x9aa6a2;
const STONE_LIGHT = 0xc6cec6;
const TILE = 0xa85236;
const TILE_DARK = 0x7f3a28;
const EAVE = 1.3;
const RIDGE = 1.98;
const ROOF_HALF_WIDTH = 0.98;
const ROOF_LENGTH = 3.7;
const SLOPE = Math.atan2(RIDGE - EAVE, ROOF_HALF_WIDTH);
const HATCH_X = -1.02;

function roofHeight(_x: number, z: number): number {
  return RIDGE - (Math.abs(z) / ROOF_HALF_WIDTH) * (RIDGE - EAVE);
}

export const horreo: VehicleBuilder = ({ car, driver }) => {
  const builder = new ShapeBuilder();
  builder.box([4.1, 0.22, 2.06], STONE_LIGHT, { at: [0, 0.5, 0] });
  for (const x of [-1.86, 1.86]) builder.box([0.3, 0.86, 1.72], STONE, { at: [x, 0.92, 0] });
  builder.box([3.5, 0.7, 1.5], WOOD_DARK, { at: [0, 0.94, 0] });
  const slats = 9;
  for (let i = 0; i < slats; i++) {
    const x = -1.52 + (i * 3.04) / (slats - 1);
    for (const side of SIDES) builder.box([0.2, 0.7, 0.1], car.paint, { at: [x, 0.95, side * 0.78] });
  }
  builder.box([0.08, 0.6, 0.72], car.paint, { at: [-2.04, 0.94, 0] });
  builder.box([0.1, 0.1, 0.1], car.stripePaint, { at: [-2.07, 0.94, 0.22] });
  addDriver(builder, driver, [HATCH_X, 2.26, 0]);
  addHeadlights(builder, [2.02, 0.76, 0.72], 0.16);

  const roof = new ShapeBuilder();
  roof.roof(ROOF_HALF_WIDTH * 2, RIDGE - EAVE, ROOF_LENGTH, TILE, { at: [0, EAVE, 0], turn: [0, Math.PI / 2, 0] });
  const rows = 9;
  for (let i = 0; i < rows; i++) {
    const x = -1.72 + (i * 3.44) / (rows - 1);
    for (const side of SIDES) {
      roof.box([0.13, 0.05, 1.1], TILE_DARK, {
        at: [x, (RIDGE + EAVE) / 2 + 0.03, side * (ROOF_HALF_WIDTH / 2)],
        turn: [side * SLOPE, 0, 0],
      });
    }
  }
  addStripes(roof, car, { from: -1.8, to: 1.8, halfWidth: 0.84, height: (x, z) => roofHeight(x, z) + 0.04 });
  for (const side of SIDES) {
    roof.box([ROOF_LENGTH + 0.1, 0.12, 0.16], car.paint, { at: [0, EAVE + 0.02, side * ROOF_HALF_WIDTH] });
  }
  roof.box([ROOF_LENGTH + 0.1, 0.12, 0.2], car.paint, { at: [0, RIDGE + 0.02, 0] });
  for (const end of SIDES) {
    for (const side of SIDES) {
      roof.box([0.16, 0.12, 1.2], STONE_LIGHT, {
        at: [end * (ROOF_LENGTH / 2 + 0.02), (RIDGE + EAVE) / 2 + 0.05, side * (ROOF_HALF_WIDTH / 2)],
        turn: [side * SLOPE, 0, 0],
      });
    }
  }
  roof.box([0.16, 0.62, 0.16], STONE_LIGHT, { at: [1.8, RIDGE + 0.32, 0] });
  roof.box([0.16, 0.16, 0.54], STONE_LIGHT, { at: [1.8, RIDGE + 0.4, 0] });
  roof.cylinder(0.02, 0.17, 0.6, 6, STONE_LIGHT, { at: [-1.8, RIDGE + 0.32, 0] });
  roof.box([0.76, 0.1, 0.84], WOOD_DARK, { at: [HATCH_X, RIDGE - 0.02, 0] });
  roof.box([0.1, 0.06, 0.8], GLASS, { at: [HATCH_X + 0.4, RIDGE + 0.1, 0] });
  roof.box([0.5, 0.12, 0.5], STONE_LIGHT, { at: [0.72, RIDGE + 0.06, 0] });
  addNumber(roof, car.number, [0.72, RIDGE + 0.14, 0]);
  const hinge = 1.84;
  return {
    body: builder.build(),
    parts: [
      {
        geometry: roof.build().translate(-hinge, -EAVE, 0),
        at: [hinge, EAVE, 0],
        pose: ({ turbo, time }) => ({ turn: [0, 0, -turbo * (0.055 + Math.sin(time * 26) * 0.018)] }),
      },
    ],
    running: [1.4, -1.4].flatMap((x) =>
      mirrored([x, 0.38, 0.94]).map((at) => ({
        shape: 'small' as const,
        at,
        size: [0.38, 0.38, 0.3] as [number, number, number],
        motion: 'roll' as const,
        steers: x > 0,
      })),
    ),
    tails: mirrored([-2.08, 0.86, 0.68]),
    exhaust: mirrored([-2.14, 1.2, 0.5]),
    smoke: mirrored([-1.4, 0, 0.94]),
  };
};
