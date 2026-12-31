import { expect, it } from 'vitest';
import { TRACK_IDS } from '../../src/sim/track/types';
import { PILOTS, sharesOfVehicles, spreadOver } from '../../tools/balance/measure';
import { courseOf } from './helpers';

it('keeps every vehicle within three percent over all the tracks for an average driver', { timeout: 60_000 }, () => {
  const shares = TRACK_IDS.map(courseOf).map(({ track, routes }) => sharesOfVehicles(track, routes, PILOTS.average, 1));
  expect(spreadOver(shares)).toBeLessThan(0.03);
});
