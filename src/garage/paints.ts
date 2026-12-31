export const PAINTS = {
  maize: 0xffc31f,
  orange: 0xf07427,
  red: 0xd8322f,
  pink: 0xf3b6d2,
  violet: 0x7a4fc0,
  blue: 0x1f7fc4,
  turquoise: 0x5fe0d0,
  green: 0x2a9d6e,
  foam: 0xf1f0e2,
  black: 0x27333b,
} as const;

export type PaintId = keyof typeof PAINTS;

export const PAINT_IDS = Object.keys(PAINTS) as PaintId[];

const SAME_TONE = 60;

const channels = (paint: number): number[] => [paint >> 16, (paint >> 8) & 0xff, paint & 0xff];

export function lookAlike(one: number, other: number): boolean {
  const [a, b] = [channels(one), channels(other)];
  return Math.hypot(...a.map((channel, index) => channel - b[index])) < SAME_TONE;
}

export function paintId(paint: number): PaintId {
  return PAINT_IDS.find((id) => PAINTS[id] === paint) ?? 'maize';
}

export function cssPaint(paint: number): string {
  return `#${paint.toString(16).padStart(6, '0')}`;
}
