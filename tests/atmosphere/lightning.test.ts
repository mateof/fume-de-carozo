import { describe, expect, it } from 'vitest';
import { flashAt, flashSeen, strikeOf, thunderBetween } from '../../src/atmosphere/lightning';
import type { WeatherId } from '../../src/sim/weather';

const SEEDS = [1, 7, 42, -9, 123456];
const FRAME = 1 / 60;

describe('lightning', () => {
  it('never strikes twice within 5 seconds', () => {
    for (const seed of SEEDS) {
      for (let turn = 0; turn < 60; turn++) {
        expect(strikeOf(seed, turn + 1).at - strikeOf(seed, turn).at).toBeGreaterThan(5);
      }
    }
  });

  it('is heard between 1 and 2 seconds after it is seen', () => {
    for (const seed of SEEDS) {
      for (let turn = 0; turn < 60; turn++) {
        const { at, thunderAt } = strikeOf(seed, turn);
        expect(thunderAt - at).toBeGreaterThanOrEqual(1);
        expect(thunderAt - at).toBeLessThanOrEqual(2);
      }
    }
  });

  it('brightens gradually instead of blinking', () => {
    for (const seed of SEEDS) {
      for (let seconds = 0; seconds < 60; seconds += FRAME) {
        const step = Math.abs(flashAt(seed, seconds + FRAME) - flashAt(seed, seconds));
        expect(step).toBeLessThan(0.25);
        expect(flashAt(seed, seconds)).toBeLessThanOrEqual(1);
      }
    }
  });

  it('thunders exactly once for every strike, whatever the frame rate', () => {
    for (const step of [FRAME, 0.05, 0.31]) {
      let heard = 0;
      for (let frame = 0; frame * step < 90; frame++) {
        if (thunderBetween(7, frame * step, (frame + 1) * step)) heard += 1;
      }
      expect(heard).toBe(10);
    }
  });

  it('never flashes with reduced motion, and only in a storm without it', () => {
    const brightest = (weather: WeatherId, calm: boolean): number => {
      const conditions = { track: 'peirao-vello', weather, windSeed: 7 } as const;
      return Math.max(...Array.from({ length: 60 / FRAME }, (_, frame) => flashSeen(conditions, frame * FRAME, calm)));
    };
    expect(brightest('storm', true)).toBe(0);
    expect(brightest('storm', false)).toBeGreaterThan(0.4);
    expect(brightest('drizzle', false)).toBe(0);
  });
});
