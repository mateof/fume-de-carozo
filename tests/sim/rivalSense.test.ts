import { describe, expect, it } from 'vitest';
import { createDriver, decideInput } from '../../src/sim/ai/driver';
import { buildRoutes, paceRoutes, type Routes } from '../../src/sim/ai/drivingLine';
import { paceField } from '../../src/sim/ai/field';
import { skillFor } from '../../src/sim/ai/skill';
import { handlingOf } from '../../src/sim/handling';
import { createRace, stepRace } from '../../src/sim/race';
import { buildTrack } from '../../src/sim/track/buildTrack';
import { type MovingObstacle, type PuddleDefinition, TRACK_IDS } from '../../src/sim/track/types';
import { DT } from '../../src/sim/tuning';
import type { CarInput } from '../../src/sim/types';
import { speedOf } from '../../src/sim/vehicle';
import { VEHICLES, type VehicleId } from '../../src/sim/vehicles';
import type { WeatherId } from '../../src/sim/weather';
import { courseOf, putCar, routes, startedRace, track } from './helpers';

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

describe('rivals on the other tracks', () => {
  const cabo = courseOf('estrada-do-cabo');
  const estate = courseOf('bertoa');

  function allowedSpeed({ track: on, routes: way }: typeof cabo, distance: number, time: number): number {
    const race = startedRace(1, 1, { weather: 'clear' }, on);
    race.tick = Math.round(time / DT);
    const lines = paceRoutes(way, handlingOf('lura', 'clear'));
    putCar(race.cars[0], distance, 0, 40, 0, on.main);
    for (let speed = 60; speed > 5; speed -= 0.5) {
      race.cars[0].vx *= speed / Math.max(speedOf(race.cars[0]), 0.1);
      race.cars[0].vz *= speed / Math.max(speedOf(race.cars[0]), 0.1);
      if (decideInput(on, lines, race, createDriver({ ...EXPERT }, 1), 0).throttle > 0) return speed;
    }
    return 0;
  }

  function slowsForTheSurge(course: typeof cabo, distance: number): boolean {
    const { period, phase, wet } = course.track.definition.patches[0].tide!;
    const strike = (1 - phase) * period;
    return allowedSpeed(course, distance, strike + wet * 0.2) < allowedSpeed(course, distance, strike - wet);
  }

  it('slow down for a surge that will be on the road when they arrive, also just past the finish line', () => {
    const [surge] = cabo.track.definition.patches;
    expect(slowsForTheSurge(cabo, surge.from + 6)).toBe(true);
    const moved = { ...surge, from: 4, to: 40, lateral: 0, width: 24 };
    const line = buildTrack({ ...cabo.track.definition, patches: [moved] });
    const course = { track: line, routes: buildRoutes(line) };
    expect(slowsForTheSurge(course, line.main.length - 6)).toBe(true);
    expect(slowsForTheSurge(course, 90)).toBe(false);
  });

  it('pass in front of the truck on the side that its trailer leaves free', () => {
    const truck = estate.track.definition.obstacles.find(({ kind }) => kind === 'truck') as MovingObstacle;
    const lines = paceRoutes(estate.routes, handlingOf('lura', 'clear'));
    const besides = lines.main.points.filter(({ roadDistance }) => Math.abs(roadDistance - truck.distance) < 6);
    const race = startedRace(1, 1, { weather: 'clear' }, estate.track);
    const secondsAway = 0.6;
    race.tick = Math.round(((1.5 - truck.phase) * truck.period - secondsAway) / DT);
    putCar(race.cars[0], truck.distance - secondsAway * 40, truck.toLateral, 40, 0, estate.track.main);
    const driver = createDriver(EXPERT, 1);
    decideInput(estate.track, lines, race, driver, 0);
    for (const { lateral } of besides) expect(lateral).toBeGreaterThan(truck.toLateral + truck.radius);
    const shifted = { ...lines, main: { ...lines.main, points: lines.main.points.map((point) => ({ ...point, lateral: truck.toLateral - 2 })) } };
    decideInput(estate.track, shifted, race, driver, 0);
    expect(driver.offset).toBeGreaterThan(0);
  });

  it('take the corners of a dirt road more slowly than the same corners on asphalt', () => {
    const paved = buildTrack({ ...estate.track.definition, patches: [] });
    const pace = (routesOfTrack: Routes): number[] => {
      const [{ from, to }] = estate.track.definition.patches;
      const { points } = paceRoutes(routesOfTrack, handlingOf('lura', 'clear')).main;
      return points.filter(({ roadDistance }) => roadDistance > from && roadDistance < to).map(({ speed }) => speed);
    };
    expect(Math.min(...pace(estate.routes))).toBeLessThan(Math.min(...pace(buildRoutes(paved))) - 1);
  });
});

describe('the turbo that rivals keep for the jump', () => {
  it.each(TRACK_IDS)('is enough to take the shortcut of %s in every lap', (id) => {
    const course = courseOf(id);
    const driver = createDriver({ ...EXPERT, shortcut: 1 }, 3);
    const race = createRace(course.track, { seed: 3, cars: 1, vehicles: ['horreo'], weather: 'clear' });
    const lines = paceRoutes(course.routes, handlingOf('horreo', 'clear'));
    const jumped = new Set<number>();
    while (race.phase !== 'finished') {
      stepRace(course.track, race, [decideInput(course.track, lines, race, driver, 0)]);
      const [{ place, lap }] = race.cars;
      if (place.road === 'shortcut' && place.distance > course.track.definition.shortcut.gap.to) jumped.add(lap);
    }
    expect(jumped.size).toBe(3);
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
