import type { Handling } from './handling';
import { clamp, lerp, smoothstep, TAU } from './math';
import { nextRandom } from './random';
import type { Track } from './track/types';
import { DT, ENGINE, WIND } from './tuning';
import type { CarState } from './types';
import { atFork } from './vehicle';

export interface Wind {
  x: number;
  z: number;
}

const STILL: Wind = { x: 0, z: 0 };

export function windAt(windSeed: number, tick: number): Wind {
  const time = tick * DT;
  const turn = Math.floor(time / WIND.interval);
  const prevailing = nextRandom({ seed: windSeed }) * TAU;
  const gust = { seed: (windSeed ^ Math.imul(turn + 1, 0x9e3779b1)) | 0 };
  const lasts = lerp(WIND.shortest, WIND.longest, nextRandom(gust));
  const startsAt = nextRandom(gust) * (WIND.interval - lasts);
  const since = time - turn * WIND.interval - startsAt;
  if (since <= 0 || since >= lasts) return STILL;
  const peak = lerp(WIND.weakest, 1, nextRandom(gust));
  const direction = prevailing + (nextRandom(gust) - 0.5) * WIND.veer;
  const strength = peak * smoothstep(0, WIND.rise, since) * smoothstep(0, WIND.rise, lasts - since);
  return { x: Math.cos(direction) * strength, z: Math.sin(direction) * strength };
}

export function pushSideways(track: Track, car: CarState, wind: Wind, handling: Handling): void {
  if (car.place.road === 'shortcut' || atFork(track, car)) return;
  const sideX = -Math.sin(car.heading);
  const sideZ = Math.cos(car.heading);
  const exposure = clamp(Math.hypot(car.vx, car.vz) / ENGINE.topSpeed, 0, 1) * (car.airborne ? WIND.airShare : 1);
  const push = (wind.x * sideX + wind.z * sideZ) * handling.gust * exposure * DT;
  car.vx += sideX * push;
  car.vz += sideZ * push;
}
