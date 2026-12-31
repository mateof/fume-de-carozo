import type { BufferGeometry } from 'three';
import { PALETTE } from '../core/palette';
import { type Outline, ShapeBuilder } from '../core/ShapeBuilder';

const RINGS = [
  { from: 0.95, to: 2, stones: 7 },
  { from: 2, to: 3.1, stones: 12 },
  { from: 3.1, to: 4.3, stones: 17 },
] as const;
const KERB = { from: 4.36, to: 4.85, stones: 22 } as const;
const STONES = [PALETTE.granite, 0x5f7072, 0x4b5c60, 0x647472] as const;
const GAP = 0.035;
const ARC_STEPS = 3;
const DEPTH = 0.2;

function wedge(from: number, to: number, start: number, end: number): Outline {
  const arc = (radius: number, a: number, b: number): [number, number][] =>
    Array.from({ length: ARC_STEPS + 1 }, (_, step) => {
      const inset = GAP / radius;
      const angle = a + inset + ((b - a - inset * 2) * step) / ARC_STEPS;
      return [Math.cos(angle) * radius, Math.sin(angle) * radius];
    });
  return [...arc(from + GAP, start, end), ...arc(to - GAP, start, end).reverse()];
}

export function threshingFloor(): BufferGeometry {
  const builder = new ShapeBuilder();
  const lay = ({ from, to, stones }: { from: number; to: number; stones: number }, raise: number): void => {
    for (let i = 0; i < stones; i++) {
      const wobble = (step: number): number => ((step % stones) + 0.16 * Math.sin((step % stones) * 5.1 + from)) * ((Math.PI * 2) / stones);
      const end = i + 1 === stones ? wobble(0) + Math.PI * 2 : wobble(i + 1);
      const color = STONES[(i * 7 + Math.round(from * 3)) % STONES.length];
      builder.slab(wedge(from, to, wobble(i), end), DEPTH + raise, color, { at: [0, -DEPTH, 0] });
    }
  };
  builder.cylinder(0.92, 0.92, DEPTH, 14, STONES[1], { at: [0, -DEPTH / 2, 0] });
  RINGS.forEach((ring) => lay(ring, 0));
  lay(KERB, 0.12);
  builder.cylinder(5.1, 5.4, DEPTH, 40, PALETTE.graniteDark, { at: [0, -DEPTH * 0.7 - 0.04, 0] });
  builder.cylinder(40, 40, 0.1, 40, 0x1d3a33, { at: [0, -DEPTH - 0.1, 0] });
  return builder.build();
}
