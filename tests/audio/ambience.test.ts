import { describe, expect, it } from 'vitest';
import { forecastGust } from '../../src/atmosphere/gusts';
import { strikeOf } from '../../src/atmosphere/lightning';
import { ambienceAt, isOverPuddle, WeatherNoises } from '../../src/audio/ambience';
import type { HissOptions } from '../../src/audio/sounds';
import { createRace } from '../../src/sim/race';
import { isInPuddle } from '../../src/sim/puddles';
import { buildTrack } from '../../src/sim/track/buildTrack';
import { placeOnRoad, pointAt } from '../../src/sim/track/locate';
import { peiraoVello } from '../../src/sim/track/peiraoVello';
import { TICK_RATE } from '../../src/sim/tuning';
import type { RaceState } from '../../src/sim/types';
import type { WeatherId } from '../../src/sim/weather';

const track = buildTrack(peiraoVello);
const raceIn = (weather: WeatherId): RaceState => createRace(track, { seed: 1, cars: 1, weather, windSeed: 7 });

function thunderTicks(state: RaceState, seconds: number): number[] {
  const heard: number[] = [];
  const hiss = ({ delay = 0 }: HissOptions): void => {
    if (delay === 0) heard.push(state.tick);
  };
  const noises = new WeatherNoises({ tone: () => {}, hiss });
  for (state.tick = 1; state.tick < seconds * TICK_RATE; state.tick += 1) noises.update(state, state.cars[0], 0);
  return heard;
}

describe('ambience', () => {
  it('keeps the rain of the original drizzle', () => {
    expect(ambienceAt(raceIn('drizzle'), 30)).toMatchObject({ bed: 0.05, bedAway: 0.025, bedPitch: 950, wind: 0, crunch: 0 });
  });

  it('whistles before the gust pushes and louder while it blows', () => {
    const state = raceIn('wind');
    while (forecastGust(state.conditions, state.tick).coming > 0) state.tick += 1;
    const quiet = ambienceAt(state, 0);
    while (forecastGust(state.conditions, state.tick).coming === 0) state.tick += 1;
    const warning = ambienceAt(state, 0);
    while (forecastGust(state.conditions, state.tick).blowing < 0.5) state.tick += 1;
    const gust = ambienceAt(state, 0);
    expect(warning.wind).toBeGreaterThan(quiet.wind);
    expect(warning.windPitch).toBeGreaterThan(quiet.windPitch);
    expect(gust.wind).toBeGreaterThan(warning.wind);
  });

  it('muffles everything in fog and snow and crunches only on snow', () => {
    const [clear, fog, snow] = [ambienceAt(raceIn('clear'), 30), ambienceAt(raceIn('fog'), 30), ambienceAt(raceIn('snow'), 30)];
    expect(fog.openness).toBeLessThan(clear.openness);
    expect(snow.openness).toBeLessThan(clear.openness);
    expect(snow.crunch).toBeGreaterThan(0);
    expect(fog.crunch + clear.crunch).toBe(0);
  });

  it('thunders after each flash of the storm and in no other weather', () => {
    const heard = thunderTicks(raceIn('storm'), 40);
    const expected = Array.from({ length: 5 }, (_, turn) => strikeOf(7, turn).thunderAt).filter((at) => at < 39.9);
    expect(heard).toHaveLength(expected.length);
    heard.forEach((tick, index) => expect(Math.abs(tick / TICK_RATE - expected[index])).toBeLessThan(0.02));
    expect(thunderTicks(raceIn('drizzle'), 40)).toHaveLength(0);
  });

  it('hears the same puddles the simulation puts on the road', () => {
    const state = raceIn('storm');
    const [car] = state.cars;
    for (const puddle of peiraoVello.puddles) {
      for (const share of [0, 0.8, 1.25]) {
        const { x, y, z } = pointAt(track.main, puddle.distance, puddle.lateral + puddle.radius * share);
        Object.assign(car, { x, y, z, airborne: false, place: placeOnRoad(track.main, x, z, null) });
        expect(isOverPuddle(state, car)).toBe(isInPuddle(track, car));
      }
    }
    state.conditions.weather = 'drizzle';
    expect(isOverPuddle(state, car)).toBe(false);
  });
});
