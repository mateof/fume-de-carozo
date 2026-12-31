import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import type { CarAppearance, DriverAppearance } from '../../../garage/appearance';
import { glyphFor } from '../../../lettering/glyphs';
import type { Outline, ShapeBuilder } from '../../core/ShapeBuilder';
import { GLASS, LAMP, PLATE, RUBBER } from './materials';
import { type Point, SIDES } from './vehicleModel';

export const NUMBER_RADIUS = 0.42;

export function addNumber(builder: ShapeBuilder, value: number, [x, y, z]: Point): void {
  const digits = [...String(value)];
  const size = 0.085;
  builder.cylinder(NUMBER_RADIUS, NUMBER_RADIUS, 0.03, 18, PLATE, { at: [x, y, z] });
  const width = digits.length * 5 - 1;
  digits.forEach((digit, index) => {
    const glyph = glyphFor(digit);
    if (!glyph) return;
    for (const stroke of glyph.strokes) {
      for (let i = 1; i < stroke.length; i++) {
        const place = ([column, row]: readonly [number, number]): Vector3 =>
          new Vector3(
            x + (row - 3) * size,
            y + 0.025,
            z + (index * 5 + column - width / 2) * size * (digits.length > 1 ? 0.72 : 1),
          );
        builder.rod(place(stroke[i - 1]), place(stroke[i]), 0.035, 4, RUBBER);
      }
    }
  });
}

export function addDriver(builder: ShapeBuilder, driver: DriverAppearance, [x, y, z]: Point): void {
  builder.sphere(0.3, driver.suit, { at: [x - 0.03, y - 0.28, z], scale: [0.85, 0.75, 1.3] });
  builder.sphere(0.28, driver.helmetPaint, { at: [x, y, z] });
  builder.box([0.2, 0.13, 0.37], GLASS, { at: [x + 0.19, y - 0.01, z] });
  if (driver.helmet === 'band') {
    builder.box([0.5, 0.06, 0.15], driver.helmetAccent, { at: [x - 0.02, y + 0.26, z] });
  } else if (driver.helmet === 'halves') {
    builder.sphere(0.286, driver.helmetAccent, { at: [x - 0.01, y + 0.005, z + 0.02], scale: [0.98, 1, 0.52] });
  } else {
    builder.sphere(0.1, driver.helmetAccent, { at: [x - 0.01, y + 0.25, z] });
  }
}

export function addHeadlights(builder: ShapeBuilder, [x, y, z]: Point, radius = 0.15): void {
  for (const side of SIDES) {
    builder.blob(radius, 1, LAMP, { at: [x, y, side * z], scale: [0.9, 0.85, 1.1], glow: 3.2 });
  }
}

export interface StripeArea {
  from: number;
  to: number;
  halfWidth: number;
  height(x: number, z: number): number;
}

const STRIPE_STEPS = 8;
const STRIPE_LIFT = 0.025;

function drape(area: StripeArea, from: number, to: number, left: number, right: number, steps: number): BufferGeometry {
  const positions: number[] = [];
  const corner = (x: number, z: number): number[] => [x, area.height(x, z) + STRIPE_LIFT, z];
  for (let step = 0; step < steps; step++) {
    const back = from + ((to - from) * step) / steps;
    const front = from + ((to - from) * (step + 1)) / steps;
    const [a, b, c, d] = [corner(back, left), corner(back, right), corner(front, left), corner(front, right)];
    positions.push(...a, ...b, ...c, ...c, ...b, ...d);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function addStripes(builder: ShapeBuilder, car: CarAppearance, area: StripeArea): void {
  const { from, to, halfWidth } = area;
  const band = (left: number, right: number): void => {
    builder.add(drape(area, from, to, left * halfWidth, right * halfWidth, STRIPE_STEPS), car.stripePaint);
  };
  if (car.stripe === 'center') band(-0.3, 0.3);
  if (car.stripe === 'double') {
    band(-0.62, -0.26);
    band(0.26, 0.62);
  }
  if (car.stripe !== 'cob') return;
  const columns = 5;
  const rows = Math.max(3, Math.round(((to - from) / (halfWidth * 2)) * columns));
  for (let row = 0; row < rows; row++) {
    for (let column = row % 2; column < columns; column += 2) {
      const x = from + ((to - from) * row) / rows;
      const z = (column / columns) * 2 - 1;
      const cell = drape(area, x, x + (to - from) / rows, z * halfWidth, (z + 2 / columns) * halfWidth, 1);
      builder.add(cell, car.stripePaint);
    }
  }
}

export function ellipse(halfLength: number, halfWidth: number, corners: number, x = 0): Outline {
  return Array.from({ length: corners }, (_, i): [number, number] => {
    const angle = ((i + 0.5) / corners) * Math.PI * 2;
    return [x + Math.cos(angle) * halfLength, Math.sin(angle) * halfWidth];
  });
}

export function roundedRectangle(back: number, front: number, halfWidth: number, radius: number): Outline {
  const steps = 4;
  const corners: [number, number, number][] = [
    [front - radius, halfWidth - radius, 0],
    [back + radius, halfWidth - radius, 1],
    [back + radius, radius - halfWidth, 2],
    [front - radius, radius - halfWidth, 3],
  ];
  return corners.flatMap(([x, z, quarter]) =>
    Array.from({ length: steps + 1 }, (_, i): [number, number] => {
      const angle = (quarter + i / steps) * (Math.PI / 2);
      return [x + Math.cos(angle) * radius, z + Math.sin(angle) * radius];
    }),
  );
}

export function symmetric(half: Outline): Outline {
  return [...half, ...half.filter(([, z]) => z !== 0).map(([x, z]): [number, number] => [x, -z]).reverse()];
}
