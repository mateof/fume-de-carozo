import type { Group, Material } from 'three';
import { nextRandom } from '../../sim/random';
import { pointAt } from '../../sim/track/locate';
import type { Track } from '../../sim/track/types';
import { placeInChunks, type Spot } from '../core/instances';
import type { Lamp } from './lamps';
import type { Landscape } from './landscape';
import { cornerBoard } from './shapes/course';
import { lampPost, portBuoy, starboardBuoy } from './shapes/harbour';

export interface Area {
  x: number;
  z: number;
  width: number;
  depth: number;
}

interface ScatterRule {
  tries: number;
  seed: number;
  spacing: number;
  accepts: (x: number, z: number, clearance: number) => boolean;
}

const BOARD_CURVATURE = 1 / 62;
const BUOY_EVERY = 26;

export function scatter(landscape: Landscape, area: Area, rule: ScatterRule): Spot[] {
  const random = { seed: rule.seed };
  const spots: Spot[] = [];
  for (let i = 0; i < rule.tries; i++) {
    const x = area.x + nextRandom(random) * area.width;
    const z = area.z + nextRandom(random) * area.depth;
    const near = landscape.proximity(x, z);
    const turn = nextRandom(random) * Math.PI * 2;
    const scale = 0.8 + nextRandom(random) * 0.45;
    if (!rule.accepts(x, z, near.clearance)) continue;
    if (spots.some((spot) => Math.hypot(spot.x - x, spot.z - z) < rule.spacing)) continue;
    spots.push({ x, y: landscape.height(x, z, near), z, turn, scale });
  }
  return spots;
}

export function split<T>(items: T[], ways: number): T[][] {
  return Array.from({ length: ways }, (_, way) => items.filter((_, index) => index % ways === way));
}

export function facingRoad(landscape: Landscape, spot: Spot): Spot {
  const step = 3;
  const dx = landscape.proximity(spot.x + step, spot.z).clearance - landscape.proximity(spot.x - step, spot.z).clearance;
  const dz = landscape.proximity(spot.x, spot.z + step).clearance - landscape.proximity(spot.x, spot.z - step).clearance;
  return { ...spot, turn: Math.atan2(-dx, -dz), scale: 1 };
}

interface FrontRule {
  width: number;
  depth: number;
  setback: number;
  accepts: (x: number, z: number) => boolean;
}

export function streetFronts(track: Track, landscape: Landscape, rule: FrontRule): Spot[] {
  const { main } = track;
  const { width, depth, setback } = rule;
  const spots: Spot[] = [];
  for (let distance = 0; distance < main.length; distance += width / 4) {
    const { halfWidth } = pointAt(main, distance, 0);
    for (const side of [-1, 1]) {
      const offsetTo = (along: number, inward: number): { x: number; z: number } =>
        pointAt(main, distance + along, side * (halfWidth + main.verge + setback + inward));
      const center = pointAt(main, distance, side * (halfWidth + main.verge + setback + depth / 2));
      const { x, z, tx, tz } = center;
      if (spots.some((spot) => Math.hypot(spot.x - x, spot.z - z) < width * 1.04)) continue;
      const corners = [-1, 1].flatMap((end) => [offsetTo((end * width) / 2, 0), offsetTo((end * width) / 2, depth)]);
      const fits = [center, ...corners].every(
        (corner) => landscape.proximity(corner.x, corner.z).clearance > setback * 0.7 && rule.accepts(corner.x, corner.z),
      );
      if (fits) spots.push({ x, y: landscape.height(x, z), z, turn: -Math.atan2(tz, tx) + (side > 0 ? Math.PI : 0) });
    }
  }
  return spots;
}

export function addCourseMarks(
  group: Group,
  track: Track,
  lamps: Lamp[],
  material: Material,
  lampMaterial: Material,
): void {
  const { main } = track;
  const boards: Spot[] = [];
  const port: Spot[] = [];
  const starboard: Spot[] = [];
  for (let distance = 0; distance < main.length; distance += 9) {
    const sample = main.samples[Math.floor(distance / main.spacing)];
    if (Math.abs(sample.curvature) < BOARD_CURVATURE) continue;
    const outside = sample.curvature > 0 ? -1 : 1;
    const spot = pointAt(main, distance, outside * (sample.halfWidth + main.verge + 1.2));
    const heading = Math.atan2(sample.tz, sample.tx);
    boards.push({ x: spot.x, y: spot.y, z: spot.z, turn: -heading - (outside * Math.PI) / 2 });
  }
  for (let distance = 8; distance < main.length; distance += BUOY_EVERY) {
    const { halfWidth } = pointAt(main, distance, 0);
    for (const side of [-1, 1]) {
      const spot = pointAt(main, distance, side * (halfWidth + main.verge + 1.9));
      const taken = [...boards, ...lamps].some((other) => Math.hypot(other.x - spot.x, other.z - spot.z) < 3.4);
      if (taken) continue;
      (side < 0 ? port : starboard).push({ x: spot.x, y: spot.y - 0.3, z: spot.z, scale: 0.72 });
    }
  }
  const clear = (spot: Spot): boolean => {
    const { shortcut } = track;
    return shortcut.samples.every((sample) => Math.hypot(sample.x - spot.x, sample.z - spot.z) > sample.halfWidth + 2.4);
  };
  group.add(placeInChunks(cornerBoard(), material, boards.filter(clear)));
  group.add(placeInChunks(portBuoy(), material, port.filter(clear)));
  group.add(placeInChunks(starboardBuoy(), material, starboard.filter(clear)));
  group.add(placeInChunks(lampPost(), lampMaterial, lamps));
}
