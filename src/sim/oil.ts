import { pointAt, roadOf } from './track/locate';
import type { Track } from './track/types';
import { OIL } from './tuning';
import { nextRandom } from './random';
import type { RaceState } from './types';

export function applyOil(track: Track, state: RaceState): void {
  for (const oil of track.definition.oils) {
    const center = pointAt(roadOf(track, oil.road), oil.distance, oil.lateral);
    state.cars.forEach((car, index) => {
      if (car.airborne || car.oilTime > 0 || car.oilImmunity > 0) return;
      if ((car.x - center.x) ** 2 + (car.z - center.z) ** 2 > oil.radius ** 2) return;
      car.oilTime = OIL.duration;
      car.oilImmunity = OIL.duration + OIL.immunity;
      car.oilWobble = nextRandom(state) < 0.5 ? -1 : 1;
      state.events.push({ type: 'oil', car: index });
    });
  }
}
