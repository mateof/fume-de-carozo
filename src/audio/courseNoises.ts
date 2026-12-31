import { wrap } from '../sim/math';
import { sweepsAcross } from '../sim/obstacles';
import { patchUnder, sinceStrike } from '../sim/patches';
import { TRACKS } from '../sim/track/catalog';
import type { MovingObstacle } from '../sim/track/types';
import { DT } from '../sim/tuning';
import type { CarState, RaceState } from '../sim/types';
import type { Instrument } from './sounds';

const HEARING = 75;
const BEEP_EVERY = 0.62;
const BELL_LENGTH = 1.4;

export function isReversing({ kind, period, phase }: MovingObstacle, time: number): boolean {
  return kind === 'truck' && wrap(time / period + phase, 1) < 0.5;
}

export function isRinging(obstacle: MovingObstacle, time: number): boolean {
  const { period, phase } = obstacle;
  return sweepsAcross(obstacle) && wrap(time + phase * period, period / 2) < BELL_LENGTH;
}

function closeness(car: CarState, distance: number): number {
  return car.place.road === 'main' ? Math.max(0, 1 - Math.abs(car.place.distance - distance) / HEARING) : 0;
}

export function isOnLooseGround({ conditions, tick }: RaceState, { place, airborne, onVerge }: CarState): boolean {
  if (airborne) return false;
  const kind = patchUnder({ definition: TRACKS[conditions.track] }, place, tick * DT)?.kind;
  return onVerge || kind === 'dirt' || kind === 'sand';
}

export class CourseNoises {
  private time = 0;

  constructor(private readonly instrument: Instrument) {}

  update({ conditions, tick }: RaceState, car: CarState): void {
    const time = tick * DT;
    const before = this.time;
    this.time = time;
    if (time <= before) return;
    const { obstacles, patches } = TRACKS[conditions.track];
    for (const obstacle of obstacles) {
      if (!('period' in obstacle)) continue;
      const near = closeness(car, obstacle.distance);
      const beeps = Math.floor(time / BEEP_EVERY) !== Math.floor(before / BEEP_EVERY);
      if (near <= 0 || !beeps) continue;
      if (isReversing(obstacle, time)) this.instrument.tone({ from: 1180, length: 0.24, volume: 0.1 * near, type: 'square' });
      if (isRinging(obstacle, time)) this.instrument.tone({ from: 1660, length: 0.5, volume: 0.16 * near, type: 'triangle' });
    }
    for (const { tide, from, to } of patches) {
      if (!tide || sinceStrike(tide, time) >= sinceStrike(tide, before)) continue;
      const near = closeness(car, (from + to) / 2);
      if (near > 0) this.surge(near);
    }
  }

  private surge(near: number): void {
    this.instrument.hiss({ from: 300, to: 90, length: 1.5, volume: 0.6 * near, q: 0.5, type: 'lowpass' });
    this.instrument.hiss({ from: 2400, to: 500, length: 1.7, volume: 0.34 * near, q: 0.5, delay: 0.12 });
  }
}
