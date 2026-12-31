import { buildRoutes, paceRoutes } from '../ai/drivingLine';
import { handlingOf } from '../handling';
import { sweepsAcross, tailOf } from '../obstacles';
import { CAR } from '../tuning';
import type { RoadName } from '../types';
import { buildTrack } from './buildTrack';
import { groundHeight, isOverWater } from './ground';
import { inspectData } from './inspectData';
import { placeOnRoad, pointAt, poseAt, roadOf } from './locate';
import type { ObstacleDefinition, Road, RoadSample, Track, TrackDefinition } from './types';

const SHORTEST = 1200;
const LONGEST = 2000;
const STEEPEST = 0.12;
const NEIGHBOURS = 25;
const GRID_LENGTH = 55;
const GRID_CLEARANCE = 60;
const GRID_CURVATURE = 1 / 90;
const FREE_LANE = 3.4;
const SWEEP_BEYOND = 4;
const SAME_STRETCH = 14;
const HAZARD_SPACING = 25;
const JOIN_LENGTH = 45;
const SHORTEST_GAP = 45;
const LONGEST_GAP = 52;
const SHORTEST_RUN_UP = 60;
const LANDING_LENGTH = 40;
const HIGHEST_LANDING = 0.3;
const RUN_UP_CURVATURE = 1 / 120;
const LANDING_CURVATURE = 1 / 90;
const NARROWEST = { main: 11, shortcut: 7.6 };
const FEWEST_GATES = 6;
const FARTHEST_GATES = 400;
const PATCH_BEYOND_VERGE = 2;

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

function inspectSurface(road: Road): string[] {
  const steps = road.closed ? road.samples.length : road.samples.length - 1;
  const where = road.name === 'main' ? 'm' : 'm of the shortcut';
  return road.samples.flatMap((sample, index) => {
    const faults: string[] = [];
    const next = road.samples[(index + 1) % road.samples.length];
    const at = `at ${Math.round(index * road.spacing)} ${where}`;
    if (index < steps && Math.abs(next.y - sample.y) / road.spacing >= STEEPEST) faults.push(`is too steep ${at}`);
    if (sample.halfWidth * 2 < NARROWEST[road.name]) faults.push(`is too narrow ${at}`);
    return faults;
  });
}

