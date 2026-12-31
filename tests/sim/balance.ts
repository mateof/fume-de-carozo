import { describe, expect, it } from 'vitest';
import { type TimeShares, PILOTS, sharesIn, spreadOf } from '../../tools/balance/measure';
import { WEATHERS, type WeatherId } from '../../src/sim/weather';
import { routes, track } from './helpers';

const SEEDS = [21, 22, 23];
const LONGEST_CASE = 120_000;
const WIDEST_SPREAD = 0.03;

export function describeBalance(pilot: keyof typeof PILOTS): void {
  const known = new Map<string, TimeShares>();
  const measure = (weather: WeatherId, seed: number): TimeShares => {
    const key = `${weather} ${seed}`;
    const shares = known.get(key) ?? sharesIn(track, routes, PILOTS[pilot], weather, seed);
    known.set(key, shares);
    return shares;
  };

  describe(`a driver of the kind ${pilot}`, () => {
    it.each(WEATHERS.flatMap((weather) => SEEDS.map((seed) => [weather, seed] as const)))(
      'finishes with every vehicle in %s, seed %i',
      (weather, seed) => {
        for (const share of measure(weather, seed).values()) expect(share).toBeLessThan(Infinity);
      },
      LONGEST_CASE,
    );

    it(
      'keeps the best and the worst vehicle within three percent',
      () => {
        const all = WEATHERS.flatMap((weather) => SEEDS.map((seed) => measure(weather, seed)));
        expect(spreadOf(all)).toBeLessThan(WIDEST_SPREAD);
      },
      LONGEST_CASE,
    );
  });
}
