import { expect, it } from 'vitest';
import { PILOTS, spreadBetweenVehicles } from '../../tools/balance/measure';
import { routes, track } from './helpers';

it.each(['good', 'average'] as const)(
  'keeps the best and the worst vehicle within four percent for a %s driver on the main road',
  { timeout: 120_000 },
  (pilot) => {
    expect(spreadBetweenVehicles(track, routes, PILOTS[pilot], 21)).toBeLessThan(0.04);
  },
);
