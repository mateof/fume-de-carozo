import { ShapeBuilder } from '../../core/ShapeBuilder';
import { GLASS, IRON, STEEL } from './materials';
import { addDriver, addHeadlights, addNumber, addStripes, roundedRectangle } from './modelParts';
import { mirrored, SIDES, type VehicleBuilder } from './vehicleModel';

const HOOD_TOP = 1.16;
const REAR = -1.08;

export const tractor: VehicleBuilder = ({ car, driver }) => {
  const builder = new ShapeBuilder();
  builder.slab(roundedRectangle(-0.4, 1.98, 0.43, 0.14), 0.62, car.paint, { at: [0, HOOD_TOP - 0.62, 0] });
  builder.box([0.06, 0.44, 0.6], GLASS, { at: [1.98, 0.86, 0] });
  addStripes(builder, car, { from: -0.05, to: 1.92, halfWidth: 0.4, height: () => HOOD_TOP });
  builder.box([2.4, 0.26, 0.5], IRON, { at: [0.1, 0.48, 0] });
  builder.box([0.2, 0.2, 1.3], IRON, { at: [1.42, 0.4, 0] });
  builder.box([1.1, 0.3, 0.9], IRON, { at: [-1.02, 0.78, 0] });
  for (const side of SIDES) {
    builder.box([0.72, 0.08, 0.36], car.paint, { at: [-1.08, 1.8, side * 0.7] });
    builder.box([0.52, 0.08, 0.36], car.paint, { at: [-0.52, 1.6, side * 0.7], turn: [0, 0, -0.75] });
    builder.box([0.46, 0.08, 0.36], car.paint, { at: [-1.6, 1.64, side * 0.7], turn: [0, 0, 0.75] });
    builder.box([0.6, 0.06, 0.12], car.trim, { at: [-1.08, 1.86, side * 0.7] });
  }
  builder.box([0.5, 0.14, 0.62], car.trim, { at: [-1.1, 1.06, 0] });
  builder.box([0.12, 0.5, 0.62], car.trim, { at: [-1.4, 1.3, 0] });
  builder.cylinder(0.2, 0.2, 0.05, 10, STEEL, { at: [-0.5, 1.3, 0], turn: [0, 0, 0.6] });
  addDriver(builder, driver, [-1.02, 1.66, 0]);
  addNumber(builder, car.number, [0.42, HOOD_TOP + 0.05, 0]);
  builder.cylinder(0.09, 0.09, 0.72, 8, IRON, { at: [1.36, HOOD_TOP + 0.34, 0.24] });
  builder.cylinder(0.13, 0.13, 0.34, 8, STEEL, { at: [1.36, HOOD_TOP + 0.34, 0.24] });
  addHeadlights(builder, [1.98, 0.98, 0.34], 0.14);
  return {
    body: builder.build(),
    parts: [
      {
        geometry: new ShapeBuilder().cylinder(0.15, 0.15, 0.05, 8, STEEL, { at: [0.12, 0, 0] }).build(),
        at: [1.24, HOOD_TOP + 0.73, 0.24],
        pose: ({ throttle, time }) => ({ turn: [0, 0, throttle * (0.5 + Math.abs(Math.sin(time * 17)) * 0.6)] }),
        ornament: true,
      },
    ],
    running: [
      ...mirrored([REAR, 0.88, 0.82]).map((at) => ({
        shape: 'tractor' as const,
        at,
        size: [0.88, 0.88, 0.58] as [number, number, number],
        motion: 'roll' as const,
      })),
      ...mirrored([1.42, 0.42, 0.68]).map((at) => ({
        shape: 'tractor' as const,
        at,
        size: [0.42, 0.42, 0.28] as [number, number, number],
        motion: 'roll' as const,
        steers: true,
      })),
    ],
    tails: mirrored([-1.84, 1.5, 0.74]),
    exhaust: mirrored([-1.8, 0.7, 0.24]),
    smoke: mirrored([REAR, 0, 0.82]),
    chimney: { at: [1.36, HOOD_TOP + 0.8, 0.24], when: 'throttle', color: 0x6f7678 },
  };
};
