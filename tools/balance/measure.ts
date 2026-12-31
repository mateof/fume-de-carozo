import { createDriver, decideInput } from '../../src/sim/ai/driver';
import { buildRoutes, paceRoutes, type Routes } from '../../src/sim/ai/drivingLine';
import { skillFor, type DriverSkill } from '../../src/sim/ai/skill';
import { handlingOf } from '../../src/sim/handling';
import { createRace, stepRace } from '../../src/sim/race';
import { buildTrack } from '../../src/sim/track/buildTrack';
import { TRACKS } from '../../src/sim/track/catalog';
import type { Track, TrackId } from '../../src/sim/track/types';
import { TICK_RATE } from '../../src/sim/tuning';
import { VEHICLES, type VehicleId } from '../../src/sim/vehicles';
import { WEATHERS, type WeatherId } from '../../src/sim/weather';

export const MOST_ON_ONE_TRACK = 0.06;
export const MOST_OVER_THE_SEASON = 0.03;
export const MOST_TRACKS_WON = 0.5;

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

export function timesOfVehicles(track: Track, routes: Routes, skill: DriverSkill, seed: number): number[][] {
  return WEATHERS.map((weather) => VEHICLES.map((vehicle) => raceAlone(track, routes, vehicle, weather, skill, seed).time));
}

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function sharesOf(times: number[][]): VehicleShares {
  const shares = VEHICLES.map((vehicle, index) => [vehicle, mean(times.map((field) => field[index] / mean(field)))]);
  return Object.fromEntries(shares) as VehicleShares;
}

export function sharesOfVehicles(track: Track, routes: Routes, skill: DriverSkill, seed: number): VehicleShares {
  return sharesOf(timesOfVehicles(track, routes, skill, seed));
}

export interface TrackBalance {
  road: VehicleShares;
  shortcut: VehicleShares;
  gained: number;
}

export function balanceOf(id: TrackId, seed: number): TrackBalance {
  const track = buildTrack(TRACKS[id]);
  const routes = buildRoutes(track);
  const road = timesOfVehicles(track, routes, PILOTS.average, seed);
  const shortcut = timesOfVehicles(track, routes, PILOTS.averageJumping, seed);
  return { road: sharesOf(road), shortcut: sharesOf(shortcut), gained: mean(road.flat()) - mean(shortcut.flat()) };
}

export function spreadOver(tracks: VehicleShares[]): number {
  const means = VEHICLES.map((vehicle) => tracks.reduce((sum, shares) => sum + shares[vehicle], 0) / tracks.length);
  return Math.max(...means) - Math.min(...means);
}

export function mostWins(tracks: VehicleShares[]): { vehicle: VehicleId; wins: number } {
  const winners = tracks.map((shares) => VEHICLES.reduce((best, vehicle) => (shares[vehicle] < shares[best] ? vehicle : best)));
  const wins = VEHICLES.map((vehicle) => ({ vehicle, wins: winners.filter((winner) => winner === vehicle).length }));
  return wins.reduce((most, each) => (each.wins > most.wins ? each : most));
}

export function spreadBetweenVehicles(track: Track, routes: Routes, skill: DriverSkill, seed: number): number {
  return spreadOver([sharesOfVehicles(track, routes, skill, seed)]);
}
