import { Vector3 } from 'three';
import { type Outline, ShapeBuilder } from '../../core/ShapeBuilder';
import { IRON, STEEL, WOOD_LIGHT } from './materials';
import { addDriver, addHeadlights, addNumber, addStripes } from './modelParts';
import { mirrored, SIDES, type VehicleBuilder } from './vehicleModel';

const RIM = 1.12;
const TRAY: Outline = [[1.26, -0.42], [1.26, 0.42], [-0.72, 1.04], [-0.72, -1.04]];
const HOLLOW: Outline = [[1.1, -0.34], [1.1, 0.34], [-0.58, 0.88], [-0.58, -0.88]];

export const carretilla: VehicleBuilder = ({ car, driver }) => {
  const builder = new ShapeBuilder();
  for (const side of SIDES) {
    const front = new Vector3(1.9, 0.5, side * 0.2);
    const middle = new Vector3(-0.7, 0.62, side * 0.76);
    const grip = new Vector3(-1.72, 0.98, side * 0.76);
    builder.rod(front, middle, 0.07, 6, WOOD_LIGHT);
    builder.rod(middle, grip, 0.08, 6, WOOD_LIGHT);
    builder.rod(grip, new Vector3(-2.12, 1, side * 0.76), 0.11, 7, car.trim);
    builder.rod(new Vector3(-0.72, 0.64, side * 0.74), new Vector3(-0.92, 0.22, side * 0.74), 0.06, 5, IRON);
  }
  builder.box([0.7, 0.34, 0.6], IRON, { at: [-0.1, 0.48, 0] });
  builder.box([0.66, 0.1, 1.3], IRON, { at: [-1.24, 0.5, 0] });
  builder.box([0.16, 0.5, 0.12], IRON, { at: [1.62, 0.66, 0.26] });
  builder.box([0.16, 0.5, 0.12], IRON, { at: [1.62, 0.66, -0.26] });
  builder.box([0.5, 0.06, 0.5], car.trim, { at: [1.62, 1.08, 0] });
  addHeadlights(builder, [1.72, 0.94, 0.3], 0.15);
  addDriver(builder, driver, [-1.26, 1.5, 0]);

  const tray = new ShapeBuilder()
    .slab(TRAY, 0.5, car.paint, { at: [0, RIM - 0.5, 0] }, HOLLOW)
    .slab(HOLLOW, 0.06, STEEL, { at: [0, RIM - 0.4, 0] });
  addStripes(tray, car, { from: -0.52, to: 1.04, halfWidth: 0.4, height: () => RIM - 0.34 });
  tray.slab(TRAY, 0.05, car.trim, { at: [0, RIM, 0] }, HOLLOW);
  addNumber(tray, car.number, [0.02, RIM - 0.28, 0]);

  const shovel = new ShapeBuilder();
  shovel.rod(new Vector3(-0.72, 0, 0), new Vector3(0.36, 0, 0), 0.05, 5, WOOD_LIGHT);
  shovel.slab([[0.32, -0.2], [0.62, -0.2], [0.86, 0], [0.62, 0.2], [0.32, 0.2]], 0.05, STEEL, { at: [0, -0.02, 0] });
  return {
    body: builder.build(),
    parts: [
      {
        geometry: tray.build(),
        at: [0, 0, 0],
        pose: ({ hop }) => ({ move: [0, hop * 0.7, 0], turn: [0, 0, hop * 0.16] }),
        ornament: true,
      },
      {
        geometry: shovel.build(),
        at: [-0.1, RIM + 0.1, 0.66],
        pose: ({ hop, time }) => ({
          move: [0, hop, 0],
          turn: [0, 0.34 + Math.sin(time * 31) * hop * 0.5, 0],
        }),
        ornament: true,
      },
    ],
    running: [
      { shape: 'slick', at: [1.68, 0.48, 0], size: [0.48, 0.48, 0.3], motion: 'roll', steers: true },
      ...mirrored([-0.98, 0.24, 0.74]).map((at) => ({
        shape: 'small' as const,
        at,
        size: [0.24, 0.24, 0.2] as [number, number, number],
        motion: 'roll' as const,
      })),
    ],
    tails: mirrored([-2.13, 1.02, 0.76]),
    exhaust: mirrored([-1.62, 0.5, 0.36]),
    smoke: mirrored([-0.98, 0, 0.78]),
  };
};
