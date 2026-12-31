import { expect, it } from 'vitest';
import { PILOTS, spreadBetweenVehicles } from '../../tools/balance/measure';
import { routes, track } from './helpers';

it.each(['goodJumping', 'averageJumping'] as const)(
  'keeps the best and the worst vehicle within four percent when they take the shortcut, %s',
  { timeout: 120_000 },
  (pilot) => {
    expect(spreadBetweenVehicles(track, routes, PILOTS[pilot], 21)).toBeLessThan(0.04);
  },
);
