import { clamp, smoothstep, wrap } from '../math';
import type { Placement } from '../types';
import { WATER_DEPTH } from '../tuning';
import { poseAt, roadOf } from './locate';
import type { RampDefinition, Road, Track } from './types';

export const RAMP_SIDE_TAPER = 0.6;

export function isOverWater(track: Track, place: Placement): boolean {
  if (place.road !== 'shortcut') return false;
  const { gap } = track.definition.shortcut;
  return place.distance > gap.from && place.distance < gap.to;
}

export function rampOffset(road: Road, ramp: RampDefinition, distance: number): number {
  const offset = distance - ramp.distance;
  return road.closed ? wrap(offset + road.length / 2, road.length) - road.length / 2 : offset;
}

export function rampProfile(ramp: RampDefinition, along: number): number {
  return Math.pow(along / ramp.length, 1.5) * ramp.height;
}

export function rampHeight(track: Track, place: Placement): number {
  let height = 0;
  for (const ramp of track.definition.ramps) {
    if (ramp.road !== place.road) continue;
    const along = rampOffset(roadOf(track, ramp.road), ramp, place.distance);
    if (along < 0 || along > ramp.length) continue;
    const edge = ramp.width / 2 - Math.abs(place.lateral - ramp.lateral);
    if (edge <= -RAMP_SIDE_TAPER) continue;
    const profile = rampProfile(ramp, along);
    height = Math.max(height, profile * smoothstep(-RAMP_SIDE_TAPER, RAMP_SIDE_TAPER, edge));
  }
  return height;
}

export function groundHeight(track: Track, place: Placement): number {
  if (isOverWater(track, place)) return WATER_DEPTH;
  return poseAt(roadOf(track, place.road), place.distance).y + rampHeight(track, place);
}

export function isOnVerge(track: Track, place: Placement): boolean {
  const road = roadOf(track, place.road);
  const sample = road.samples[clamp(place.index, 0, road.samples.length - 1)];
  return Math.abs(place.lateral) > sample.halfWidth + 0.4;
}
