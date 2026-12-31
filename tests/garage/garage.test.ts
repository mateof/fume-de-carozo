import { describe, expect, it } from 'vitest';
import { type Entrant, PLAYER_ENTRANT, RIVAL_ENTRANTS } from '../../src/garage/appearance';
import { gridWith, vehiclesOf } from '../../src/garage/grid';
import { keepLetters, nextName } from '../../src/garage/names';
import { lookAlike, PAINTS } from '../../src/garage/paints';
import { parseGarage } from '../../src/garage/parseGarage';
import { PLAYER_SLOT } from '../../src/sim/ai/field';
import { VEHICLES } from '../../src/sim/vehicles';

const player = (car: Partial<Entrant['car']>): Entrant => ({ ...PLAYER_ENTRANT, car: { ...PLAYER_ENTRANT.car, ...car } });
const rivalsAgainst = (entrant: Entrant): Entrant[] => gridWith(entrant).filter((_, slot) => slot !== PLAYER_SLOT);

describe('grid', () => {
  it.each(VEHICLES)('never repeats a vehicle when the player drives the %s', (vehicle) => {
    const grid = gridWith(player({ vehicle }));
    expect(grid[PLAYER_SLOT].car.vehicle).toBe(vehicle);
    expect(new Set(vehiclesOf(grid)).size).toBe(grid.length);
  });

  it('changes only the rival whose vehicle was taken', () => {
    const rivals = rivalsAgainst(player({ vehicle: 'tractor' }));
    expect(rivals.map(({ car }, index) => car.vehicle !== RIVAL_ENTRANTS[index].car.vehicle)).toEqual(
      RIVAL_ENTRANTS.map(({ driver }) => driver.name === 'Uxía'),
    );
  });

  it.each(Object.values(PAINTS))('gives another colour to the rival whose colour was taken (%i)', (paint) => {
    const grid = gridWith(player({ paint }));
    grid.forEach(({ car }, slot) => {
      if (slot !== PLAYER_SLOT) expect(lookAlike(car.paint, paint)).toBe(false);
    });
    const colours = grid.map(({ car }) => car.paint);
    expect(colours.some((one, slot) => colours.slice(slot + 1).some((other) => lookAlike(one, other)))).toBe(false);
  });

  it.each(RIVAL_ENTRANTS.map((rival) => [rival.driver.name, rival] as const))(
    'never turns %s into the car the player starts with after taking everything from them',
    (name, { car: taken }) => {
      const heir = rivalsAgainst(player(taken)).find(({ driver }) => driver.name === name);
      const { car: first } = PLAYER_ENTRANT;
      expect(heir?.car.vehicle).not.toBe(first.vehicle);
      expect(heir?.car.number).not.toBe(first.number);
      expect(lookAlike(heir?.car.paint ?? 0, first.paint)).toBe(false);
    },
  );

  it('never repeats a number', () => {
    const numbers = gridWith(player({ number: 23 })).map(({ car }) => car.number);
    expect(new Set(numbers).size).toBe(numbers.length);
  });
});

describe('driver name', () => {
  it.each([
    ['  Uxía  ', 'Uxía '],
    ['Bernardiño Longo', 'Bernardiño'],
    ['<b>Ana</b>7', 'bAnab'],
    ["O'Brien", "O'Brien"],
  ])('turns %j into %j', (typed, kept) => expect(keepLetters(typed)).toBe(kept));

  it('goes through names that fit and no rival has', () => {
    const seen = new Set<string>();
    for (let name = nextName(''); !seen.has(name); name = nextName(name)) seen.add(name);
    expect(seen.size).toBeGreaterThan(8);
    for (const name of seen) {
      expect(keepLetters(name)).toBe(name);
      expect(RIVAL_ENTRANTS.map(({ driver }) => driver.name)).not.toContain(name);
    }
  });
});

describe('saved garage', () => {
  it('drops only what it does not understand', () => {
    const garage = parseGarage({
      car: { vehicle: 'pota', paint: 12, stripe: 'zigzag', trim: PAINTS.red, number: 100 },
      driver: { name: 7, helmet: 'halves', suit: PAINTS.blue },
    });
    expect(garage.car).toEqual({ ...PLAYER_ENTRANT.car, vehicle: 'pota', trim: PAINTS.red });
    expect(garage.driver).toEqual({ ...PLAYER_ENTRANT.driver, helmet: 'halves', suit: PAINTS.blue });
  });

  it.each([0, -3, 1.5, '7', null])('does not accept %j as a number', (number) => {
    expect(parseGarage({ car: { number } }).car.number).toBe(PLAYER_ENTRANT.car.number);
  });
});
