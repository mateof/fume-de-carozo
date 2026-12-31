import { pointAt, roadOf } from './track/locate';
import type { Track } from './track/types';
import type { CarState } from './types';

export function isInPuddle(track: Track, car: CarState): boolean {
  if (car.airborne) return false;
  return track.definition.puddles.some((puddle) => {
    if (puddle.road !== car.place.road) return false;
    const center = pointAt(roadOf(track, puddle.road), puddle.distance, puddle.lateral);
    return (car.x - center.x) ** 2 + (car.z - center.z) ** 2 < puddle.radius ** 2;
  });
}
