import { describe, expect, it } from 'vitest';
import { createField, FIELD_SIZE, fieldInputs, paceField } from '../../src/sim/ai/field';
import { handlingOf } from '../../src/sim/handling';
import { angleDelta } from '../../src/sim/math';
import { isInPuddle } from '../../src/sim/puddles';
import { WIND } from '../../src/sim/tuning';
import { createRace, IDLE_INPUT, stepRace, type RaceOptions } from '../../src/sim/race';
import type { PuddleDefinition } from '../../src/sim/track/types';
import type { RaceState } from '../../src/sim/types';
import { VEHICLES, type VehicleId } from '../../src/sim/vehicles';
import { speedOf } from '../../src/sim/vehicle';
import { WEATHERS, type WeatherId } from '../../src/sim/weather';
import { pushSideways, windAt } from '../../src/sim/wind';
import { PILOTS } from '../../tools/balance/measure';
import { createDriver, decideInput } from '../../src/sim/ai/driver';
import { paceRoutes } from '../../src/sim/ai/drivingLine';
import { input, putCar, routes, run, startedRace, track } from './helpers';

const MIXED = VEHICLES.slice(0, FIELD_SIZE);

describe('puddles', () => {
  const [puddle] = track.definition.puddles;

  function crossed(weather: WeatherId, steer: number, vehicle: VehicleId = 'lura'): { turned: number; speed: number; slip: number } {
    const race = startedRace(1, 1, { vehicles: [vehicle], weather });
    const [car] = race.cars;
    putCar(car, puddle.distance - puddle.radius, puddle.lateral, 40);
    const from = car.heading;
    run(race, 0.14, () => input({ throttle: 1, steer }));
    const slip = Math.abs(angleDelta(Math.atan2(car.vz, car.vx), car.heading));
    return { turned: Math.abs(angleDelta(from, car.heading)), speed: speedOf(car), slip };
  }

  it('only fill in a storm', () => {
    WEATHERS.forEach((weather) => {
      expect(handlingOf('lura', weather).soaked !== null).toBe(weather === 'storm');
    });
  });

  it('take away some turn and some speed without spinning the car', () => {
    const dry = crossed('drizzle', 1);
    const wet = crossed('storm', 1);
    expect(wet.turned).toBeLessThan(dry.turned * 0.85);
    expect(crossed('storm', 0).speed).toBeLessThan(crossed('drizzle', 0).speed - 1);
    expect(wet.speed).toBeGreaterThan(dry.speed * 0.85);
    expect(crossed('storm', 0).slip).toBeLessThan(0.05);
  });

  it('slow down a car that slides through them', () => {
    const slid = (weather: WeatherId, puddles: PuddleDefinition[]): number => {
      const course = { ...track, definition: { ...track.definition, puddles } };
      const race = startedRace(1, 1, { weather });
      const [car] = race.cars;
      putCar(car, puddle.distance - puddle.radius, puddle.lateral, 40);
      for (let tick = 0; tick < 9; tick++) stepRace(course, race, [input({ throttle: 1, steer: 1, drift: true })]);
      expect(car.drift.direction).toBe(1);
      return speedOf(car);
    };
    expect(slid('storm', track.definition.puddles)).toBeLessThan(slid('storm', []) - 1);
  });

  it('hardly bother the boat', () => {
    expect(crossed('storm', 1, 'dorna').turned).toBeGreaterThan(crossed('storm', 1).turned * 1.1);
    expect(crossed('storm', 0, 'dorna').speed).toBeGreaterThan(crossed('storm', 0).speed);
  });

  it('are driven around by a good rival, but only when they are full', () => {
    const soaked = (weather: WeatherId): number => {
      const driver = createDriver(PILOTS.good, 1);
      const race = createRace(track, { seed: 1, cars: 1, laps: 1, weather });
      const lines = paceRoutes(routes, handlingOf('lura', weather));
      let ticks = 0;
      while (race.phase !== 'finished') {
        stepRace(track, race, [decideInput(track, lines, race, driver, 0)]);
        if (isInPuddle(track, race.cars[0])) ticks += 1;
      }
      return ticks;
    };
    expect(soaked('storm')).toBeLessThan(soaked('drizzle') * 0.8);
  });
});

