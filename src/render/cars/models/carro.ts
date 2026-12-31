import { type BufferGeometry, Vector3 } from 'three';
import type { CarAppearance } from '../../../garage/appearance';
import { ShapeBuilder } from '../../core/ShapeBuilder';
import { STEEL, WOOD, WOOD_DARK, WOOD_LIGHT } from './materials';
import { addDriver, addHeadlights, addNumber, addStripes, ellipse } from './modelParts';
import { mirrored, SIDES, type MovingPart, type Point, type RunningPart, type VehicleBuilder } from './vehicleModel';

const COAT = 0xd5924a;
const MUZZLE = 0xf2d3ae;
const HORN = 0xf8f1dc;
const FLOAT_SLEEVE = 0xffd21f;
const COW_X = 1.1;
const COW_Z = 0.5;
const BOARD_TOP = 0.98;
const BOARD = { back: -2.12, front: 0.34, halfWidth: 0.92 };
const LEG_SPOTS = [
  { x: 0.36, phase: 0 },
  { x: -0.46, phase: 2.1 },
];

function cowBody(car: CarAppearance): BufferGeometry {
  return new ShapeBuilder()
    .sphere(0.5, COAT, { at: [-0.02, 0.86, 0], scale: [1.2, 0.62, 0.58] })
    .blob(0.27, 1, COAT, { at: [-0.4, 0.88, 0], scale: [1, 1, 1.02] })
    .blob(0.25, 1, COAT, { at: [0.4, 0.94, 0], scale: [1.2, 1, 0.9] })
    .cylinder(0.33, 0.33, 0.44, 12, car.paint, { at: [-0.08, 0.89, 0], turn: [0, 0, Math.PI / 2], scale: [1, 1, 0.98] })
    .cylinder(0.336, 0.336, 0.09, 12, car.stripePaint, { at: [-0.08, 0.892, 0], turn: [0, 0, Math.PI / 2] })
    .build();
}

function cowHead(): BufferGeometry {
  const builder = new ShapeBuilder()
    .sphere(0.5, COAT, { at: [0.16, 0.06, 0], scale: [0.52, 0.4, 0.4] })
    .blob(0.14, 1, MUZZLE, { at: [0.38, 0, 0], scale: [0.8, 0.8, 1] })
    .blob(0.11, 1, MUZZLE, { at: [0.12, 0.2, 0] });
  for (const side of SIDES) {
    const curve = new Vector3(0.08, 0.26, side * 0.34);
    builder.rod(new Vector3(0.04, 0.2, side * 0.12), curve, 0.06, 6, HORN, 0.25);
    builder.rod(curve, new Vector3(0.28, 0.38, side * 0.4), 0.045, 6, HORN, 0.25);
    builder.blob(0.1, 0, COAT, { at: [-0.04, 0.08, side * 0.27], scale: [0.7, 0.5, 1.3] });
  }
  return builder.build();
}

function cowParts(car: CarAppearance): MovingPart[] {
  const bodies = SIDES.map((side, cow): MovingPart => ({
    geometry: cowBody(car),
    at: [COW_X, 0, side * COW_Z],
    pose: ({ gait, stride }) => {
      const beat = gait + cow * Math.PI;
      return {
        move: [Math.cos(beat) * 0.05 * stride, Math.abs(Math.sin(beat)) * 0.14 * stride, 0],
        turn: [0, 0, Math.sin(beat) * 0.12 * stride],
      };
    },
    floats: true,
  }));
  const heads = SIDES.map((_, cow): MovingPart => ({
    geometry: cowHead(),
    at: [0.56, 1.08, 0],
    pose: ({ gait, stride, shake, time }) => ({
      turn: [
        shake * 0.35,
        shake * 0.75,
        Math.sin(gait + cow * Math.PI + 0.9) * 0.2 * stride + Math.sin(time * 5 + cow * 2) * 0.05 * (1 - stride),
      ],
    }),
    on: cow,
    floats: true,
  }));
  const sleeves = new ShapeBuilder();
  for (const cow of SIDES) {
    for (const side of SIDES) {
      sleeves.cylinder(0.17, 0.17, 0.26, 9, FLOAT_SLEEVE, {
        at: [COW_X + 0.3, 0.9, cow * COW_Z + side * 0.32],
        glow: 0.3,
      });
    }
  }
  return [...bodies, ...heads, { geometry: sleeves.build(), at: [0, 0, 0], pose: () => ({}), floats: true, onlyAfloat: true }];
}

