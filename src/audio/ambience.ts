import { forecastGust } from '../atmosphere/gusts';
import { thunderBetween } from '../atmosphere/lightning';
import { clamp, lerp } from '../sim/math';
import { peiraoVello } from '../sim/track/peiraoVello';
import type { TrackDefinition, TrackId } from '../sim/track/types';
import { DT } from '../sim/tuning';
import type { CarState, RaceState } from '../sim/types';
import { type WeatherId, WEATHER_SPECS } from '../sim/weather';
import type { Instrument } from './sounds';

const TRACKS: Record<TrackId, TrackDefinition> = { 'peirao-vello': peiraoVello };
const FOGHORN_EVERY = 17;
const LONGEST_STEP = 0.5;
const OPEN_AIR = 20000;

export interface AmbienceMix {
  bed: number;
  bedAway: number;
  bedPitch: number;
  wind: number;
  windPitch: number;
  crunch: number;
  openness: number;
}

const AMBIENCES: Record<WeatherId, AmbienceMix> = {
  clear: { bed: 0.022, bedAway: 0.014, bedPitch: 420, wind: 0, windPitch: 500, crunch: 0, openness: OPEN_AIR },
  drizzle: { bed: 0.05, bedAway: 0.025, bedPitch: 950, wind: 0, windPitch: 500, crunch: 0, openness: OPEN_AIR },
  storm: { bed: 0.15, bedAway: 0.07, bedPitch: 620, wind: 0.03, windPitch: 380, crunch: 0, openness: OPEN_AIR },
  fog: { bed: 0.02, bedAway: 0.014, bedPitch: 340, wind: 0, windPitch: 500, crunch: 0, openness: 2600 },
  snow: { bed: 0.01, bedAway: 0.008, bedPitch: 300, wind: 0.008, windPitch: 420, crunch: 0.12, openness: 3200 },
  wind: { bed: 0.03, bedAway: 0.02, bedPitch: 500, wind: 0.05, windPitch: 520, crunch: 0, openness: OPEN_AIR },
};

export function ambienceAt(state: RaceState, speed: number): AmbienceMix {
  const mix = AMBIENCES[state.conditions.weather];
  const { coming, blowing } = forecastGust(state.conditions, state.tick);
  return {
    ...mix,
    wind: mix.wind + coming * 0.07 + blowing * 0.1,
    windPitch: lerp(mix.windPitch, 1350, clamp(coming * 0.45 + blowing * 0.55, 0, 1)),
    crunch: mix.crunch * clamp(speed / 22, 0, 1),
  };
}

export function isOverPuddle({ conditions }: RaceState, { place, airborne }: CarState): boolean {
  if (airborne || !WEATHER_SPECS[conditions.weather].puddles) return false;
  return TRACKS[conditions.track].puddles.some(
    ({ road, distance, lateral, radius }) =>
      road === place.road && Math.hypot(place.distance - distance, place.lateral - lateral) < radius,
  );
}

export class WeatherNoises {
  private seconds = 0;
  private untilFoghorn = 5;
  private wet = false;

  constructor(private readonly instrument: Instrument) {}

  update(state: RaceState, car: CarState, speed: number): void {
    const { weather, windSeed } = state.conditions;
    const seconds = state.tick * DT;
    const elapsed = seconds - this.seconds;
    const followed = elapsed > 0 && elapsed < LONGEST_STEP;
    if (followed && weather === 'storm') {
      const strike = thunderBetween(windSeed, this.seconds, seconds);
      if (strike) this.thunder(strike.power);
    }
    if (followed && weather === 'fog') this.foghorn(elapsed);
    this.seconds = seconds;
    const wet = isOverPuddle(state, car);
    if (wet && !this.wet) {
      const force = clamp(speed / 40, 0.2, 1);
      this.instrument.hiss({ from: 1700, to: 420, length: 0.42, volume: 0.5 * force, q: 0.6 });
    }
    this.wet = wet;
  }

  private thunder(power: number): void {
    this.instrument.hiss({ from: 340, to: 55, length: 2.8, volume: 0.85 * power, q: 0.5, type: 'lowpass' });
    this.instrument.tone({ from: 62, to: 31, length: 1.9, volume: 0.32 * power, type: 'sine' });
    this.instrument.hiss({ from: 240, to: 60, length: 1.7, volume: 0.5 * power, q: 0.5, type: 'lowpass', delay: 0.5 });
  }

  private foghorn(elapsed: number): void {
    this.untilFoghorn -= elapsed;
    if (this.untilFoghorn > 0) return;
    this.untilFoghorn = FOGHORN_EVERY;
    this.instrument.tone({ from: 98, to: 95, length: 2.6, volume: 0.13, type: 'sawtooth' });
    this.instrument.tone({ from: 147, to: 143, length: 2.4, volume: 0.05, type: 'triangle' });
  }
}
