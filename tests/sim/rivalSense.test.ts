import { describe, expect, it } from 'vitest';
import { createDriver, decideInput } from '../../src/sim/ai/driver';
import { paceRoutes } from '../../src/sim/ai/drivingLine';
import { paceField } from '../../src/sim/ai/field';
import { skillFor } from '../../src/sim/ai/skill';
import { handlingOf } from '../../src/sim/handling';
import { createRace, stepRace } from '../../src/sim/race';
import type { PuddleDefinition } from '../../src/sim/track/types';
import type { CarInput } from '../../src/sim/types';
import { VEHICLES, type VehicleId } from '../../src/sim/vehicles';
import type { WeatherId } from '../../src/sim/weather';
import { putCar, routes, startedRace, track } from './helpers';

const EXPERT = { ...skillFor(1), wander: 0 };

describe('rivals', () => {
  it('each follow the pace of their own vehicle', () => {
    const race = createRace(track, { seed: 1, cars: 3, vehicles: ['lura', 'furgoneta', 'elevadora'], weather: 'snow' });
    const paced = paceField(routes, race);
    race.cars.forEach(({ vehicle }, index) => {
      expect(paced[index]).toEqual(paceRoutes(routes, handlingOf(vehicle, 'snow')));
    });
    expect(paced[1]).not.toEqual(paced[2]);
  });

  it('see the oil later in fog', () => {
    const [oil] = track.definition.oils;
    const offsetBefore = (weather: WeatherId, metres: number): number => {
      const race = startedRace(1, 1, { weather });
      const lines = paceRoutes(routes, handlingOf('lura', weather));
      putCar(race.cars[0], oil.distance - metres, oil.lateral, 40);
      const driver = createDriver(EXPERT, 1);
      decideInput(track, lines, race, driver, 0);
      return Math.abs(driver.offset);
    };
    expect(offsetBefore('drizzle', 36)).toBeGreaterThan(0);
    expect(offsetBefore('fog', 36)).toBe(0);
    expect(offsetBefore('fog', 20)).toBeGreaterThan(0);
  });

  it('brake in a corner when they cannot go around a puddle', () => {
    const decided = (puddles: PuddleDefinition[]): CarInput => {
      const course = { ...track, definition: { ...track.definition, puddles } };
      const race = startedRace(1, 1, { weather: 'storm' });
      const lines = paceRoutes(routes, handlingOf('lura', 'storm'));
      const corner = lines.main.points[Math.round(690 / lines.main.spacing)];
      putCar(race.cars[0], 686, corner.lateral, corner.speed);
      return decideInput(course, lines, race, createDriver(EXPERT, 1), 0);
    };
    expect(decided([]).brake).toBe(0);
    expect(decided([{ road: 'main', distance: 700, lateral: 0, radius: 12 }]).brake).toBeGreaterThan(0);
  });
});

describe('the jump of the rivals', () => {
  it('waits to spend the turbo until the car is centred and straight, unless the ramp is already close', () => {
    const boosts = (distance: number, lateral: number, turn: number): boolean => {
      const race = startedRace(1, 1, { weather: 'snow' });
      putCar(race.cars[0], distance, lateral, 45, turn, track.shortcut);
      const driver = { ...createDriver(EXPERT, 1), route: 'shortcut' as const };
      return decideInput(track, paceRoutes(routes, handlingOf('lura', 'snow')), race, driver, 0).turbo;
    };
    expect(boosts(20, 0, 0)).toBe(true);
    expect(boosts(20, -3, 0)).toBe(false);
    expect(boosts(20, 0, 0.2)).toBe(false);
    expect(boosts(50, -3, 0.2)).toBe(true);
  });

  it('is only tried with the turbo that the vehicle needs', () => {
    const chosen = (vehicle: VehicleId, turbo: number): string => {
      const race = startedRace(1, 1, { vehicles: [vehicle] });
      putCar(race.cars[0], track.definition.shortcut.leavesAt - 40, 0, 40);
      race.cars[0].turbo = turbo;
      const driver = createDriver({ ...EXPERT, shortcut: 1 }, 1);
      decideInput(track, paceRoutes(routes, handlingOf(vehicle, 'drizzle')), race, driver, 0);
      return driver.route;
    };
    expect(chosen('horreo', 0.45)).toBe('shortcut');
    expect(chosen('lura', 0.45)).toBe('main');
    expect(chosen('motocarro', 0.55)).toBe('main');
  });

  it.each([
    { weather: 'snow', level: 0.5 },
    { weather: 'snow', level: 1 },
    { weather: 'storm', level: 0.5 },
    { weather: 'storm', level: 1 },
  ] as const)('never ends in the water in $weather for a driver of level $level alone', ({ weather, level }) => {
    let jumps = 0;
    let falls = 0;
    VEHICLES.forEach((vehicle, index) => {
      const driver = createDriver({ ...skillFor(level), shortcut: 1 }, index + 40);
      const race = createRace(track, { seed: index, cars: 1, laps: 2, vehicles: [vehicle], weather });
      const lines = paceRoutes(routes, handlingOf(vehicle, weather));
      let route = driver.route;
      while (race.phase !== 'finished') {
        stepRace(track, race, [decideInput(track, lines, race, driver, 0)]);
        if (driver.route !== route && driver.route === 'shortcut') jumps += 1;
        route = driver.route;
        falls += race.events.filter((event) => event.type === 'splash').length;
      }
    });
    expect(jumps).toBeGreaterThan(VEHICLES.length);
    expect(falls).toBe(0);
  });
});
