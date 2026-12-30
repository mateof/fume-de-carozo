import { expect, it } from 'vitest';
import { VEHICLES } from '../../src/sim/vehicles';
import { WEATHERS } from '../../src/sim/weather';
import { PILOTS, raceAlone } from '../../tools/balance/measure';
import { routes, track } from './helpers';

it('keeps the best and the worst vehicle within four percent over every weather', () => {
  const shares = new Map(VEHICLES.map((vehicle) => [vehicle, 0]));
  for (const weather of WEATHERS) {
    const times = VEHICLES.map((vehicle) => raceAlone(track, routes, vehicle, weather, PILOTS.good, 1).time);
    const average = times.reduce((sum, time) => sum + time, 0) / times.length;
    VEHICLES.forEach((vehicle, index) => {
      shares.set(vehicle, shares.get(vehicle)! + times[index] / average / WEATHERS.length);
    });
  }
  const means = [...shares.values()];
  expect(Math.max(...means) - Math.min(...means)).toBeLessThan(0.04);
});
