import { describe, expect, it } from 'vitest';
import { createField, FIELD_SIZE, fieldInputs, PLAYER_SLOT } from '../../src/sim/ai/field';
import { createDriver, decideInput } from '../../src/sim/ai/driver';
import { DIFFICULTIES, skillFor, type Difficulty } from '../../src/sim/ai/skill';
import { createRace, IDLE_INPUT, stepRace } from '../../src/sim/race';
import { positionOf, standings } from '../../src/sim/standings';
import { ENGINE, TICK_RATE, TURBO } from '../../src/sim/tuning';
import type { CarInput, RaceState, SimEvent } from '../../src/sim/types';
import { speedOf } from '../../src/sim/vehicle';
import { input, lines, putCar, run, startedRace, track } from './helpers';

const LIMIT_TICKS = 60 * 180;
const fieldLines = new Array(FIELD_SIZE).fill(lines);

function raceField(
  difficulty: Difficulty,
  seed: number,
  watch?: (race: RaceState) => void,
  ticks = LIMIT_TICKS,
): RaceState {
  const field = createField(difficulty, seed, null);
  const race = createRace(track, { seed, cars: FIELD_SIZE });
  while (race.phase !== 'finished' && race.tick < ticks) {
    stepRace(track, race, fieldInputs(track, fieldLines, race, field, IDLE_INPUT));
    watch?.(race);
  }
  return race;
}

function soloTime(adjust: (wanted: CarInput) => CarInput, shortcut = 0): number {
  const driver = createDriver({ ...skillFor(1), shortcut }, 3);
  const race = createRace(track, { seed: 1, cars: 1 });
  while (race.phase !== 'finished' && race.tick < LIMIT_TICKS) {
    stepRace(track, race, [adjust(decideInput(track, lines, race, driver, 0))]);
  }
  return race.cars[0].finishedAt ?? Infinity;
}

const SEEDS = [1, 2, 3, 4, 5, 6];

interface FieldReport {
  races: RaceState[];
  longestStop: number;
  fastest: number;
  average: number;
}

const reports = new Map<Difficulty, FieldReport>();

function reportOf(difficulty: Difficulty): FieldReport {
  const known = reports.get(difficulty);
  if (known) return known;
  let longestStop = 0;
  let fastest = 0;
  const races = SEEDS.map((seed) => {
    const slowFor = new Array<number>(FIELD_SIZE).fill(0);
    return raceField(difficulty, seed, (state) => {
      if (state.phase !== 'racing') return;
      state.cars.forEach((car, index) => {
        slowFor[index] = speedOf(car) < 3 ? slowFor[index] + 1 : 0;
        longestStop = Math.max(longestStop, slowFor[index] / TICK_RATE);
        if (!car.airborne) fastest = Math.max(fastest, speedOf(car));
      });
    });
  });
  const finishes = races.flatMap((race) => race.cars.map((car) => car.finishedAt ?? Infinity));
  const average = finishes.reduce((sum, time) => sum + time, 0) / finishes.length;
  const report = { races, longestStop, fastest, average };
  reports.set(difficulty, report);
  return report;
}

describe('countdown', () => {
  it('counts three, two, one and holds every car until the start', () => {
    const race = createRace(track, { seed: 1, cars: 2 });
    const counts: number[] = [];
    const { x } = race.cars[0];
    while (race.phase === 'countdown') {
      stepRace(track, race, [input({ throttle: 1 })]);
      race.events.forEach((event) => event.type === 'count' && counts.push(event.remaining));
    }
    expect(counts).toEqual([3, 2, 1]);
    expect(race.cars[0].x).toBe(x);
    expect(race.time).toBe(0);
  });
});

describe('determinism', () => {
  it('repeats the same race with the same seed', () => {
    const first = raceField('hard', 11, undefined, 3000);
    const second = raceField('hard', 11, undefined, 3000);
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
  });

  it('changes with another seed', () => {
    const first = raceField('hard', 11, undefined, 1500);
    const second = raceField('hard', 12, undefined, 1500);
    expect(JSON.stringify(first.cars)).not.toBe(JSON.stringify(second.cars));
  });

  it('continues the same from a state that was saved as text and loaded again', () => {
    const field = createField('normal', 5, null);
    const race = createRace(track, { seed: 5, cars: FIELD_SIZE });
    const advance = (state: RaceState, drivers: typeof field, ticks: number): void => {
      for (let i = 0; i < ticks; i++) {
        stepRace(track, state, fieldInputs(track, fieldLines, state, drivers, IDLE_INPUT));
      }
    };
    advance(race, field, 1200);
    const savedRace = JSON.parse(JSON.stringify(race)) as RaceState;
    const savedField = JSON.parse(JSON.stringify(field)) as typeof field;
    advance(race, field, 600);
    advance(savedRace, savedField, 600);
    expect(JSON.stringify(savedRace)).toBe(JSON.stringify(race));
  });
});

