import { Vector3 } from 'three';
import { ShapeBuilder } from '../../core/ShapeBuilder';
import { IRON, STEEL } from './materials';
import { addDriver, addHeadlights, addNumber, addStripes, roundedRectangle } from './modelParts';
import { mirrored, SIDES, type VehicleBuilder } from './vehicleModel';

const DECK = 1.02;
const CAGE_TOP = 1.72;
const FORK_HEIGHT = 0.96;
const MAST = 0.5;

export const elevadora: VehicleBuilder = ({ car, driver }) => {
  const builder = new ShapeBuilder();
  builder.slab(roundedRectangle(-2.12, -1.02, 0.98, 0.3), 0.76, car.paint, { at: [0, DECK - 0.7, 0] });
  builder.box([1.42, 0.46, 1.9], car.paint, { at: [-0.36, 0.5, 0] });
  builder.box([1.2, 0.04, 1.3], IRON, { at: [-0.36, 0.75, 0] });
  addStripes(builder, car, { from: -2.08, to: -1.06, halfWidth: 0.92, height: () => DECK + 0.06 });
  builder.box([0.46, 0.4, 0.7], car.trim, { at: [-0.74, 0.92, 0] });
  addDriver(builder, driver, [-0.4, 1.4, 0]);
  addNumber(builder, car.number, [-1.58, DECK + 0.12, 0]);
  const cage = [-0.98, 0.26];
  for (const side of SIDES) {
    for (const x of cage) {
      builder.rod(new Vector3(x, 0.7, side * 0.86), new Vector3(x, CAGE_TOP, side * 0.8), 0.065, 6, car.stripePaint);
    }
    builder.rod(new Vector3(cage[0], CAGE_TOP, side * 0.8), new Vector3(cage[1], CAGE_TOP, side * 0.8), 0.065, 6, car.stripePaint);
    builder.box([0.14, 1.36, 0.16], IRON, { at: [MAST, 0.94, side * 0.46] });
  }
  for (const x of cage) {
    builder.rod(new Vector3(x, CAGE_TOP, -0.8), new Vector3(x, CAGE_TOP, 0.8), 0.065, 6, car.stripePaint);
  }
  builder.box([0.14, 0.12, 1.06], IRON, { at: [MAST, 1.6, 0] });
  addHeadlights(builder, [0.42, 0.62, 0.84], 0.15);

  const forks = new ShapeBuilder().box([0.1, 0.5, 1.3], IRON, { at: [0.66, FORK_HEIGHT + 0.16, 0] });
  for (const side of SIDES) {
    forks.slab([[0.66, side * 0.3], [0.66, side * 0.68], [1.98, side * 0.66], [2.16, side * 0.49], [1.98, side * 0.32]], 0.1, STEEL, { at: [0, FORK_HEIGHT, 0] });
    forks.box([0.12, 0.56, 0.28], STEEL, { at: [0.74, FORK_HEIGHT + 0.2, side * 0.49] });
  }
  return {
    body: builder.build(),
    parts: [
      {
        geometry: forks.build(),
        at: [0, 0, 0],
        pose: ({ air }) => ({ move: [0, air * 0.5, 0] }),
      },
    ],
    running: [
      ...mirrored([0.14, 0.38, 0.94]).map((at) => ({
        shape: 'slick' as const,
        at,
        size: [0.38, 0.38, 0.32] as [number, number, number],
        motion: 'roll' as const,
      })),
      ...mirrored([-1.5, 0.32, 0.94]).map((at) => ({
        shape: 'small' as const,
        at,
        size: [0.32, 0.32, 0.26] as [number, number, number],
        motion: 'roll' as const,
        steers: true,
      })),
    ],
    tails: mirrored([-2.12, 0.86, 0.66]),
    exhaust: mirrored([-2.16, 0.46, 0.4]),
    smoke: mirrored([-1.5, 0, 0.94]),
  };
};
