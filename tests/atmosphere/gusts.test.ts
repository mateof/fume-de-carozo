import { describe, expect, it } from 'vitest';
import { firstGustDirection, forecastGust, GUST_NOTICE, gustArrow } from '../../src/atmosphere/gusts';
import { createRace } from '../../src/sim/race';
import { buildTrack } from '../../src/sim/track/buildTrack';
import { peiraoVello } from '../../src/sim/track/peiraoVello';
import { TICK_RATE } from '../../src/sim/tuning';
import type { RaceConditions } from '../../src/sim/types';
import { WEATHERS } from '../../src/sim/weather';
import { windAt } from '../../src/sim/wind';

const track = buildTrack(peiraoVello);
const windy: RaceConditions = { track: 'peirao-vello', weather: 'wind', windSeed: 21 };
const MINUTE = 60 * TICK_RATE;
const blows = (tick: number): boolean => Math.hypot(windAt(windy.windSeed, tick).x, windAt(windy.windSeed, tick).z) > 0;

describe('gusts', () => {
  it('are announced 1.2 seconds before the first push, and not much earlier', () => {
    let starts = 0;
    for (let tick = 1; tick < MINUTE; tick++) {
      if (!blows(tick) || blows(tick - 1)) continue;
      starts += 1;
      expect(forecastGust(windy, tick - GUST_NOTICE * TICK_RATE + 1).coming).toBeGreaterThan(0);
      const early = tick - GUST_NOTICE * TICK_RATE - 2;
      if (!blows(early)) expect(forecastGust(windy, early).coming).toBe(0);
    }
    expect(starts).toBeGreaterThan(5);
  });

  it('report the strength and direction of the simulated wind while they blow', () => {
    for (let tick = 0; tick < MINUTE; tick += 7) {
      if (!blows(tick)) continue;
      const { x, z } = windAt(windy.windSeed, tick);
      const { blowing, direction } = forecastGust(windy, tick);
      expect(blowing).toBeCloseTo(Math.hypot(x, z), 10);
      expect(Math.cos(direction) * blowing).toBeCloseTo(x, 10);
      expect(Math.sin(direction) * blowing).toBeCloseTo(z, 10);
    }
  });

  it('are never announced in weather that does not push the cars', () => {
    for (const weather of WEATHERS.filter((name) => name !== 'wind')) {
      for (let tick = 0; tick < MINUTE; tick += 30) {
        expect(forecastGust({ ...windy, weather }, tick).coming).toBe(0);
      }
    }
  });

  it('point the arrow relative to where the car is heading', () => {
    const state = createRace(track, { seed: 1, cars: 1, weather: 'wind', windSeed: windy.windSeed });
    while (!blows(state.tick)) state.tick += 1;
    state.cars[0].heading = forecastGust(state.conditions, state.tick).direction - Math.PI / 2;
    const arrow = gustArrow(state, 0);
    expect(arrow?.angle).toBeCloseTo(Math.PI / 2, 6);
    expect(arrow?.blowing).toBe(true);
    state.conditions.weather = 'clear';
    expect(gustArrow(state, 0)).toBeNull();
  });

  it('know the direction of the first one before it comes', () => {
    let tick = 0;
    while (!blows(tick)) tick += 1;
    const { direction } = forecastGust(windy, tick);
    expect(Math.cos(firstGustDirection(windy.windSeed) - direction)).toBeCloseTo(1, 6);
  });
});
