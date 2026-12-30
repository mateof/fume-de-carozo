import { describe, expect, it } from 'vitest';
import { GRID_VEHICLES, PLAYER_ENTRANT, RIVAL_ENTRANTS } from '../../src/garage/appearance';
import { FIELD_SIZE, PLAYER_SLOT } from '../../src/sim/ai/field';

describe('entrants', () => {
  it('fill the grid and can be told apart by number, name and paint', () => {
    const entrants = [PLAYER_ENTRANT, ...RIVAL_ENTRANTS];
    expect(entrants).toHaveLength(FIELD_SIZE);
    expect(new Set(entrants.map(({ car }) => car.number)).size).toBe(FIELD_SIZE);
    expect(new Set(entrants.map(({ car }) => car.paint)).size).toBe(FIELD_SIZE);
    expect(new Set(entrants.map(({ driver }) => driver.name)).size).toBe(FIELD_SIZE);
  });

  it('drive the vehicle that suits each rival, and nobody repeats', () => {
    expect(Object.fromEntries(RIVAL_ENTRANTS.map(({ car, driver }) => [driver.name, car.vehicle]))).toEqual({
      Uxía: 'tractor',
      Breixo: 'centola',
      Sabela: 'dorna',
      Roi: 'carro',
      Antía: 'furgoneta',
      Brais: 'pota',
      Xiana: 'motocarro',
    });
    expect(new Set(GRID_VEHICLES).size).toBe(FIELD_SIZE);
    expect(GRID_VEHICLES[PLAYER_SLOT]).toBe('lura');
  });
});
