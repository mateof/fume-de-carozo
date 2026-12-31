import { buildRoutes, paceRoutes } from '../ai/drivingLine';
import { handlingOf } from '../handling';
import { tailOf } from '../obstacles';
import { CAR } from '../tuning';
import { buildTrack } from './buildTrack';
import { groundHeight, isOverWater } from './ground';
import { placeOnRoad, poseAt, roadOf } from './locate';
import type { ObstacleDefinition, RoadSample, Track, TrackDefinition } from './types';

const SHORTEST = 1200;
const LONGEST = 2000;
const STEEPEST = 0.12;
const NEIGHBOURS = 25;
const GRID_LENGTH = 55;
const GRID_CURVATURE = 1 / 90;
const FREE_LANE = 3.4;
const HAZARD_SPACING = 25;
const JOIN_LENGTH = 45;
const SHORTEST_GAP = 45;

export interface PaceReport {
  belowTop: number;
  slowest: number;
}

export function paceReport(track: Track): PaceReport {
  const handling = handlingOf('lura', 'clear');
  const { points } = paceRoutes(buildRoutes(track), handling).main;
  const speeds = points.map(({ speed }) => speed);
  return {
    belowTop: speeds.filter((speed) => speed < handling.topSpeed).length / speeds.length,
    slowest: Math.min(...speeds),
  };
}

function lateralsOf(obstacle: ObstacleDefinition): number[] {
  return 'lateral' in obstacle ? [obstacle.lateral] : [obstacle.fromLateral, obstacle.toLateral];
}

function inspectShape({ main }: Track): string[] {
  const faults: string[] = [];
  const { samples, length, spacing, verge } = main;
  const at = (index: number): string => `at ${Math.round(index * spacing)} m`;
  if (length < SHORTEST || length > LONGEST) faults.push(`is ${Math.round(length)} m long, not ${SHORTEST} to ${LONGEST}`);
  samples.forEach((sample, index) => {
    const next = samples[(index + 1) % samples.length];
    if (Math.abs(sample.curvature) >= 1 / (sample.halfWidth + verge)) faults.push(`turns tighter than its own width ${at(index)}`);
    if (Math.abs(next.y - sample.y) / spacing >= STEEPEST) faults.push(`is too steep ${at(index)}`);
    const beforeStart = (samples.length - index) * spacing;
    if (beforeStart < GRID_LENGTH && Math.abs(sample.curvature) > GRID_CURVATURE) faults.push(`bends under the starting grid ${at(index)}`);
  });
  for (let i = 0; i < samples.length; i += 3) {
    for (let j = i + NEIGHBOURS; j < samples.length; j += 3) {
      if (i + samples.length - j < NEIGHBOURS) continue;
      if (areTouching(samples[i], samples[j], verge * 2)) faults.push(`touches itself ${at(i)} and ${at(j)}`);
    }
  }
  return faults;
}

function areTouching(a: RoadSample, b: RoadSample, verges: number): boolean {
  return Math.hypot(a.x - b.x, a.z - b.z) <= a.halfWidth + b.halfWidth + verges;
}

function inspectGates({ definition, main }: Track): string[] {
  const { gates, shortcut } = definition;
  const faults: string[] = [];
  if (gates[0] !== 0) faults.push('has no gate on the finish line');
  if (gates.some((gate, index) => index > 0 && gate <= gates[index - 1])) faults.push('has gates out of order');
  if (gates[gates.length - 1] >= main.length) faults.push('has a gate past the end of the lap');
  if (gates.some((gate) => gate > shortcut.leavesAt && gate < shortcut.joinsAt)) faults.push('has a gate that the shortcut skips');
  return faults;
}

