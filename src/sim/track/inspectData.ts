import { PATCH_KINDS, type TrackDefinition } from './types';

type Range = readonly [least: number, most: number];

const POINT: Record<string, Range> = { x: [-2000, 2000], z: [-2000, 2000], y: [0, 60], width: [1, 40] };
const RADIUS: Range = [0.3, 6];
const RAMP: Record<string, Range> = { length: [4, 20], height: [0.2, 2.5], width: [2, 30] };
const BODY: Record<string, Range> = { radius: RADIUS, height: [0.5, 6] };
const MOTION: Record<string, Range> = { period: [2, 30], phase: [0, 1], tail: [0, 20] };
const PATCH: Record<string, Range> = { width: [3, 40] };
const TIDE: Record<string, Range> = { period: [4, 30], phase: [0, 1], wet: [0.5, 29] };
const LAPS: Range = [1, 9];
const VERGE: Range = [0.5, 8];
const FEWEST_POINTS = { main: 6, shortcut: 3 };

function unknownNumbers(value: unknown, path: string): string[] {
  if (typeof value === 'number') return Number.isFinite(value) ? [] : [path];
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, inner]) => unknownNumbers(inner, path ? `${path}.${key}` : key));
}

function outOfRange(items: readonly object[], ranges: Record<string, Range>, what: string): string[] {
  return items.flatMap((item, index) =>
    Object.entries(ranges).flatMap(([key, [least, most]]) => {
      const value = (item as Record<string, unknown>)[key];
      if (value === undefined && key === 'tail') return [];
      const fits = typeof value === 'number' && value >= least && value <= most;
      return fits ? [] : [`has a ${key} out of range in ${what} ${index}`];
    }),
  );
}

export function inspectData(definition: TrackDefinition): string[] {
  const { laps, points, gates, shortcut, ramps, oils, puddles, patches, obstacles, crates } = definition;
  const unknown = unknownNumbers(definition, '').map((path) => `has a number that is not a number at ${path}`);
  if (unknown.length > 0) return unknown;
  const faults: string[] = [];
  if (!Number.isInteger(laps)) faults.push('has a lap that is not whole');
  if (points.length < FEWEST_POINTS.main || shortcut.points.length < FEWEST_POINTS.shortcut) faults.push('has too few points');
  const placed = [...ramps, ...oils, ...puddles, ...obstacles, ...crates];
  if (placed.some(({ road, distance }) => (road !== 'main' && road !== 'shortcut') || distance < 0)) {
    faults.push('has something before the start of its road');
  }
  if (gates.length === 0) faults.push('has no gates');
  if (patches.some(({ kind }) => !PATCH_KINDS.includes(kind))) faults.push('has a patch of an unknown kind');
  return [
    ...faults,
    ...outOfRange([definition], { laps: LAPS, verge: VERGE }, 'the track'),
    ...outOfRange([shortcut], { verge: VERGE, minTurbo: [0.1, 1], savingDistance: [1, 2000] }, 'the shortcut'),
    ...outOfRange(points, POINT, 'point'),
    ...outOfRange(shortcut.points, POINT, 'shortcut point'),
    ...outOfRange(ramps, RAMP, 'ramp'),
    ...outOfRange(oils, { radius: RADIUS }, 'oil'),
    ...outOfRange(puddles, { radius: RADIUS }, 'puddle'),
    ...outOfRange(patches, PATCH, 'patch'),
    ...outOfRange(patches.flatMap(({ tide }) => (tide ? [tide] : [])), TIDE, 'tide'),
    ...outOfRange(obstacles, BODY, 'obstacle'),
    ...outOfRange(obstacles.filter((item) => 'period' in item), MOTION, 'moving obstacle'),
  ];
}
