import { clamp, lerp, wrap } from '../math';
import type { Placement } from '../types';
import type { Road, RoadSample, Track } from './types';

const SEARCH_WINDOW = 14;
const SHORTCUT_MARGIN = 30;

export interface RoadPose {
  x: number;
  y: number;
  z: number;
  tx: number;
  tz: number;
  halfWidth: number;
}

function nearestIndex(road: Road, x: number, z: number, hint: number | null): number {
  const count = road.samples.length;
  const windowed = hint !== null && count > SEARCH_WINDOW * 2;
  const from = windowed ? hint - SEARCH_WINDOW : 0;
  const to = windowed ? hint + SEARCH_WINDOW : count - 1;
  let best = 0;
  let bestDistance = Infinity;
  for (let i = from; i <= to; i++) {
    if (!road.closed && (i < 0 || i >= count)) continue;
    const index = road.closed ? wrap(i, count) : i;
    const sample = road.samples[index];
    const distance = (sample.x - x) ** 2 + (sample.z - z) ** 2;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  }
  return best;
}

export function placeOnRoad(road: Road, x: number, z: number, hint: number | null): Placement {
  const index = nearestIndex(road, x, z, hint);
  const sample = road.samples[index];
  const dx = x - sample.x;
  const dz = z - sample.z;
  const along = dx * sample.tx + dz * sample.tz;
  const lateral = -dx * sample.tz + dz * sample.tx;
  const raw = index * road.spacing + along;
  return {
    road: road.name,
    index,
    distance: road.closed ? wrap(raw, road.length) : raw,
    lateral,
  };
}

export function poseAt(road: Road, distance: number): RoadPose {
  const count = road.samples.length;
  const position = (road.closed ? wrap(distance, road.length) : clamp(distance, 0, road.length)) / road.spacing;
  const index = Math.min(Math.floor(position), count - 1);
  const next = road.closed ? (index + 1) % count : Math.min(index + 1, count - 1);
  const a: RoadSample = road.samples[index];
  const b: RoadSample = road.samples[next];
  const amount = position - index;
  const tx = lerp(a.tx, b.tx, amount);
  const tz = lerp(a.tz, b.tz, amount);
  const size = Math.hypot(tx, tz);
  return {
    x: lerp(a.x, b.x, amount),
    y: lerp(a.y, b.y, amount),
    z: lerp(a.z, b.z, amount),
    tx: tx / size,
    tz: tz / size,
    halfWidth: lerp(a.halfWidth, b.halfWidth, amount),
  };
}

export function pointAt(road: Road, distance: number, lateral: number): RoadPose {
  const pose = poseAt(road, distance);
  return { ...pose, x: pose.x - pose.tz * lateral, z: pose.z + pose.tx * lateral };
}

export function roadOf(track: Track, name: Placement['road']): Road {
  return name === 'main' ? track.main : track.shortcut;
}

export function nearShortcut(track: Track, mainDistance: number): boolean {
  const { leavesAt, joinsAt } = track.definition.shortcut;
  return mainDistance > leavesAt - SHORTCUT_MARGIN && mainDistance < joinsAt + SHORTCUT_MARGIN;
}

export function placeOnShortcut(track: Track, x: number, z: number): Placement | null {
  const place = placeOnRoad(track.shortcut, x, z, null);
  return place.distance < 0 || place.distance > track.shortcut.length ? null : place;
}

export function mainDistanceOf(track: Track, place: Placement): number {
  if (place.road === 'main') return place.distance;
  const { leavesAt, joinsAt } = track.definition.shortcut;
  return lerp(leavesAt, joinsAt, clamp(place.distance / track.shortcut.length, 0, 1));
}

export function mainIndexOf(track: Track, place: Placement): number {
  return Math.floor(mainDistanceOf(track, place) / track.main.spacing) % track.main.samples.length;
}

export function locate(track: Track, x: number, z: number, previous: Placement | null): Placement {
  const main = placeOnRoad(track.main, x, z, previous && previous.road === 'main' ? previous.index : null);
  if (!nearShortcut(track, main.distance)) return main;
  const mainHalf = track.main.samples[main.index].halfWidth;
  if (Math.abs(main.lateral) <= mainHalf) return main;
  const side = placeOnShortcut(track, x, z);
  if (!side) return main;
  const sideHalf = track.shortcut.samples[side.index].halfWidth;
  if (Math.abs(side.lateral) <= sideHalf) return side;
  const mainExcess = Math.abs(main.lateral) - mainHalf - track.main.verge;
  const sideExcess = Math.abs(side.lateral) - sideHalf - track.shortcut.verge;
  return mainExcess <= 0 || mainExcess <= sideExcess ? main : side;
}