describe('rivals', () => {
  it.each(DIFFICULTIES)('all finish on %s with every seed, never stuck for long', (difficulty) => {
    const { races, longestStop, fastest } = reportOf(difficulty);
    races.forEach((race) => expect(race.phase).toBe('finished'));
    expect(longestStop).toBeLessThan(4);
    expect(fastest).toBeLessThan(ENGINE.topSpeed * TURBO.topSpeedFactor * 1.2);
  });

  it('are faster the harder the race', () => {
    expect(reportOf('easy').average).toBeGreaterThan(reportOf('normal').average + 4);
    expect(reportOf('normal').average).toBeGreaterThan(reportOf('hard').average + 4);
  });

  it('jump, drift, use turbo and take the shortcut', () => {
    const seen = new Set<SimEvent['type']>();
    let shortcutUsed = false;
    raceField('hard', 2, (state) => {
      state.events.forEach((event) => seen.add(event.type));
      shortcutUsed ||= state.cars.some((car) => car.place.road === 'shortcut' && car.place.distance > 120);
    });
    expect([...seen]).toEqual(expect.arrayContaining(['driftBoost', 'turboStart', 'takeoff', 'landing']));
    expect(shortcutUsed).toBe(true);
  });

  it('leave the player slot to the player', () => {
    const field = createField('easy', 1, PLAYER_SLOT);
    expect(field.filter((driver) => driver === null)).toHaveLength(1);
    expect(field[PLAYER_SLOT]).toBeNull();
  });
});

describe('balance', () => {
  const full = soloTime((wanted) => wanted);

  it('makes drifting faster than not drifting, but not decisive', () => {
    const gain = soloTime((wanted) => ({ ...wanted, drift: false })) - full;
    expect(gain).toBeGreaterThan(2);
    expect(gain).toBeLessThan(full * 0.12);
  });

  it('makes turbo worth using, but not decisive', () => {
    const gain = soloTime((wanted) => ({ ...wanted, turbo: false })) - full;
    expect(gain).toBeGreaterThan(3);
    expect(gain).toBeLessThan(full * 0.12);
  });

  it('pays the risk of the shortcut with a small gain', () => {
    const gain = full - soloTime((wanted) => wanted, 1);
    expect(gain).toBeGreaterThan(2);
    expect(gain).toBeLessThan(full * 0.1);
  });
});

describe('laps', () => {
  it('do not count for a player who drives back and forth over the finish line', () => {
    const race = startedRace();
    const [car] = race.cars;
    run(race, 1.6, () => input({ throttle: 1 }));
    expect(car.lap).toBe(1);
    for (let i = 0; i < 6; i++) {
      putCar(car, 8, 0, 30, Math.PI);
      run(race, 0.6, () => input({ throttle: 1 }));
      putCar(car, -8, 0, 30);
      run(race, 0.6, () => input({ throttle: 1 }));
    }
    expect(car.lap).toBe(1);
    expect(car.finishedAt).toBeNull();
  });

  it('are not won by a player who skips gates by cutting across the map', () => {
    const field = createField('easy', 4, PLAYER_SLOT);
    const race = createRace(track, { seed: 4, cars: FIELD_SIZE });
    const cheater = race.cars[PLAYER_SLOT];
    while (race.cars.some((car, index) => index !== PLAYER_SLOT && car.finishedAt === null)) {
      stepRace(track, race, fieldInputs(track, fieldLines, race, field, input({ throttle: 1 })));
      if (race.phase === 'racing' && race.tick % 120 === 0) putCar(cheater, race.tick % 240 === 0 ? 1540 : 100, 0, 45);
      expect(race.tick).toBeLessThan(LIMIT_TICKS);
    }
    expect(cheater.finishedAt).toBeNull();
    expect(cheater.lap).toBeLessThanOrEqual(1);
    expect(positionOf(race, PLAYER_SLOT)).toBe(FIELD_SIZE);
  });

  it('keep the progress of a car between its last gate and the next one', () => {
    const race = startedRace();
    const [car] = race.cars;
    run(race, 1.6, () => input({ throttle: 1 }));
    putCar(car, 900, 0, 20);
    run(race, 0.1, () => input());
    expect(car.progress).toBeLessThanOrEqual(track.definition.gates[1]);
  });

  it('order the field by finish time first and progress later', () => {
    const race = startedRace(4);
    race.cars.forEach((car, index) => (car.progress = index * 10));
    race.cars[0].finishedAt = 90;
    race.cars[1].finishedAt = 80;
    expect(standings(race)).toEqual([1, 0, 3, 2]);
  });

  it('warn a car that goes the wrong way and stop warning when it turns around', () => {
    const race = startedRace();
    const [car] = race.cars;
    putCar(car, 160, 0, 30, Math.PI);
    run(race, 1, () => input({ throttle: 1 }));
    expect(car.wrongWay).toBe(true);
    putCar(car, 160, 0, 30);
    run(race, 0.1, () => input({ throttle: 1 }));
    expect(car.wrongWay).toBe(false);
  });

  it('warn only the cars that take the shortcut backwards', () => {
    const warned = (turn: number): boolean => {
      const race = startedRace();
      const [car] = race.cars;
      putCar(car, turn === 0 ? 10 : 160, 0, 25, turn, track.shortcut);
      let seen = false;
      run(race, 1.1, () => {
        seen ||= car.wrongWay;
        return input({ throttle: 0.5 });
      });
      return seen;
    };
    expect(warned(Math.PI)).toBe(true);
    expect(warned(0)).toBe(false);
  });
});
