import { describe, expect, it } from 'vitest';
import { createField, FIELD_SIZE, fieldInputs, paceField } from '../../src/sim/ai/field';
import { createRace, IDLE_INPUT, stepRace } from '../../src/sim/race';
import { TICK_RATE } from '../../src/sim/tuning';
import { VEHICLES } from '../../src/sim/vehicles';
import { speedOf } from '../../src/sim/vehicle';
import { WEATHERS } from '../../src/sim/weather';
import { TRACK_IDS } from '../../src/sim/track/types';
import { courseOf } from './helpers';

describe.each(TRACK_IDS)('a field of different vehicles on %s', (id) => {
  const { track, routes } = courseOf(id);

  it.each(WEATHERS.map((weather, round) => ({ weather, round })))(
    'finishes in $weather without anyone stopped for long',
    ({ weather, round }) => {
      const vehicles = Array.from({ length: FIELD_SIZE }, (_, slot) => VEHICLES[(round * 5 + slot) % VEHICLES.length]);
      const field = createField(round % 2 === 0 ? 'hard' : 'easy', round, null);
      const race = createRace(track, { seed: round, cars: FIELD_SIZE, vehicles, weather });
      const lines = paceField(routes, race);
      const stopped = new Array<number>(FIELD_SIZE).fill(0);
      let longestStop = 0;
      while (race.phase !== 'finished' && race.tick < TICK_RATE * 180) {
        stepRace(track, race, fieldInputs(track, lines, race, field, IDLE_INPUT));
        if (race.phase !== 'racing') continue;
        race.cars.forEach((car, index) => {
          stopped[index] = speedOf(car) < 3 ? stopped[index] + 1 : 0;
          longestStop = Math.max(longestStop, stopped[index] / TICK_RATE);
        });
      }
      expect(race.phase).toBe('finished');
      expect(longestStop).toBeLessThan(4);
    },
  );
});
