import { describe, expect, it } from 'vitest';
import { VEHICLES, type VehicleId } from '../../src/sim/vehicles';
import { WEATHERS, type WeatherId } from '../../src/sim/weather';
import { input, putCar, run, startedRace, track } from './helpers';

const { minTurbo } = track.definition.shortcut;

function fallsInTheWater(vehicle: VehicleId, weather: WeatherId, speed: number, lateral: number, turbo: number): boolean {
  const race = startedRace(1, 3, { vehicles: [vehicle], weather });
  const [car] = race.cars;
  putCar(car, 6, lateral, speed, 0, track.shortcut);
  car.turbo = turbo;
  let splashed = false;
  run(
    race,
    3,
    () => input({ throttle: 1, turbo: turbo > 0 }),
    (events) => (splashed ||= events.some((event) => event.type === 'splash')),
  );
  return splashed;
}

describe.each(WEATHERS)('the gap of the shortcut in %s', (weather) => {
  it.each(VEHICLES)('needs the turbo and %s clears it with what rivals ask for', (vehicle) => {
    for (const [speed, lateral] of [[30, -2], [40, 0], [48, 2]]) {
      expect(fallsInTheWater(vehicle, weather, speed, lateral, minTurbo)).toBe(false);
      expect(fallsInTheWater(vehicle, weather, speed, lateral, 0)).toBe(true);
    }
  });
});
