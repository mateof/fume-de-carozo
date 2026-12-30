import { Vector3 } from 'three';
import { type Outline, ShapeBuilder } from '../../core/ShapeBuilder';
import { WOOD, WOOD_DARK, WOOD_LIGHT } from './materials';
import { addDriver, addHeadlights, addNumber, addStripes, symmetric } from './modelParts';
import { mirrored, SIDES, type MovingPart, type VehicleBuilder } from './vehicleModel';

const RAIL = 1.02;
const SAIL = 0xf4ead0;
const MAST_X = 0.2;
const YARD = 1.46;

const hull = (inset: number): Outline =>
  symmetric([
    [2.12 - inset * 1.8, 0],
    [1.86 - inset, 0.32 - inset * 0.6],
    [1.4 - inset * 0.4, 0.62 - inset * 0.8],
    [0.7, 0.86 - inset],
    [-0.2, 0.92 - inset],
    [-1.1, 0.84 - inset],
    [-1.8 + inset * 0.6, 0.62 - inset * 0.8],
    [-2.08 + inset, 0.4 - inset * 0.6],
  ]);

export const dorna: VehicleBuilder = ({ car, driver }) => {
  const builder = new ShapeBuilder();
  builder.slab(hull(0.14), 0.36, car.trim, { at: [0, 0.3, 0] });
  builder.slab(hull(0), 0.42, car.paint, { at: [0, RAIL - 0.42, 0] }, hull(0.16));
  builder.slab(hull(-0.02), 0.07, car.stripePaint, { at: [0, RAIL, 0] }, hull(0.13));
  builder.slab(hull(0.15), 0.05, WOOD_DARK, { at: [0, 0.68, 0] });
  builder.slab(symmetric([[1.98, 0], [1.74, 0.3], [1.34, 0.56], [0.74, 0.76]]), 0.06, car.paint, { at: [0, RAIL - 0.02, 0] });
  addStripes(builder, car, { from: 0.76, to: 1.56, halfWidth: 0.44, height: () => RAIL + 0.04 });
  for (const x of [-0.34, -1.72]) builder.box([0.28, 0.08, 1.4 - Math.max(-x - 1, 0) * 0.5], WOOD_LIGHT, { at: [x, 0.9, 0] });
  builder.box([0.32, 0.08, 1.4], WOOD_LIGHT, { at: [-1.02, 0.86, 0] });
  addDriver(builder, driver, [-1.02, 1.48, 0]);
  addNumber(builder, car.number, [1.14, RAIL + 0.08, 0]);
  builder.cylinder(0.07, 0.09, 1, 7, WOOD, { at: [MAST_X, 1.2, 0] });
  builder.blob(0.12, 1, car.stripePaint, { at: [MAST_X, 1.74, 0] });
  addHeadlights(builder, [1.62, 0.84, 0.44], 0.14);

  const oar = (side: number): MovingPart => {
    const handle = new Vector3(0.36, 0.08, side * -0.3);
    const neck = new Vector3(-0.94, 0, side * 0.06);
    return {
      geometry: new ShapeBuilder()
        .rod(handle, neck, 0.055, 5, WOOD_LIGHT)
        .slab([[-0.9, side * 0], [-0.9, side * 0.13], [-1.46, side * 0.19], [-1.46, side * -0.05]], 0.05, SAIL, { at: [0, -0.03, 0] })
        .build(),
      at: [-0.36, RAIL + 0.12, side * 0.9],
      pose: ({ hop, time, stride }) => ({
        turn: [0, 0, Math.sin(time * 27) * 0.015 * stride + hop * 0.3],
      }),
      ornament: true,
    };
  };
  return {
    body: builder.build(),
    parts: [
      {
        geometry: new ShapeBuilder()
          .rod(new Vector3(0, 0, -0.96), new Vector3(0, 0, 0.96), 0.06, 6, WOOD)
          .cylinder(0.15, 0.15, 1.6, 8, SAIL, { at: [0.02, -0.1, 0], turn: [Math.PI / 2, 0, 0] })
          .build(),
        at: [MAST_X, YARD, 0],
        pose: ({ steer }) => ({ turn: [0, 0.3 - steer * 0.25, 0] }),
      },
      {
        geometry: new ShapeBuilder()
          .cylinder(1, 1, 1.7, 9, SAIL, { turn: [Math.PI / 2, 0, 0], scale: [0.26, 1, 0.36], at: [0.1, -0.2, 0] })
          .box([0.06, 0.4, 0.4], car.stripePaint, { at: [-0.15, -0.16, 0] })
          .build(),
        at: [MAST_X, YARD, 0],
        pose: ({ turbo, steer, time }) => ({
          turn: [0, 0.3 - steer * 0.25, 0],
          scale: [turbo * (1 + Math.sin(time * 21) * 0.12) + 0.001, turbo + 0.001, 0.9 * Math.min(turbo * 4, 1) + 0.001],
        }),
      },
      ...SIDES.map(oar),
    ],
    running: [1.08, -1.24].flatMap((x) =>
      mirrored([x, 0.36, x > 0 ? 0.82 : 0.88]).map((at) => ({
        shape: 'small' as const,
        at,
        size: [0.36, 0.36, 0.24] as [number, number, number],
        motion: 'roll' as const,
        steers: x > 0,
      })),
    ),
    tails: mirrored([-2.06, 0.96, 0.28]),
    exhaust: mirrored([-2.16, 0.56, 0.22]),
    smoke: mirrored([-1.24, 0, 0.88]),
  };
};