function inspectShape({ main, shortcut }: Track): string[] {
  const faults = [...inspectSurface(main), ...inspectSurface(shortcut)];
  const { samples, length, spacing, verge } = main;
  const at = (index: number): string => `at ${Math.round(index * spacing)} m`;
  if (length < SHORTEST || length > LONGEST) faults.push(`is ${Math.round(length)} m long, not ${SHORTEST} to ${LONGEST}`);
  samples.forEach((sample, index) => {
    if (Math.abs(sample.curvature) >= 1 / (sample.halfWidth + verge)) faults.push(`turns tighter than its own width ${at(index)}`);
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
  if (gates.length < FEWEST_GATES) faults.push(`has fewer than ${FEWEST_GATES} gates`);
  if (gates.some((gate, index) => (gates[index + 1] ?? main.length) - gate > FARTHEST_GATES)) {
    faults.push(`has more than ${FARTHEST_GATES} m without a gate`);
  }
  if (gates[gates.length - 1] >= main.length) faults.push('has a gate past the end of the lap');
  if (gates.some((gate) => gate > shortcut.leavesAt && gate < shortcut.joinsAt)) faults.push('has a gate that the shortcut skips');
  return faults;
}

function isStraight({ samples, spacing }: Road, from: number, to: number, curvature: number): boolean {
  return samples.every((sample, index) => index * spacing < from || index * spacing > to || Math.abs(sample.curvature) <= curvature);
}

function inspectJumpLane(track: Track): string[] {
  const { ramps, oils, puddles, patches, crates, obstacles, shortcut } = track.definition;
  const { gap } = shortcut;
  const landed = gap.to + LANDING_LENGTH;
  const isJump = (distance: number): boolean => distance > 0 && distance < landed;
  const spots: { road: RoadName; distance: number; lateral: number; reach: number }[] = [
    ...[...oils, ...puddles].map((item) => ({ ...item, reach: item.radius })),
    ...ramps.filter(({ distance, length }) => distance + length !== gap.from).map((item) => ({ ...item, reach: item.width / 2 })),
    ...crates.map((item) => ({ ...item, reach: CAR.circleRadius })),
    ...obstacles.flatMap((item) => lateralsOf(item).map((lateral) => ({ ...item, lateral, reach: item.radius }))),
  ];
  const faults = spots.flatMap(({ road, distance, lateral, reach }) => {
    const { x, z } = pointAt(roadOf(track, road), distance, lateral);
    const place = placeOnRoad(track.shortcut, x, z, null);
    const { halfWidth } = poseAt(track.shortcut, place.distance);
    const inTheWay = isJump(place.distance) && Math.abs(place.lateral) < halfWidth + reach;
    return inTheWay ? [`has something in the way of the jump at ${distance} m`] : [];
  });
  if (patches.some(({ road, from, to }) => road === 'shortcut' && from < landed && to > 0)) faults.push('has a patch in the way of the jump');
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
  if (gap.to - gap.from > LONGEST_GAP) faults.push(`has a gap longer than ${LONGEST_GAP} m`);
  if (gap.from < SHORTEST_RUN_UP) faults.push(`has less than ${SHORTEST_RUN_UP} m of run-up`);
  if (gap.to > shortcut.length - LANDING_LENGTH) faults.push(`has less than ${LANDING_LENGTH} m to land`);
  if (poseAt(shortcut, gap.to).y > poseAt(shortcut, gap.from).y + HIGHEST_LANDING) faults.push('lands higher than it jumps');
  shortcut.samples.forEach((sample, index) => {
    const distance = index * shortcut.spacing;
    if (distance < JOIN_LENGTH || distance > shortcut.length - JOIN_LENGTH) return;
    if (main.samples.some((other) => areTouching(sample, other, main.verge + shortcut.verge))) {
      faults.push(`touches its shortcut at ${Math.round(distance)} m of the shortcut`);
    }
  });
  const ramp = definition.ramps.find(({ road }) => road === 'shortcut');
  if (!ramp || Math.abs(ramp.distance + ramp.length - gap.from) > 0.001) faults.push('has no ramp right before the gap');
  else if (ramp.width / 2 - Math.abs(ramp.lateral) < poseAt(shortcut, gap.from).halfWidth - 0.5) faults.push('has a ramp narrower than its shortcut');
  if (!isStraight(shortcut, 0, gap.from, RUN_UP_CURVATURE)) faults.push('bends in the run-up of the shortcut');
  if (!isStraight(shortcut, gap.to, gap.to + LANDING_LENGTH, LANDING_CURVATURE)) faults.push('bends where the shortcut lands');
  faults.push(...inspectJumpLane(track));
  const middle = { road: 'shortcut', index: 0, distance: (gap.from + gap.to) / 2, lateral: 0 } as const;
  if (!isOverWater(track, middle) || groundHeight(track, middle) >= 0) faults.push('has no water in the gap');
  return faults;
}

function metresBetween({ main }: Track, a: ObstacleDefinition, b: ObstacleDefinition): number {
  const apart = Math.abs(a.distance - b.distance);
  return a.road === 'main' ? Math.min(apart, main.length - apart) : apart;
}

function blockedBy(obstacle: ObstacleDefinition): [from: number, to: number] {
  const tail = tailOf(obstacle);
  const laterals = lateralsOf(obstacle);
  return [
    tail < 0 ? -Infinity : Math.min(...laterals) - obstacle.radius,
    tail > 0 ? Infinity : Math.max(...laterals) + obstacle.radius,
  ];
}

function widestLane(halfWidth: number, obstacles: ObstacleDefinition[]): number {
  let widest = 0;
  let free = -halfWidth;
  for (const [from, to] of obstacles.map(blockedBy).sort((a, b) => a[0] - b[0])) {
    widest = Math.max(widest, from - free);
    free = Math.max(free, to);
  }
  return Math.max(widest, halfWidth - free);
}

function inspectHazards(track: Track): string[] {
  const { ramps, oils, puddles, patches, crates, obstacles } = track.definition;
  const faults: string[] = [];
  const spots = [
    ...[...ramps, ...oils, ...puddles, ...crates].map(({ road, distance, lateral }) => ({ road, distance, lateral, tail: 0 })),
    ...obstacles.filter((item) => !sweepsAcross(item)).flatMap((item) =>
      lateralsOf(item).map((lateral) => ({ road: item.road, distance: item.distance, lateral, tail: tailOf(item) })),
    ),
  ];
  for (const spot of spots) {
    const road = roadOf(track, spot.road);
    const { halfWidth } = poseAt(road, spot.distance);
    const onRoad = Math.abs(spot.lateral) < halfWidth || spot.lateral * spot.tail > 0;
    if (spot.distance >= road.length || !onRoad) faults.push(`has something off the road at ${spot.distance} m`);
  }
  const staying = obstacles.filter((item) => !sweepsAcross(item));
  for (const item of obstacles.filter(sweepsAcross)) {
    const road = roadOf(track, item.road);
    const { halfWidth } = poseAt(road, item.distance);
    const rests = lateralsOf(item).every((lateral) => Math.abs(lateral) - item.radius >= halfWidth);
    const reaches = lateralsOf(item).some((lateral) => Math.abs(lateral) > halfWidth + road.verge + SWEEP_BEYOND);
    if (!rests || reaches) faults.push(`does not leave the road clear when it rests at ${item.distance} m`);
    if (halfWidth - item.radius <= FREE_LANE) faults.push(`is too narrow for what crosses it at ${item.distance} m`);
  }
  for (const item of staying) {
    const together = staying.filter((other) => other.road === item.road && metresBetween(track, item, other) <= SAME_STRETCH);
    if (widestLane(poseAt(roadOf(track, item.road), item.distance).halfWidth, together) <= FREE_LANE) {
      faults.push(`leaves no free lane at ${item.distance} m`);
    }
  }
  for (const { road, distance, length } of ramps) {
    if (distance + length > roadOf(track, road).length) faults.push(`has a ramp past the end of its road at ${distance} m`);
  }
  const ends = [
    ...ramps.map(({ road, distance, length }) => ({ road, end: distance + length })),
    ...[...oils, ...puddles, ...crates, ...obstacles].map(({ road, distance }) => ({ road, end: distance })),
  ];
  const onGrid = ends.some(({ road, end }) => road === 'main' && end > track.main.length - GRID_CLEARANCE);
  if (onGrid) faults.push('has something on the starting grid');
  for (const puddle of puddles) {
    const { halfWidth } = poseAt(roadOf(track, puddle.road), puddle.distance);
    if (halfWidth + Math.abs(puddle.lateral) - puddle.radius <= CAR.halfWidth * 4) faults.push(`leaves no dry lane at ${puddle.distance} m`);
    const crowded = [...ramps, ...oils, ...obstacles].some(
      ({ road, distance }) => road === puddle.road && Math.abs(distance - puddle.distance) <= HAZARD_SPACING,
    );
    if (crowded) faults.push(`has a puddle too close to another hazard at ${puddle.distance} m`);
    const flooded = patches.some(({ road, from, to }) => road === puddle.road && puddle.distance > from - 5 && puddle.distance < to + 5);
    if (flooded) faults.push(`has a puddle on a patch at ${puddle.distance} m`);
  }
  return faults;
}

function inspectPatches(track: Track): string[] {
  const { patches } = track.definition;
  return patches.flatMap(({ kind, road, from, to, lateral, width, tide }, index) => {
    const faults: string[] = [];
    const { length, verge } = roadOf(track, road);
    if (from >= to || from < 0 || to > length) faults.push(`has a patch out of the road at ${from} m`);
    const outside = [from, (from + to) / 2, to].some((distance) => {
      const { halfWidth } = poseAt(roadOf(track, road), distance);
      return Math.abs(lateral) >= halfWidth || Math.abs(lateral) + width / 2 > halfWidth + verge + PATCH_BEYOND_VERGE;
    });
    if (outside) faults.push(`has a patch wider than the road at ${from} m`);
    if (road === 'main' && to > length - GRID_LENGTH) faults.push('has a patch under the starting grid');
    if (tide && (tide.wet <= 0 || tide.wet >= tide.period)) faults.push(`has a tide that never changes at ${from} m`);
    if ((kind === 'wash') !== (tide !== undefined)) faults.push(`has ${kind} ${tide ? 'with' : 'without'} a tide at ${from} m`);
    const overlaps = patches.some((other, position) => position < index && other.road === road && other.from < to && from < other.to);
    if (overlaps) faults.push(`has two patches on the same spot at ${from} m`);
    return faults;
  });
}

export function inspectTrack(definition: TrackDefinition): string[] {
  const unreadable = inspectData(definition);
  if (unreadable.length > 0) return unreadable;
  const track = buildTrack(definition);
  return [inspectShape, inspectGates, inspectShortcut, inspectHazards, inspectPatches].flatMap((inspect) => inspect(track));
}
