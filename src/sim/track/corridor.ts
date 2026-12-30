import type { Placement } from '../types';
import { nearShortcut, placeOnRoad, placeOnShortcut } from './locate';
import type { Road, Track } from './types';

export interface WallContact {
  depth: number;
  nx: number;
  nz: number;
}

function wallContact(road: Road, place: Placement, radius: number): WallContact {
  const sample = road.samples[place.index];
  const side = place.lateral > 0 ? 1 : -1;
  return {
    depth: Math.abs(place.lateral) + radius - sample.halfWidth - road.verge,
    nx: sample.tz * side,
    nz: -sample.tx * side,
  };
}

export function findWallContact(
  track: Track,
  x: number,
  z: number,
  radius: number,
  mainHint: number | null,
): WallContact | null {
  const main = placeOnRoad(track.main, x, z, mainHint);
  const mainContact = wallContact(track.main, main, radius);
  if (mainContact.depth <= 0) return null;
  const side = nearShortcut(track, main.distance) ? placeOnShortcut(track, x, z) : null;
  if (!side) return mainContact;
  const sideContact = wallContact(track.shortcut, side, radius);
  if (sideContact.depth <= 0) return null;
  return sideContact.depth < mainContact.depth ? sideContact : mainContact;
}
