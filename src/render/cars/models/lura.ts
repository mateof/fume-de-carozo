import { Color } from 'three';
import { ShapeBuilder } from '../../core/ShapeBuilder';
import { loftBody, station, stripePanels } from '../carBody';
import { GLASS, STEEL } from './materials';
import { addDriver, addHeadlights, addNumber } from './modelParts';
import { mirrored, SIDES, type MovingPart, type VehicleBuilder } from './vehicleModel';

const STATIONS = [
  station(-2.02, 0.4, 0.4, 0.66, 0.3, 0.8),
  station(-1.5, 0.64, 0.24, 0.7, 0.46, 0.93),
  station(-0.66, 0.7, 0.2, 0.66, 0.5, 0.93),
  station(0.2, 0.6, 0.2, 0.58, 0.43, 0.8),
  station(1.13, 0.48, 0.22, 0.52, 0.34, 0.66),
  station(1.8, 0.35, 0.28, 0.45, 0.23, 0.53),
  station(2.12, 0.18, 0.36, 0.42, 0.11, 0.44),
];
const FRONT = 1.2;
const REAR = -1.2;
const TRACK = 0.78;

export const lura: VehicleBuilder = ({ car, driver }) => {
  const paint = new Color(car.paint);
  const stripe = new Color(car.stripePaint);
  const trim = new Color(car.trim);
  const striped = stripePanels(car.stripe);
  const builder = new ShapeBuilder().merge(
    loftBody(STATIONS, (ring, panel) => {
      if (panel === 0 || panel === 13) return [trim.r, trim.g, trim.b];
      const { r, g, b } = striped(ring, panel) ? stripe : paint;
      return [r, g, b];
    }),
  );
  for (const side of SIDES) {
    for (const x of [FRONT, REAR]) {
      builder.sphere(0.5, car.paint, { at: [x, 0.48, side * TRACK], scale: [1.1, 0.7, 0.6] });
    }
    builder.box([0.5, 0.2, 0.2], car.trim, { at: [0.12, 0.38, side * 0.64] });
    builder.cylinder(0.09, 0.09, 0.26, 8, STEEL, { at: [-2.02, 0.44, side * 0.24], turn: [0, 0, Math.PI / 2] });
  }
  builder.box([0.3, 0.05, 1.3], car.trim, { at: [1.94, 0.24, 0] });
  builder.sphere(0.5, 0x070b0d, { at: [-0.5, 0.9, 0], scale: [1.2, 0.2, 0.8] });
  builder.box([0.3, 0.36, 0.48], car.trim, { at: [-1.02, 1.04, 0] });
  builder.box([0.08, 0.2, 0.6], GLASS, { at: [0.02, 0.98, 0], turn: [0, 0, 0.5] });
  addDriver(builder, driver, [-0.5, 1.26, 0]);
  addHeadlights(builder, [FRONT + 0.44, 0.54, TRACK - 0.1]);
  addNumber(builder, car.number, [0.86, 0.83, 0]);

  const fin = (side: number): MovingPart => ({
    geometry: new ShapeBuilder()
      .slab([[0.86, 0], [0.7, side * 0.1], [-0.12, side * 0.74], [-0.34, side * 0.72], [-0.7, side * 0.16], [-0.7, 0]], 0.08, car.stripePaint)
      .slab([[0.56, 0.04 * side], [-0.12, side * 0.58], [-0.5, side * 0.12]], 0.03, car.paint, { at: [0, 0.08, 0] })
      .build(),
    at: [-1.42, 0.92, side * 0.36],
    pose: ({ turbo, time }) => ({ turn: [side * -(0.05 + turbo * (0.12 + Math.sin(time * 38) * 0.14)), 0, 0] }),
  });
  return {
    body: builder.build(),
    parts: SIDES.map(fin),
    running: [FRONT, REAR].flatMap((x) =>
      mirrored([x, 0.38, TRACK]).map((at) => ({
        shape: 'slick' as const,
        at,
        size: [0.38, 0.38, 0.32] as [number, number, number],
        motion: 'roll' as const,
        steers: x === FRONT,
      })),
    ),
    tails: mirrored([-2.06, 0.72, 0.3]),
    exhaust: mirrored([-2.2, 0.48, 0.24]),
    smoke: mirrored([REAR, 0, TRACK]),
  };
};
