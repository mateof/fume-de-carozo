import { createDriver, decideInput } from '../../src/sim/ai/driver';
import { paceRoutes, type Routes } from '../../src/sim/ai/drivingLine';
import { skillFor, type DriverSkill } from '../../src/sim/ai/skill';
import { handlingOf } from '../../src/sim/handling';
import { createRace, stepRace } from '../../src/sim/race';
import type { Track } from '../../src/sim/track/types';
import { TICK_RATE } from '../../src/sim/tuning';
import { VEHICLES, type VehicleId } from '../../src/sim/vehicles';
import { WEATHERS, type WeatherId } from '../../src/sim/weather';

const LIMIT_TICKS = TICK_RATE * 240;

export const PILOTS = {
  good: { ...skillFor(1), shortcut: 0 },
  average: { ...skillFor(0.5), shortcut: 0 },
  goodJumping: { ...skillFor(1), shortcut: 1 },
  averageJumping: { ...skillFor(0.5), shortcut: 1 },
} satisfies Record<string, DriverSkill>;

export interface SoloResult {
  time: number;
  falls: number;
}

export function raceAlone(
  track: Track,
  routes: Routes,
  vehicle: VehicleId,
  weather: WeatherId,
  skill: DriverSkill,
  seed: number,
): SoloResult {
  const driver = createDriver(skill, seed);
  const race = createRace(track, { seed, cars: 1, vehicles: [vehicle], weather });
  const lines = paceRoutes(routes, handlingOf(vehicle, weather));
  let falls = 0;
  while (race.phase !== 'finished' && race.tick < LIMIT_TICKS) {
    stepRace(track, race, [decideInput(track, lines, race, driver, 0)]);
    falls += race.events.filter((event) => event.type === 'splash').length;
  }
  return { time: race.cars[0].finishedAt ?? Infinity, falls };
}

export type VehicleShares = Record<VehicleId, number>;

export function sharesOfVehicles(track: Track, routes: Routes, skill: DriverSkill, seed: number): VehicleShares {
  const shares = Object.fromEntries(VEHICLES.map((vehicle) => [vehicle, 0])) as VehicleShares;
  for (const weather of WEATHERS) {
    const times = VEHICLES.map((vehicle) => raceAlone(track, routes, vehicle, weather, skill, seed).time);
    const average = times.reduce((sum, time) => sum + time, 0) / times.length;
    VEHICLES.forEach((vehicle, index) => (shares[vehicle] += times[index] / average / WEATHERS.length));
  }
  return shares;
}

export function spreadOver(tracks: VehicleShares[]): number {
  const means = VEHICLES.map((vehicle) => tracks.reduce((sum, shares) => sum + shares[vehicle], 0) / tracks.length);
  return Math.max(...means) - Math.min(...means);
}

export function spreadBetweenVehicles(track: Track, routes: Routes, skill: DriverSkill, seed: number): number {
  return spreadOver([sharesOfVehicles(track, routes, skill, seed)]);
}
