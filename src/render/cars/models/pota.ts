import { TorusGeometry, Vector3 } from 'three';
import { ShapeBuilder } from '../../core/ShapeBuilder';
import { IRON } from './materials';
import { addDriver, addHeadlights, addNumber, addStripes, ellipse } from './modelParts';
import { mirrored, type Point, SIDES, type MovingPart, type VehicleBuilder } from './vehicleModel';

const COPPER = 0xd57b40;
const COPPER_LIGHT = 0xffb27a;
const BROTH = 0xb5532f;
const BUBBLE = 0xf0a76a;
const TENTACLE = 0xc9577c;
const SUCKER = 0xf3b9c4;
const RIM = 1.2;
const LID_X = 1.52;

function addTentacle(builder: ShapeBuilder, points: Point[], thickness: number): void {
  points.slice(1).forEach((to, i) => {
    const radius = thickness * (1 - i / (points.length + 0.6));
    builder.rod(new Vector3(...points[i]), new Vector3(...to), radius, 7, TENTACLE);
    builder.blob(radius * 1.04, 1, TENTACLE, { at: to });
    builder.blob(radius * 0.5, 0, SUCKER, { at: [to[0], to[1] + radius * 0.8, to[2]] });
  });
}

export const pota: VehicleBuilder = ({ car, driver }) => {
  const builder = new ShapeBuilder();
  builder.slab(ellipse(0.96, 0.92, 18), 0.2, car.paint, { at: [0.1, 0.34, 0] });
  builder.slab(ellipse(0.62, 0.66, 14, LID_X - 0.1), 0.2, car.paint, { at: [0, 0.34, 0] });
  builder.cylinder(0.87, 0.74, RIM - 0.5, 20, COPPER, { at: [0.1, (RIM + 0.5) / 2, 0] });
  builder.cylinder(0.78, 0.78, 0.03, 18, BROTH, { at: [0.1, RIM + 0.005, 0] });
  for (const [x, z, radius] of [[0.56, 0.34, 0.12], [0.62, -0.26, 0.09], [-0.3, 0.5, 0.1], [-0.36, -0.44, 0.12], [0.3, -0.58, 0.08]] as const) {
    builder.blob(radius, 1, BUBBLE, { at: [x, RIM + 0.02, z], scale: [1, 0.5, 1] });
  }
  builder.add(new TorusGeometry(0.84, 0.09, 6, 22), COPPER_LIGHT, { at: [0.1, RIM, 0], turn: [Math.PI / 2, 0, 0], glow: 0.3 });
  for (const side of SIDES) {
    builder.add(new TorusGeometry(0.22, 0.075, 6, 10), car.stripePaint, { at: [0.1, RIM - 0.02, side * 0.82], turn: [Math.PI / 2, 0, 0], scale: [1.7, 1, 1] });
  }
  addDriver(builder, driver, [0.08, 1.66, 0]);
  addTentacle(builder, [[-0.7, RIM - 0.1, 0], [-1.04, 1, 0.04], [-1.5, 0.66, -0.06], [-1.92, 0.6, 0.04]], 0.21);
  addHeadlights(builder, [2.02, 0.56, 0.36], 0.14);
  builder.cylinder(0.5, 0.42, 0.5, 14, COPPER, { at: [LID_X, 0.78, 0] });
  builder.box([0.5, 0.2, 0.9], IRON, { at: [-0.95, 0.4, 0] });

  const lid = new ShapeBuilder()
    .cylinder(0.5, 0.62, 0.14, 18, COPPER, { at: [0, 0.07, 0] })
    .add(new TorusGeometry(0.6, 0.05, 5, 18), COPPER_LIGHT, { at: [0, 0.03, 0], turn: [Math.PI / 2, 0, 0], glow: 0.3 });
  addStripes(lid, car, { from: -0.5, to: 0.5, halfWidth: 0.46, height: () => 0.13 });
  addNumber(lid, car.number, [0, 0.18, 0]);

  const arm = (side: number): MovingPart => {
    const builder = new ShapeBuilder();
    addTentacle(builder, [[0.34, 0.16, side * -0.06], [-0.22, 0.12, side * 0.16], [-0.72, -0.22, side * 0.34], [-1.16, -0.38, side * 0.26], [-1.42, -0.34, side * -0.04]], 0.22);
    return {
      geometry: builder.build(),
      at: [-0.56, 1.04, side * 0.54],
      pose: ({ drift, time, stride }) => ({
        turn: [0, side * Math.sin(time * 3.1 + side) * 0.05 * stride - drift * 0.3, Math.abs(drift) * -0.05],
      }),
    };
  };
  return {
    body: builder.build(),
    parts: [
      {
        geometry: lid.build().translate(0.58, 0, 0),
        at: [LID_X - 0.58, 1.02, 0],
        pose: ({ turbo, time }) => ({ turn: [0, 0, turbo * (0.2 + Math.sin(time * 34) * 0.08)] }),
      },
      ...SIDES.map(arm),
    ],
    running: [1.2, -0.62].flatMap((x) =>
      mirrored([x, 0.34, x > 0 ? 0.72 : 0.84]).map((at) => ({
        shape: 'small' as const,
        at,
        size: [0.34, 0.34, 0.28] as [number, number, number],
        motion: 'roll' as const,
        steers: x > 0,
      })),
    ),
    tails: mirrored([-1.2, 0.56, 0.4]),
    exhaust: mirrored([-1.36, 0.42, 0.36]),
    smoke: mirrored([-0.62, 0, 0.86]),
    chimney: { at: [0.1, RIM + 0.3, 0], when: 'turbo', color: 0xf2f4ee },
  };
};
