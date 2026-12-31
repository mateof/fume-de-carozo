import { Vector3 } from 'three';
import { ShapeBuilder } from '../../core/ShapeBuilder';
import { IRON, STEEL, WOOD, WOOD_DARK, WOOD_LIGHT } from './materials';
import { addDriver, addHeadlights, addNumber, addStripes, roundedRectangle } from './modelParts';
import { mirrored, SIDES, type VehicleBuilder } from './vehicleModel';

const MAX_BEND = (12 * Math.PI) / 180;
const HITCH = 0.34;
const FLOOR = 0.72;
const ENGINE_TOP = 1;

export const tractorino: VehicleBuilder = ({ car, driver }) => {
  const trailer = new ShapeBuilder();
  trailer.box([1.98, 0.12, 1.9], WOOD, { at: [-1.12, FLOOR - 0.06, 0] });
  for (let plank = 0; plank < 4; plank++) {
    trailer.box([1.9, 0.02, 0.05], WOOD_DARK, { at: [-1.12, FLOOR + 0.01, -0.69 + plank * 0.46] });
  }
  for (const side of SIDES) {
    trailer.box([2.02, 0.3, 0.14], car.paint, { at: [-1.12, FLOOR + 0.18, side * 0.98] });
    trailer.box([2.02, 0.05, 0.16], car.stripePaint, { at: [-1.12, FLOOR + 0.35, side * 0.98] });
    for (const x of [-2.06, -0.18]) trailer.box([0.14, 0.5, 0.18], WOOD_LIGHT, { at: [x, FLOOR + 0.22, side * 0.98] });
  }
  trailer.box([0.12, 0.3, 1.9], car.paint, { at: [-2.08, FLOOR + 0.18, 0] });
  trailer.box([0.36, 0.16, 1.7], WOOD_LIGHT, { at: [-0.36, FLOOR + 0.26, 0] });
  trailer.box([0.7, 0.12, 0.16], IRON, { at: [0.08, 0.56, 0] });
  addDriver(trailer, driver, [-0.38, 1.5, 0]);
  addNumber(trailer, car.number, [-1.36, FLOOR + 0.06, 0]);

  const engine = new ShapeBuilder();
  engine.slab(roundedRectangle(0.62, 1.78, 0.42, 0.12), 0.5, car.paint, { at: [0, ENGINE_TOP - 0.5, 0] });
  engine.box([0.36, 0.3, 0.6], IRON, { at: [0.5, 0.62, 0] });
  engine.cylinder(0.22, 0.22, 0.12, 10, STEEL, { at: [1.28, ENGINE_TOP + 0.06, 0] });
  engine.cylinder(0.08, 0.08, 0.36, 7, STEEL, { at: [0.86, ENGINE_TOP + 0.14, 0.28] });
  addStripes(engine, car, { from: 0.68, to: 1.72, halfWidth: 0.38, height: () => ENGINE_TOP });
  for (const side of SIDES) {
    const elbow = new Vector3(0.3, 1.12, side * 0.62);
    engine.rod(new Vector3(0.7, 0.86, side * 0.22), elbow, 0.055, 6, STEEL);
    engine.rod(elbow, new Vector3(-0.12, 1.16, side * 0.62), 0.075, 6, car.trim);
  }
  addHeadlights(engine, [1.82, 0.78, 0.26], 0.15);

  const bend = (steer: number): number => -Math.max(-MAX_BEND, Math.min(MAX_BEND, steer * 0.5));
  return {
    body: trailer.build(),
    parts: [
      {
        geometry: engine.build().translate(-HITCH, 0, 0),
        at: [HITCH, 0, 0],
        pose: ({ steer }) => ({ turn: [0, bend(steer), 0] }),
      },
      {
        geometry: new ShapeBuilder()
          .cylinder(0.19, 0.1, 0.14, 10, 0xf6f4ea, { at: [0, 0.07, 0] })
          .cylinder(0.15, 0.15, 0.02, 10, 0x7a1230, { at: [0, 0.14, 0] })
          .build(),
        at: [-0.7, FLOOR, 0.62],
        pose: ({ hop, time }) => ({ move: [0, hop * 2.2, 0], turn: [hop * Math.sin(time * 9), 0, hop * 0.8] }),
        ornament: true,
      },
    ],
    running: [
      ...mirrored([1.28 - HITCH, 0.5, 0.7]).map((at) => ({
        shape: 'tractor' as const,
        at,
        size: [0.5, 0.5, 0.34] as [number, number, number],
        motion: 'roll' as const,
        on: 0,
      })),
      ...mirrored([-1.3, 0.36, 0.84]).map((at) => ({
        shape: 'small' as const,
        at,
        size: [0.36, 0.36, 0.26] as [number, number, number],
        motion: 'roll' as const,
      })),
    ],
    tails: mirrored([-2.14, 0.86, 0.62]),
    exhaust: mirrored([-2.2, 0.5, 0.3]),
    smoke: mirrored([-1.3, 0, 0.86]),
  };
};
