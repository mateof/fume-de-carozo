import { Vector3 } from 'three';
import { type Outline, ShapeBuilder } from '../../core/ShapeBuilder';
import { STEEL } from './materials';
import { addDriver, addHeadlights, addNumber, addStripes } from './modelParts';
import { mirrored, SIDES, type MovingPart, type VehicleBuilder } from './vehicleModel';

const SHELL = { x: -0.3, y: 0.62, length: 1.06, width: 0.8, height: 0.42 };

const LEGS = [
  { hip: [0.42, 0.5], knee: [0.72, 0.94], foot: [1.08, 1.02] },
  { hip: [-0.3, 0.7], knee: [-0.22, 0.98], foot: [-0.42, 1.03] },
  { hip: [-0.95, 0.6], knee: [-1.36, 0.98], foot: [-1.98, 0.9] },
] as const;

function shellHeight(x: number, z: number): number {
  const inside = 1 - ((x - SHELL.x) / SHELL.length) ** 2 - (z / SHELL.width) ** 2;
  return SHELL.y + SHELL.height * Math.sqrt(Math.max(inside, 0));
}

export const centola: VehicleBuilder = ({ car, driver }) => {
  const builder = new ShapeBuilder();
  builder.sphere(1, car.paint, {
    at: [SHELL.x, SHELL.y, 0],
    scale: [SHELL.length, SHELL.height, SHELL.width],
  });
  builder.sphere(0.6, car.paint, { at: [0.66, 0.58, 0], scale: [1.15, 0.5, 0.88] });
  builder.box([1.9, 0.2, 1.1], car.trim, { at: [-0.2, 0.36, 0] });
  addStripes(builder, car, { from: SHELL.x - 0.96, to: SHELL.x + 0.9, halfWidth: 0.5, height: shellHeight });
  for (const side of SIDES) {
    for (const { hip, knee, foot } of LEGS) {
      const bend = new Vector3(knee[0], 0.92, side * knee[1]);
      builder.rod(new Vector3(hip[0], 0.72, side * hip[1]), bend, 0.12, 6, car.paint);
      builder.rod(bend, new Vector3(foot[0], 0.3, side * foot[1]), 0.09, 6, car.stripePaint);
      builder.blob(0.14, 1, car.stripePaint, { at: [bend.x, bend.y - 0.04, side * (knee[1] - 0.05)] });
    }
    for (const [x, z] of [[-0.98, 0.46], [-0.55, 0.66], [0.1, 0.64], [0.5, 0.4]] as const) {
      builder.cone(0.08, 0.2, 5, car.stripePaint, { at: [x, shellHeight(x, z) + 0.06, side * z] });
    }
    builder.cylinder(0.08, 0.08, 0.24, 8, STEEL, { at: [-1.36, 0.46, side * 0.26], turn: [0, 0, Math.PI / 2] });
  }
  builder.sphere(0.42, 0x070b0d, { at: [0.14, 0.98, 0], scale: [1, 0.3, 0.95] });
  addDriver(builder, driver, [0.14, 1.26, 0]);
  addNumber(builder, car.number, [-0.72, 1.06, 0]);
  addHeadlights(builder, [1.3, 0.66, 0.24], 0.14);

  const arm: Outline = [[0, -0.12], [0.42, -0.16], [0.42, 0.16], [0, 0.12]];
  const claw = (side: number): MovingPart => {
    const outer: Outline = [[0.36, side * 0.02], [0.4, side * 0.3], [0.78, side * 0.32], [1.12, side * 0.02], [0.78, side * 0.1], [0.6, side * 0.02]];
    const inner: Outline = [[0.36, side * 0.02], [0.4, side * -0.22], [0.7, side * -0.27], [1.04, side * -0.08], [0.74, side * -0.1], [0.6, side * 0.02]];
    return {
      geometry: new ShapeBuilder()
        .slab(arm, 0.2, car.paint)
        .slab(outer, 0.26, car.paint)
        .slab(inner, 0.22, car.stripePaint)
        .build(),
      at: [0.98, 0.5, side * 0.5],
      pose: ({ braking, time }) => ({
        turn: [0, side * (-0.12 + braking * 0.34 + Math.sin(time * 2.4) * 0.03 * (1 - braking)), 0],
      }),
    };
  };
  return {
    body: builder.build(),
    parts: SIDES.map(claw),
    running: [0.72, -1].flatMap((x) =>
      mirrored([x, 0.36, 0.66]).map((at) => ({
        shape: 'slick' as const,
        at,
        size: [0.36, 0.36, 0.3] as [number, number, number],
        motion: 'roll' as const,
        steers: x > 0,
      })),
    ),
    tails: mirrored([-1.36, 0.7, 0.3]),
    exhaust: mirrored([-1.5, 0.46, 0.26]),
    smoke: mirrored([-1, 0, 0.7]),
  };
};
