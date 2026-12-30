import { AIR } from '../tuning';
import type { CarState } from '../types';
import type { WallContact } from './corridor';
import { RAMP_SIDE_TAPER, rampOffset, rampProfile } from './ground';
import { placeOnRoad, poseAt, roadOf } from './locate';
import type { RampDefinition, Track } from './types';

function rampContact(track: Track, car: CarState, ramp: RampDefinition, x: number, z: number, radius: number): WallContact | null {
  const road = roadOf(track, ramp.road);
  const place = placeOnRoad(road, x, z, car.place.index);
  const along = rampOffset(road, ramp, place.distance);
  if (along < 0 || along > ramp.length + radius) return null;
  const pose = poseAt(road, place.distance);
  const top = pose.y + rampProfile(ramp, Math.min(along, ramp.length));
  if (top - car.y < AIR.climbableStep) return null;

  const halfWidth = ramp.width / 2;
  const aside = place.lateral - ramp.lateral;
  const carAside = car.place.lateral - ramp.lateral;
  if (rampOffset(road, ramp, car.place.distance) > ramp.length) {
    return Math.abs(aside) < halfWidth ? { depth: ramp.length + radius - along, nx: pose.tx, nz: pose.tz } : null;
  }
  if (Math.abs(carAside) < halfWidth + RAMP_SIDE_TAPER) return null;
  const side = carAside > 0 ? 1 : -1;
  const depth = halfWidth + radius - aside * side;
  return depth > 0 ? { depth, nx: -pose.tz * side, nz: pose.tx * side } : null;
}

export function findRampContact(track: Track, car: CarState, x: number, z: number, radius: number): WallContact | null {
  for (const ramp of track.definition.ramps) {
    if (ramp.road !== car.place.road) continue;
    const contact = rampContact(track, car, ramp, x, z, radius);
    if (contact && car.vx * contact.nx + car.vz * contact.nz < 0) return contact;
  }
  return null;
}
