import { describe, expect, it } from 'vitest';
import { ATTRIBUTES, measureVehicle, ratingsOf, TOP_RATING } from '../../src/garage/ratings';
import { type VehicleId, VEHICLES } from '../../src/sim/vehicles';

const CHARACTER: Record<VehicleId, [number, number, number, number]> = {
  lura: [3, 3, 3, 3],
  centola: [5, 2, 3, 2],
  tractor: [2, 5, 2, 3],
  tractorino: [2, 3, 5, 2],
  carretilla: [3, 5, 3, 1],
  elevadora: [1, 4, 5, 2],
  carro: [2, 2, 3, 5],
  furgoneta: [5, 3, 1, 3],
  dorna: [3, 2, 4, 3],
  horreo: [4, 1, 2, 5],
  motocarro: [3, 4, 4, 1],
  pota: [3, 3, 2, 4],
};

describe('ratings', () => {
  it.each(VEHICLES)('measured in the simulation, stay within one kernel of the character of the %s', (vehicle) => {
    ATTRIBUTES.forEach((attribute, index) => {
      expect(Math.abs(ratingsOf(vehicle)[attribute] - CHARACTER[vehicle][index]), attribute).toBeLessThanOrEqual(1);
    });
  });

  it.each(ATTRIBUTES)('gives a better measure of %s at least as many kernels, from one to five', (attribute) => {
    const rated = VEHICLES.map((vehicle) => ({
      measure: measureVehicle(vehicle)[attribute],
      rating: ratingsOf(vehicle)[attribute],
    })).sort((one, other) => one.measure - other.measure);
    rated.slice(1).forEach(({ rating }, index) => expect(rating).toBeGreaterThanOrEqual(rated[index].rating));
    expect(rated[0].rating).toBe(1);
    expect(rated.at(-1)?.rating).toBe(TOP_RATING);
  });
});