function inspectShortcut(track: Track): string[] {
  const { definition, main, shortcut } = track;
  const { leavesAt, joinsAt, gap } = definition.shortcut;
  const faults: string[] = [];
  const ends = [shortcut.samples[0], shortcut.samples[shortcut.samples.length - 1]];
  [leavesAt, joinsAt].forEach((distance, index) => {
    const place = placeOnRoad(main, ends[index].x, ends[index].z, null);
    if (Math.abs(place.distance - distance) >= 6) faults.push(`meets the shortcut at ${Math.round(place.distance)} m, not at ${distance}`);
    if (Math.abs(ends[index].y - poseAt(main, distance).y) >= 0.2) faults.push(`meets the shortcut at another height at ${distance} m`);
  });
  if (shortcut.length >= joinsAt - leavesAt - 60) faults.push('has a shortcut that saves less than 60 m');
  if (gap.to - gap.from < SHORTEST_GAP) faults.push(`has a gap shorter than ${SHORTEST_GAP} m`);
  shortcut.samples.forEach((sample, index) => {
    const distance = index * shortcut.spacing;
    if (distance < JOIN_LENGTH || distance > shortcut.length - JOIN_LENGTH) return;
    if (main.samples.some((other) => areTouching(sample, other, main.verge + shortcut.verge))) {
      faults.push(`touches its shortcut at ${Math.round(distance)} m of the shortcut`);
    }
  });
  const ramp = definition.ramps.find(({ road }) => road === 'shortcut');
  if (!ramp || Math.abs(ramp.distance + ramp.length - gap.from) > 0.001) faults.push('has no ramp right before the gap');
  const middle = { road: 'shortcut', index: 0, distance: (gap.from + gap.to) / 2, lateral: 0 } as const;
  if (!isOverWater(track, middle) || groundHeight(track, middle) >= 0) faults.push('has no water in the gap');
  return faults;
}

function inspectHazards(track: Track): string[] {
  const { ramps, oils, puddles, patches, crates, obstacles } = track.definition;
  const faults: string[] = [];
  const spots = [
    ...[...ramps, ...oils, ...puddles, ...crates].map(({ road, distance, lateral }) => ({ road, distance, lateral, tail: 0 })),
    ...obstacles.flatMap((item) =>
      lateralsOf(item).map((lateral) => ({ road: item.road, distance: item.distance, lateral, tail: tailOf(item) })),
    ),
  ];
  for (const spot of spots) {
    const road = roadOf(track, spot.road);
    const { halfWidth } = poseAt(road, spot.distance);
    const onRoad = Math.abs(spot.lateral) < halfWidth || spot.lateral * spot.tail > 0;
    if (spot.distance >= road.length || !onRoad) faults.push(`has something off the road at ${spot.distance} m`);
  }
  for (const item of obstacles) {
    const { halfWidth } = poseAt(roadOf(track, item.road), item.distance);
    const laterals = lateralsOf(item).map((lateral) => Math.min(Math.max(lateral, -halfWidth), halfWidth));
    const left = Math.min(...laterals) - item.radius + halfWidth;
    const right = halfWidth - Math.max(...laterals) - item.radius;
    const tail = tailOf(item);
    const free = tail === 0 ? Math.max(left, right) : tail > 0 ? left : right;
    if (free <= FREE_LANE) faults.push(`leaves no free lane at ${item.distance} m`);
  }
  for (const puddle of puddles) {
    const { halfWidth } = poseAt(roadOf(track, puddle.road), puddle.distance);
    if (halfWidth + Math.abs(puddle.lateral) - puddle.radius <= CAR.halfWidth * 4) faults.push(`leaves no dry lane at ${puddle.distance} m`);
    if (puddle.road === 'main' && puddle.distance >= track.main.length - 60) faults.push('has a puddle under the starting grid');
    const crowded = [...ramps, ...oils, ...obstacles].some(
      ({ road, distance }) => road === puddle.road && Math.abs(distance - puddle.distance) <= HAZARD_SPACING,
    );
    if (crowded) faults.push(`has a puddle too close to another hazard at ${puddle.distance} m`);
    const flooded = patches.some(({ road, from, to }) => road === puddle.road && puddle.distance > from - 5 && puddle.distance < to + 5);
    if (flooded) faults.push(`has a puddle on a patch at ${puddle.distance} m`);
  }
  return faults;
}

function inspectPatches({ definition, main, shortcut }: Track): string[] {
  return definition.patches.flatMap(({ road, from, to, tide }, index) => {
    const faults: string[] = [];
    const { length } = road === 'main' ? main : shortcut;
    if (from >= to || from < 0 || to > length) faults.push(`has a patch out of the road at ${from} m`);
    if (road === 'main' && to > length - GRID_LENGTH) faults.push('has a patch under the starting grid');
    if (tide && (tide.wet <= 0 || tide.wet >= tide.period)) faults.push(`has a tide that never changes at ${from} m`);
    const overlaps = definition.patches.some((other, position) => position < index && other.road === road && other.from < to && from < other.to);
    if (overlaps) faults.push(`has two patches on the same spot at ${from} m`);
    return faults;
  });
}

export function inspectTrack(definition: TrackDefinition): string[] {
  const track = buildTrack(definition);
  return [inspectShape, inspectGates, inspectShortcut, inspectHazards, inspectPatches].flatMap((inspect) => inspect(track));
}
