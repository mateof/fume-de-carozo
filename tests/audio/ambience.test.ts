import { describe, expect, it, vi } from 'vitest';
import { forecastGust } from '../../src/atmosphere/gusts';
import { strikeOf } from '../../src/atmosphere/lightning';
import { ambienceAt, WeatherNoises } from '../../src/audio/ambience';
import type { HissOptions } from '../../src/audio/sounds';
import { createRace } from '../../src/sim/race';
import { buildTrack } from '../../src/sim/track/buildTrack';
import { placeOnRoad, pointAt } from '../../src/sim/track/locate';
import { peiraoVello } from '../../src/sim/track/peiraoVello';
import type { PuddleDefinition } from '../../src/sim/track/types';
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
  for (state.tick = 1; state.tick < seconds * TICK_RATE; state.tick += 1) noises.update(track, state, state.cars[0], 0);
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

  it('splashes on the puddles the simulation puts on the road, and only in the storm', () => {
    const splashes = (weather: WeatherId, puddle: PuddleDefinition, share: number): number => {
      const state = raceIn(weather);
      const [car] = state.cars;
      const { x, y, z } = pointAt(track.main, puddle.distance, puddle.lateral + puddle.radius * share);
      Object.assign(car, { x, y, z, airborne: false, place: placeOnRoad(track.main, x, z, null) });
      const hiss = vi.fn();
      new WeatherNoises({ tone: () => {}, hiss }).update(track, state, car, 30);
      return hiss.mock.calls.length;
    };
    for (const puddle of peiraoVello.puddles) {
      expect(splashes('storm', puddle, 0.8)).toBe(1);
      expect(splashes('storm', puddle, 1.25)).toBe(0);
      expect(splashes('drizzle', puddle, 0)).toBe(0);
    }
  });
});
