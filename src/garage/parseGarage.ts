import { VEHICLES } from '../sim/vehicles';
import { type Entrant, HELMETS, PLAYER_ENTRANT, STRIPES } from './appearance';
import { keepLetters } from './names';
import { PAINTS } from './paints';

export const LOWEST_NUMBER = 1;
export const HIGHEST_NUMBER = 99;

const PAINT_VALUES: readonly number[] = Object.values(PAINTS);

type Saved = Record<string, unknown>;

const saved = (value: unknown): Saved => (typeof value === 'object' && value !== null ? (value as Saved) : {});

function known<T>(value: unknown, options: readonly T[], fallback: T): T {
  return options.find((option) => option === value) ?? fallback;
}

function numberOr(value: unknown, fallback: number): number {
  const valid = Number.isInteger(value) && Number(value) >= LOWEST_NUMBER && Number(value) <= HIGHEST_NUMBER;
  return valid ? Number(value) : fallback;
}

export function parseGarage(value: unknown): Entrant {
  const { car: baseCar, driver: baseDriver } = PLAYER_ENTRANT;
  const garage = saved(value);
  const car = saved(garage.car);
  const driver = saved(garage.driver);
  const paint = (wanted: unknown, fallback: number): number => known(wanted, PAINT_VALUES, fallback);
  return {
    car: {
      vehicle: known(car.vehicle, VEHICLES, baseCar.vehicle),
      paint: paint(car.paint, baseCar.paint),
      stripe: known(car.stripe, STRIPES, baseCar.stripe),
      stripePaint: paint(car.stripePaint, baseCar.stripePaint),
      trim: paint(car.trim, baseCar.trim),
      number: numberOr(car.number, baseCar.number),
    },
    driver: {
      name: typeof driver.name === 'string' ? keepLetters(driver.name).trim() : baseDriver.name,
      helmet: known(driver.helmet, HELMETS, baseDriver.helmet),
      helmetPaint: paint(driver.helmetPaint, baseDriver.helmetPaint),
      helmetAccent: paint(driver.helmetAccent, baseDriver.helmetAccent),
      suit: paint(driver.suit, baseDriver.suit),
    },
  };
}
