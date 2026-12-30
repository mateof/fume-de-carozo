import { angleDelta } from '../sim/math';
import { TICK_RATE, WIND } from '../sim/tuning';
import type { RaceConditions, RaceState } from '../sim/types';
import { WEATHER_SPECS } from '../sim/weather';
import { type Wind, windAt } from '../sim/wind';

export const GUST_NOTICE = 1.2;

export interface GustForecast {
  blowing: number;
  coming: number;
  direction: number;
}

export interface GustArrow {
  angle: number;
  strength: number;
  blowing: boolean;
}

const CALM: GustForecast = { blowing: 0, coming: 0, direction: 0 };
const NOTICE_STEPS = 6;

const strengthOf = ({ x, z }: Wind): number => Math.hypot(x, z);

export function forecastGust({ weather, windSeed }: RaceConditions, tick: number): GustForecast {
  if (WEATHER_SPECS[weather].gust <= 0) return CALM;
  const now = windAt(windSeed, tick);
  const ahead = Array.from({ length: NOTICE_STEPS }, (_, step) =>
    windAt(windSeed, tick + ((step + 1) / NOTICE_STEPS) * GUST_NOTICE * TICK_RATE),
  );
  const strongest = [now, ...ahead].reduce((best, wind) => (strengthOf(wind) > strengthOf(best) ? wind : best));
  const source = strengthOf(now) > 0 ? now : strongest;
  return {
    blowing: strengthOf(now),
    coming: strengthOf(strongest),
    direction: strengthOf(source) > 0 ? Math.atan2(source.z, source.x) : 0,
  };
}

export function gustArrow(state: RaceState, car: number): GustArrow | null {
  const { blowing, coming, direction } = forecastGust(state.conditions, state.tick);
  if (coming <= 0) return null;
  return { angle: angleDelta(state.cars[car].heading, direction), strength: coming, blowing: blowing > 0 };
}

export function firstGustDirection(windSeed: number): number {
  const step = TICK_RATE / 5;
  for (let tick = 0; tick <= WIND.interval * TICK_RATE; tick += step) {
    const wind = windAt(windSeed, tick);
    if (strengthOf(wind) > 0) return Math.atan2(wind.z, wind.x);
  }
  return 0;
}
