import { describe, expect, it } from 'vitest';
import { handlingOf } from '../../src/sim/handling';
import { angleDelta, clamp } from '../../src/sim/math';
import { recommendedTurbo } from '../../src/sim/shortcut';
import type { CarState } from '../../src/sim/types';
import { speedOf } from '../../src/sim/vehicle';
import { VEHICLES, type VehicleId } from '../../src/sim/vehicles';
import { WEATHERS, type WeatherId } from '../../src/sim/weather';
import { buildTrack } from '../../src/sim/track/buildTrack';
import { TRACKS } from '../../src/sim/track/catalog';
import { placeOnRoad, pointAt } from '../../src/sim/track/locate';
import { type Track, TRACK_IDS } from '../../src/sim/track/types';
import { input, putCar, run, startedRace } from './helpers';

function towards(track: Track, car: CarState, lateral: number): number {
  const { distance } = placeOnRoad(track.shortcut, car.x, car.z, null);
  if (car.airborne || distance > track.definition.shortcut.gap.from) return 0;
  const aim = pointAt(track.shortcut, distance + 12 + speedOf(car) * 0.1, lateral);
  return clamp(angleDelta(car.heading, Math.atan2(aim.z - car.z, aim.x - car.x)) * 4, -1, 1);
}

function fallsInTheWater(
  track: Track,
  vehicle: VehicleId,
  weather: WeatherId,
  speed: number,
  lateral: number,
  turbo: number,
): boolean {
  const race = startedRace(1, 3, { vehicles: [vehicle], weather }, track);
  const [car] = race.cars;
  putCar(car, 6, lateral, speed, 0, track.shortcut);
  car.turbo = turbo;
  let splashed = false;
  run(
    race,
    3,
    () => input({ throttle: 1, turbo: turbo > 0, steer: towards(track, car, lateral * 0.6) }),
    (events) => (splashed ||= events.some((event) => event.type === 'splash')),
    track,
  );
  return splashed;
}

describe.each(TRACK_IDS.flatMap((id) => WEATHERS.map((weather) => [id, weather] as const)))('the gap of the shortcut of %s in %s', (id, weather) => {
  const track = buildTrack(TRACKS[id]);
  const { minTurbo } = track.definition.shortcut;

  it.each(VEHICLES)('needs the turbo and %s clears it with what rivals ask for', (vehicle) => {
    for (const [speed, lateral] of [[30, -3], [40, 0], [48, 3]]) {
      expect(fallsInTheWater(track, vehicle, weather, speed, lateral, minTurbo)).toBe(false);
      expect(fallsInTheWater(track, vehicle, weather, speed, lateral, recommendedTurbo(track, handlingOf(vehicle, weather)))).toBe(false);
      expect(fallsInTheWater(track, vehicle, weather, speed, lateral, 0)).toBe(true);
    }
  });
});