describe('wind', () => {
  const strengths = Array.from({ length: 60 * 60 }, (_, tick) => {
    const { x, z } = windAt(9, tick);
    return Math.hypot(x, z);
  });

  it('comes in gusts with calm between them and never above its limit', () => {
    expect(Math.max(...strengths)).toBeGreaterThan(0.6);
    expect(Math.max(...strengths)).toBeLessThanOrEqual(1);
    expect(strengths.filter((strength) => strength === 0).length).toBeGreaterThan(strengths.length * 0.3);
  });

  it('grows and fades without jumps', () => {
    strengths.slice(1).forEach((strength, index) => {
      expect(Math.abs(strength - strengths[index])).toBeLessThan(0.06);
    });
  });

  it('gives the same gust for the same seed and moment, in any order', () => {
    const later = windAt(9, 1234);
    windAt(3, 50);
    expect(windAt(9, 1234)).toEqual(later);
    const moments = Array.from({ length: 600 }, (_, tick) => tick);
    expect(moments.some((tick) => windAt(9, tick).x !== windAt(10, tick).x)).toBe(true);
  });

  it('keeps its own seed when oil spends the seed of the race', () => {
    const race = startedRace(1, 5, { weather: 'wind' });
    const [oil] = track.definition.oils;
    putCar(race.cars[0], oil.distance - 3, oil.lateral, 40);
    run(race, 0.2, () => input());
    expect(race.seed).not.toBe(5);
    expect(race.conditions.windSeed).toBe(5);
  });

  function shove(vehicle: VehicleId, speed: number, airborne = false, road = track.main): number {
    const race = startedRace(1, 1, { vehicles: [vehicle], weather: 'wind' });
    const [car] = race.cars;
    putCar(car, 30, 0, speed, 0, road);
    car.airborne = airborne;
    const { vx, vz } = car;
    pushSideways(track, car, { x: -Math.sin(car.heading), z: Math.cos(car.heading) }, handlingOf(vehicle, 'wind'));
    return Math.hypot(car.vx - vx, car.vz - vz);
  }

  it('pushes a light vehicle more than a heavy one, less in the air and nothing when still', () => {
    expect(shove('carretilla', 40)).toBeCloseTo(shove('horreo', 40) * 2, 6);
    expect(shove('lura', 40, true)).toBeCloseTo(shove('lura', 40) * WIND.airShare, 6);
    expect(shove('lura', 20)).toBeCloseTo(shove('lura', 40) / 2, 6);
    expect(shove('lura', 0)).toBe(0);
  });

  it('leaves the shortcut sheltered so that no gust decides a jump', () => {
    expect(shove('carretilla', 40, false, track.shortcut)).toBe(0);
    expect(shove('carretilla', 40, true, track.shortcut)).toBe(0);
  });

  function carriedAway(options: Partial<RaceOptions>, prepare?: (race: RaceState) => void): { x: number; z: number } {
    const race = startedRace(1, 5, options);
    prepare?.(race);
    race.tick = 400;
    putCar(race.cars[0], 1600, 0, 47);
    run(race, 2.5, () => input({ throttle: 1 }));
    return { x: race.cars[0].x, z: race.cars[0].z };
  }
  const apart = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);

  it('moves a car more than a metre if nobody corrects it during a crosswind', () => {
    const calm = carriedAway({ weather: 'drizzle' });
    const moved = Array.from({ length: 12 }, (_, windSeed) => apart(carriedAway({ weather: 'wind', windSeed }), calm));
    expect(moved.filter((metres) => metres > 1).length).toBeGreaterThan(3);
    expect(Math.max(...moved)).toBeLessThan(6);
  });

  it('changes the course with the seed of the wind and not with the seed of the race', () => {
    const spendSeedOnOil = (race: RaceState): void => {
      const fresh = structuredClone(race.cars[0]);
      const [oil] = track.definition.oils;
      putCar(race.cars[0], oil.distance - 3, oil.lateral, 40);
      run(race, 0.2, () => input());
      expect(race.seed).not.toBe(5);
      race.cars[0] = fresh;
    };
    const windy = carriedAway({ weather: 'wind', windSeed: 2 });
    expect(carriedAway({ weather: 'wind', windSeed: 2 }, spendSeedOnOil)).toEqual(windy);
    const others = [3, 4, 6].map((windSeed) => apart(carriedAway({ weather: 'wind', windSeed }), windy));
    expect(Math.max(...others)).toBeGreaterThan(0.5);
  });
});

describe('a saved race', () => {
  it.each<WeatherId>(['storm', 'wind'])('ends the same after loading it halfway through %s', (weather) => {
    const field = createField('hard', 5, null);
    const race = createRace(track, { seed: 5, cars: FIELD_SIZE, vehicles: MIXED, weather, windSeed: 77, laps: 1 });
    const finish = (state: RaceState, drivers: typeof field, until: number): void => {
      const lines = paceField(routes, state);
      while (state.phase !== 'finished' && state.tick < until) {
        stepRace(track, state, fieldInputs(track, lines, state, drivers, IDLE_INPUT));
      }
    };
    finish(race, field, 1200);
    const savedRace = JSON.parse(JSON.stringify(race)) as RaceState;
    const savedField = JSON.parse(JSON.stringify(field)) as typeof field;
    finish(race, field, 6000);
    finish(savedRace, savedField, 6000);
    expect(race.phase).toBe('finished');
    expect(JSON.stringify(savedRace)).toBe(JSON.stringify(race));
  });
});