function cowRunning(): RunningPart[] {
  return SIDES.flatMap((_, cow) => [
    ...LEG_SPOTS.flatMap(({ x, phase }) =>
      SIDES.map((side): RunningPart => ({
        shape: 'leg',
        at: [x, 0.66, side * 0.17],
        size: [0.2, 0.64, 0.2],
        motion: 'swing',
        phase: cow * Math.PI + phase + side * 0.35,
        on: cow,
      })),
    ),
    { shape: 'leg', at: [-0.62, 1.04, 0], size: [0.12, 0.62, 0.12], motion: 'swing', phase: cow * Math.PI + 1, on: cow },
  ]);
}

export const carro: VehicleBuilder = ({ car, driver }) => {
  const builder = new ShapeBuilder();
  const middle = (BOARD.back + BOARD.front) / 2;
  const halfLength = (BOARD.front - BOARD.back) / 2;
  builder.slab(ellipse(halfLength, BOARD.halfWidth, 18, middle), 0.12, WOOD, { at: [0, BOARD_TOP - 0.12, 0] });
  builder.slab(ellipse(halfLength, BOARD.halfWidth, 18, middle), 0.1, car.paint, { at: [0, BOARD_TOP, 0] }, ellipse(halfLength - 0.2, BOARD.halfWidth - 0.18, 18, middle));
  addStripes(builder, car, { from: BOARD.back + 0.5, to: BOARD.front - 0.4, halfWidth: 0.52, height: () => BOARD_TOP });
  const stakes = 14;
  for (let i = 0; i < stakes; i++) {
    const angle = ((i + 0.5) / stakes) * Math.PI * 2;
    if (Math.abs(Math.cos(angle)) > 0.94) continue;
    const foot: Point = [middle + Math.cos(angle) * (halfLength - 0.1), BOARD_TOP, Math.sin(angle) * (BOARD.halfWidth - 0.1)];
    builder.rod(new Vector3(...foot), new Vector3(foot[0], BOARD_TOP + 0.62, foot[2] * 1.08), 0.06, 5, car.paint);
    builder.blob(0.09, 0, car.stripePaint, { at: [foot[0], BOARD_TOP + 0.62, foot[2] * 1.08] });
  }
  builder.box([0.2, 0.2, 1.9], WOOD_DARK, { at: [-1, 0.66, 0] });
  builder.box([2, 0.12, 0.14], WOOD_LIGHT, { at: [0.94, 0.94, 0] });
  builder.box([0.14, 0.12, 1.3], WOOD_LIGHT, { at: [COW_X + 0.4, 1.2, 0] });
  for (const side of SIDES) {
    builder.rod(new Vector3(0.24, 0.9, side * 0.66), new Vector3(0.24, 1.2, side * 0.66), 0.04, 5, STEEL);
  }
  addHeadlights(builder, [0.3, 1.16, 0.84], 0.13);
  addDriver(builder, driver, [-1.6, 1.62, 0]);
  builder.cylinder(0.2, 0.24, 0.3, 8, driver.suit, { at: [-1.63, 1.12, 0] });
  addNumber(builder, car.number, [-0.5, BOARD_TOP + 0.05, 0]);
  return {
    body: builder.build(),
    parts: cowParts(car),
    running: [
      ...mirrored([-1, 0.66, 1]).map(
        (at): RunningPart => ({ shape: 'cart', at, size: [0.66, 0.66, 0.22], motion: 'roll' }),
      ),
      ...cowRunning(),
    ],
    tails: mirrored([-2.02, 1.1, 0.42]),
    exhaust: mirrored([-2.14, 0.66, 0.36]),
    smoke: mirrored([-1, 0, 1]),
  };
};
