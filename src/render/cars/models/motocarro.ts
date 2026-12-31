import { Vector3 } from 'three';
import { ShapeBuilder } from '../../core/ShapeBuilder';
import { IRON, STEEL, WOOD } from './materials';
import { addDriver, addHeadlights, addNumber, addStripes } from './modelParts';
import { mirrored, SIDES, type VehicleBuilder } from './vehicleModel';

const LEAF = 0x4fae4a;
const LEAF_DARK = 0x2f7d3a;
const CHEESE = 0xf6dc86;
const BOX_TOP = 1.1;
const HANDLEBAR_X = 1.24;

export const motocarro: VehicleBuilder = ({ car, driver }) => {
  const builder = new ShapeBuilder();
  builder.slab([[2.06, -0.16], [2.06, 0.16], [0.16, 0.7], [0.16, -0.7]], 0.26, car.paint, { at: [0, 0.4, 0] });
  builder.slab([[2.12, -0.2], [2.12, 0.2], [1.3, 0.42], [1.3, -0.42]], 0.4, car.paint, { at: [0, 0.6, 0] });
  addStripes(builder, car, { from: 1.34, to: 2.08, halfWidth: 0.26, height: () => 1 });
  builder.box([0.5, 0.2, 0.6], car.trim, { at: [0.4, 0.82, 0] });
  addDriver(builder, driver, [0.5, 1.46, 0]);
  builder.box([2.06, 0.12, 2.04], WOOD, { at: [-1.06, 0.6, 0] });
  for (const side of SIDES) builder.box([2.08, 0.44, 0.12], car.paint, { at: [-1.06, BOX_TOP - 0.22, side * 1] });
  builder.box([0.12, 0.44, 2.1], car.paint, { at: [-0.06, BOX_TOP - 0.22, 0] });
  builder.box([0.92, 0.46, 2.1], car.paint, { at: [-1.64, BOX_TOP - 0.22, 0] });
  for (const side of SIDES) builder.box([0.9, 0.03, 0.2], car.stripePaint, { at: [-1.64, BOX_TOP + 0.02, side * 0.78] });
  addNumber(builder, car.number, [-1.64, BOX_TOP + 0.03, 0]);
  addHeadlights(builder, [2.04, 0.78, 0.2], 0.14);

  const cargo = new ShapeBuilder();
  for (const [x, z, radius] of [[-0.36, -0.7, 0.3], [-0.86, -0.62, 0.32], [-0.5, -0.2, 0.3], [-0.92, -0.12, 0.26]] as const) {
    cargo.blob(radius, 1, LEAF, { at: [x, 1.08, z], scale: [1, 0.8, 1] });
    cargo.blob(radius * 0.62, 0, LEAF_DARK, { at: [x + 0.06, 1.28, z + 0.04] });
  }
  for (const [x, z] of [[-0.38, 0.3], [-0.38, 0.74], [-0.86, 0.38], [-0.86, 0.8]] as const) {
    cargo.sphere(0.23, CHEESE, { at: [x, 1.02, z], scale: [1, 0.8, 1], glow: 0.12 });
    cargo.cone(0.12, 0.26, 8, CHEESE, { at: [x, 1.28, z], glow: 0.12 });
  }

  const handlebar = new ShapeBuilder()
    .rod(new Vector3(0, -0.4, 0), new Vector3(0, 0.12, 0), 0.05, 6, IRON)
    .rod(new Vector3(-0.1, 0.12, -0.56), new Vector3(-0.1, 0.12, 0.56), 0.05, 6, STEEL);
  for (const side of SIDES) handlebar.box([0.12, 0.12, 0.2], car.trim, { at: [-0.1, 0.12, side * 0.52] });
  return {
    body: builder.build(),
    parts: [
      {
        geometry: cargo.build(),
        at: [0, 0, 0],
        pose: ({ hop }) => ({ move: [0, hop, 0], turn: [hop * 0.12, 0, 0] }),
        ornament: true,
      },
      {
        geometry: handlebar.build(),
        at: [HANDLEBAR_X, 1.12, 0],
        pose: ({ steer }) => ({ turn: [0, -steer, 0] }),
      },
    ],
    running: [
      { shape: 'small', at: [1.72, 0.36, 0], size: [0.36, 0.36, 0.26], motion: 'roll', steers: true },
      ...mirrored([-1.2, 0.38, 0.92]).map((at) => ({
        shape: 'small' as const,
        at,
        size: [0.38, 0.38, 0.28] as [number, number, number],
        motion: 'roll' as const,
      })),
    ],
    tails: mirrored([-2.12, 0.96, 0.78]),
    exhaust: mirrored([-2.16, 0.5, 0.4]),
    smoke: mirrored([-1.2, 0, 0.92]),
  };
};
