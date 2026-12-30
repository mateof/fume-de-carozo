import { type BufferGeometry, Color, Vector3 } from 'three';
import type { Entrant } from '../../garage/appearance';
import { glyphFor } from '../../lettering/glyphs';
import { ShapeBuilder } from '../core/ShapeBuilder';
import { BODY_PLANS, type BodyPlan, loftBody, stripePanels } from './carBody';

const RUBBER = 0x0b0f11;
const GLASS = 0x0c1d26;
const LAMP = 0xfff3cf;
const PLATE = 0xf3f1e4;

function addNumber(builder: ShapeBuilder, value: number, plan: BodyPlan): void {
  const digits = [...String(value)];
  const size = 0.085;
  const x = plan.frontWheel - 0.32;
  const top = 0.86;
  builder.cylinder(0.42, 0.42, 0.03, 18, PLATE, { at: [x, top - 0.02, 0] });
  const width = digits.length * 5 - 1;
  digits.forEach((digit, index) => {
    const glyph = glyphFor(digit);
    if (!glyph) return;
    for (const stroke of glyph.strokes) {
      for (let i = 1; i < stroke.length; i++) {
        const place = ([column, row]: readonly [number, number]): Vector3 =>
          new Vector3(x + (row - 3) * size, top + 0.005, (index * 5 + column - width / 2) * size * (digits.length > 1 ? 0.72 : 1));
        builder.rod(place(stroke[i - 1]), place(stroke[i]), 0.035, 4, RUBBER);
      }
    }
  });
}

function addFenders(builder: ShapeBuilder, plan: BodyPlan, paint: number): void {
  for (const x of [plan.frontWheel, plan.rearWheel]) {
    for (const side of [-1, 1]) {
      builder.sphere(0.5, paint, {
        at: [x, 0.5, side * (plan.wheelTrack - 0.02)],
        scale: [1.18, 0.72, plan.fenderReach / 0.5],
      });
    }
  }
}

function addCockpit(builder: ShapeBuilder, plan: BodyPlan, entrant: Entrant): void {
  const { driver, car } = entrant;
  const x = plan.cockpit;
  builder.sphere(0.5, 0x070b0d, { at: [x, 0.93, 0], scale: [1.35, 0.2, 0.86] });
  builder.cylinder(0.5, 0.62, 0.3, 14, GLASS, { at: [x + 0.4, 1.02, 0], scale: [0.5, 1, 0.92] });
  builder.sphere(0.3, driver.suit, { at: [x - 0.05, 1, 0], scale: [0.8, 0.7, 1.25] });
  builder.sphere(0.27, driver.helmetPaint, { at: [x - 0.02, 1.28, 0] });
  builder.box([0.2, 0.13, 0.36], GLASS, { at: [x + 0.17, 1.27, 0] });
  if (driver.helmet === 'band') {
    builder.box([0.5, 0.06, 0.14], driver.helmetAccent, { at: [x - 0.04, 1.53, 0] });
  } else if (driver.helmet === 'halves') {
    builder.sphere(0.275, driver.helmetAccent, { at: [x - 0.03, 1.285, 0.02], scale: [0.98, 1, 0.52] });
  } else {
    builder.sphere(0.09, driver.helmetAccent, { at: [x - 0.03, 1.52, 0] });
  }
  builder.box([0.34, 0.36, 0.5], car.trim, { at: [x - 0.62, 1.08, 0] });
  builder.sphere(0.32, car.paint, { at: [x - 0.98, 0.96, 0], scale: [1.7, 0.72, 0.82] });
}

function addWingAndLights(builder: ShapeBuilder, plan: BodyPlan, entrant: Entrant): void {
  const { car } = entrant;
  const { wing, stations } = plan;
  builder.box([wing.depth, 0.06, wing.width], car.trim, { at: [wing.x, wing.height, 0], turn: [0, 0, 0.12] });
  for (const side of [-1, 1]) {
    builder.box([wing.depth + 0.12, 0.3, 0.06], car.stripePaint, {
      at: [wing.x, wing.height - 0.04, (side * wing.width) / 2],
    });
    builder.box([0.2, 0.4, 0.06], car.trim, { at: [wing.x + 0.08, wing.height - 0.2, side * wing.width * 0.26] });
    builder.sphere(0.14, LAMP, {
      at: [plan.frontWheel + 0.46, 0.56, side * (plan.wheelTrack - 0.14)],
      scale: [1.1, 0.7, 1.15],
      glow: 3.2,
    });
    builder.box([0.5, 0.2, 0.22], car.trim, { at: [0.15, 0.4, side * (stations[3].width + 0.06)] });
    builder.cylinder(0.09, 0.09, 0.3, 8, 0x8d9698, {
      at: [-2.16, 0.42, side * 0.3],
      turn: [0, 0, Math.PI / 2],
    });
  }
  builder.box([0.34, 0.05, stations[5].width * 2 + 0.6], car.trim, { at: [2, 0.24, 0] });
}

export function createCarModel(entrant: Entrant): BufferGeometry {
  const { car } = entrant;
  const plan = BODY_PLANS[car.body];
  const paint = new Color(car.paint);
  const stripe = new Color(car.stripePaint);
  const trim = new Color(car.trim);
  const striped = stripePanels(car.stripe);
  const body = loftBody(plan, (ring, panel) => {
    if (panel === 0 || panel === 13) return [trim.r, trim.g, trim.b];
    const { r, g, b } = striped(ring, panel) ? stripe : paint;
    return [r, g, b];
  });
  const builder = new ShapeBuilder().merge(body);
  addFenders(builder, plan, car.paint);
  addCockpit(builder, plan, entrant);
  addWingAndLights(builder, plan, entrant);
  addNumber(builder, car.number, plan);
  return builder.build();
}

export function createWheelModel(): BufferGeometry {
  const builder = new ShapeBuilder();
  builder.cylinder(0.4, 0.4, 0.34, 16, RUBBER, { turn: [Math.PI / 2, 0, 0] });
  builder.cylinder(0.24, 0.24, 0.36, 8, 0x9fb0b3, { turn: [Math.PI / 2, 0, 0] });
  builder.box([0.36, 0.1, 0.38], RUBBER, {});
  return builder.build();
}
