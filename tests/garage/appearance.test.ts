import { describe, expect, it } from 'vitest';
import { PLAYER_ENTRANT, RIVAL_ENTRANTS } from '../../src/garage/appearance';
import { FIELD_SIZE } from '../../src/sim/ai/field';

describe('entrants', () => {
  it('fill the grid and can be told apart by number, name and paint', () => {
    const entrants = [PLAYER_ENTRANT, ...RIVAL_ENTRANTS];
    expect(entrants).toHaveLength(FIELD_SIZE);
    expect(new Set(entrants.map(({ car }) => car.number)).size).toBe(FIELD_SIZE);
    expect(new Set(entrants.map(({ car }) => car.paint)).size).toBe(FIELD_SIZE);
    expect(new Set(entrants.map(({ driver }) => driver.name)).size).toBe(FIELD_SIZE);
  });
});
