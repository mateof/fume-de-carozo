import { describe, expect, it } from 'vitest';
import { RaceSession } from '../../src/game/RaceSession';
import { GRID_VEHICLES } from '../../src/garage/appearance';
import { VEHICLES } from '../../src/sim/vehicles';
import { COUNTDOWN_SECONDS, DT } from '../../src/sim/tuning';
import { input, lines, track } from '../sim/helpers';

const options = { difficulty: 'normal', seed: 5, withPlayer: true } as const;

describe('RaceSession', () => {
  it('reaches the same race whatever the refresh rate of the screen', () => {
    const smooth = new RaceSession(track, lines, options);
    const slow = new RaceSession(track, lines, options);
    const full = input({ throttle: 1 });
    while (smooth.state.tick < 600) smooth.advance(1 / 144, full);
    while (slow.state.tick < 600) slow.advance(DT * 2, full);
    while (slow.state.tick > smooth.state.tick) smooth.advance(1 / 144, full);
    expect(smooth.state).toEqual(slow.state);
  });

  it('does not try to catch up after a long stall', () => {
    const session = new RaceSession(track, lines, options);
    session.advance(30, input());
    expect(session.state.tick).toBeLessThanOrEqual(6);
  });

  it('delivers the events of every step it runs in one frame', () => {
    const session = new RaceSession(track, lines, options);
    const seen: string[] = [];
    while (session.state.time < 0.2) {
      seen.push(...session.advance(DT * 4, input()).map((event) => event.type));
      if (session.state.tick > (COUNTDOWN_SECONDS + 1) * 60) break;
    }
    expect(seen.filter((type) => type === 'count')).toHaveLength(COUNTDOWN_SECONDS);
    expect(seen.filter((type) => type === 'go')).toHaveLength(1);
  });

  it('races the same vehicles that the grid shows, or the ones it is given', () => {
    const grid = new RaceSession(track, lines, options);
    expect(grid.state.cars.map(({ vehicle }) => vehicle)).toEqual(GRID_VEHICLES);
    const vehicles = VEHICLES.slice(4);
    const chosen = new RaceSession(track, lines, { ...options, vehicles });
    expect(chosen.state.cars.map(({ vehicle }) => vehicle)).toEqual(vehicles);
  });
});
