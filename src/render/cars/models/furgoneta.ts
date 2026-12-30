import { type Outline, ShapeBuilder } from '../../core/ShapeBuilder';
import { GLASS, IRON, STEEL } from './materials';
import { addDriver, addHeadlights, addNumber, addStripes, roundedRectangle, symmetric } from './modelParts';
import { mirrored, SIDES, type VehicleBuilder } from './vehicleModel';

const ROOF = 1.5;
const FISH = 0xbfe3ee;
const FISH_BACK = 0x3f86a8;
const FISH_AT = -0.2;

const FISH_BODY: Outline = symmetric([
  [0.78, 0],
  [0.6, 0.2],
  [0.28, 0.36],
  [-0.06, 0.36],
  [-0.38, 0.2],
  [-0.54, 0.09],
]);
const FISH_SPINE: Outline = symmetric([
  [0.6, 0],
  [0.3, 0.15],
  [-0.2, 0.14],
  [-0.5, 0.04],
]);

export const furgoneta: VehicleBuilder = ({ car, driver }) => {
  const builder = new ShapeBuilder();
  builder.slab(roundedRectangle(-2.1, 2.08, 1, 0.36), 0.7, car.paint, { at: [0, 0.3, 0] });
  builder.slab(roundedRectangle(-2.04, 1.86, 0.94, 0.32), 0.32, GLASS, { at: [0, 1, 0] });
  builder.slab(roundedRectangle(-2.08, 1.56, 0.96, 0.34), ROOF - 1.3, car.paint, { at: [0, 1.3, 0] });
  builder.box([0.44, 0.05, 1.5], GLASS, { at: [1.68, 1.33, 0], turn: [0, 0, -0.72] });
  builder.box([0.16, 0.16, 1.7], car.trim, { at: [2.08, 0.42, 0] });
  addStripes(builder, car, { from: -2, to: 1.5, halfWidth: 0.9, height: () => ROOF });
  builder.cylinder(0.4, 0.4, 0.06, 14, IRON, { at: [1.12, ROOF + 0.02, 0] });
  addDriver(builder, driver, [1.12, ROOF + 0.3, 0]);
  addNumber(builder, car.number, [-1.56, ROOF + 0.06, 0]);
  builder.slab(FISH_BODY, 0.26, FISH, { at: [FISH_AT, ROOF + 0.06, 0], glow: 0.18 });
  builder.slab(FISH_SPINE, 0.06, FISH_BACK, { at: [FISH_AT, ROOF + 0.32, 0] });
  for (const side of SIDES) {
    builder.blob(0.07, 1, 0x101a1f, { at: [FISH_AT + 0.6, ROOF + 0.32, side * 0.14] });
    builder.slab([[0.2, side * 0.32], [-0.18, side * 0.56], [-0.12, side * 0.32]], 0.08, FISH_BACK, { at: [FISH_AT, ROOF + 0.14, 0] });
  }
  builder.cone(0.24, 0.44, 10, STEEL, { at: [1.16, ROOF + 0.2, 0.62], turn: [0, 0, Math.PI / 2] });
  addHeadlights(builder, [2.02, 0.7, 0.68], 0.16);
  return {
    body: builder.build(),
    parts: [
      {
        geometry: new ShapeBuilder()
          .slab([[0.06, -0.07], [0.06, 0.07], [-0.34, 0.46], [-0.22, 0], [-0.34, -0.46]], 0.2, FISH_BACK, { glow: 0.1 })
          .build(),
        at: [FISH_AT - 0.52, ROOF + 0.09, 0],
        pose: ({ time, stride }) => ({ turn: [0, Math.sin(time * (5 + stride * 9)) * (0.16 + stride * 0.24), 0] }),
      },
      {
        geometry: new ShapeBuilder()
          .box([0.06, 0.94, 1.5], car.paint, { at: [0, -0.47, 0] })
          .box([0.08, 0.26, 1.2], GLASS, { at: [-0.01, -0.3, 0] })
          .build(),
        at: [-2.1, 1.36, 0],
        pose: ({ air }) => ({ turn: [0, 0, -air * 1.25] }),
      },
    ],
    running: [1.34, -1.34].flatMap((x) =>
      mirrored([x, 0.36, 0.92]).map((at) => ({
        shape: 'slick' as const,
        at,
        size: [0.36, 0.36, 0.3] as [number, number, number],
        motion: 'roll' as const,
        steers: x > 0,
      })),
    ),
    tails: mirrored([-2.12, 1.4, 0.72]),
    exhaust: mirrored([-2.2, 0.4, 0.5]),
    smoke: mirrored([-1.34, 0, 0.92]),
  };
};
