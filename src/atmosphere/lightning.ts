import { clamp, lerp, smoothstep } from '../sim/math';
import { nextRandom } from '../sim/random';
import type { RaceConditions } from '../sim/types';

const INTERVAL = 9;
const LATEST_START = 3.5;
const RISE = 0.14;
const FADE = 0.7;

export interface Strike {
  at: number;
  thunderAt: number;
  power: number;
}

export function strikeOf(seed: number, turn: number): Strike {
  const random = { seed: (seed ^ Math.imul(turn + 1, 0x7f4a7c15)) | 0 };
  const at = turn * INTERVAL + nextRandom(random) * LATEST_START;
  return { at, thunderAt: at + 1 + nextRandom(random), power: lerp(0.55, 1, nextRandom(random)) };
}

export function flashAt(seed: number, seconds: number): number {
  const { at, power } = strikeOf(seed, Math.floor(seconds / INTERVAL));
  const since = seconds - at;
  if (since <= 0 || since >= RISE + FADE) return 0;
  return power * smoothstep(0, RISE, since) * clamp(1 - (since - RISE) / FADE, 0, 1);
}

export function flashSeen({ weather, windSeed }: RaceConditions, seconds: number, calm: boolean): number {
  return weather === 'storm' && !calm ? flashAt(windSeed, seconds) : 0;
}

export function thunderBetween(seed: number, from: number, to: number): Strike | null {
  const turn = Math.floor(to / INTERVAL);
  for (const candidate of [turn, turn - 1]) {
    if (candidate < 0) continue;
    const strike = strikeOf(seed, candidate);
    if (strike.thunderAt > from && strike.thunderAt <= to) return strike;
  }
  return null;
}
