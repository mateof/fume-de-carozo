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

export type TimeShares = Map<VehicleId, number>;

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function timesIn(track: Track, routes: Routes, skill: DriverSkill, weather: WeatherId, seed: number): number[] {
  return VEHICLES.map((vehicle) => raceAlone(track, routes, vehicle, weather, skill, seed).time);
}

function sharesOf(times: number[]): TimeShares {
  const average = mean(times);
  return new Map(VEHICLES.map((vehicle, index) => [vehicle, times[index] / average]));
}

export function sharesIn(track: Track, routes: Routes, skill: DriverSkill, weather: WeatherId, seed: number): TimeShares {
  return sharesOf(timesIn(track, routes, skill, weather, seed));
}

function averageOf(measures: readonly TimeShares[]): TimeShares {
  return new Map(VEHICLES.map((vehicle) => [vehicle, mean(measures.map((shares) => shares.get(vehicle) ?? Infinity))]));
}

export function spreadOf(measures: readonly TimeShares[]): number {
  const averages = [...averageOf(measures).values()];
  return Math.max(...averages) - Math.min(...averages);
}

export function mostWins(tracks: readonly TimeShares[]): { vehicle: VehicleId; wins: number } {
  const winners = tracks.map((shares) => VEHICLES.reduce((best, vehicle) => (shares.get(vehicle)! < shares.get(best)! ? vehicle : best)));
  const wins = VEHICLES.map((vehicle) => ({ vehicle, wins: winners.filter((winner) => winner === vehicle).length }));
  return wins.reduce((most, each) => (each.wins > most.wins ? each : most));
}

export interface TrackBalance {
  road: TimeShares;
  shortcut: TimeShares;
  gained: number;
}

export function balanceOf(id: TrackId, seed: number): TrackBalance {
  const track = buildTrack(TRACKS[id]);
  const routes = buildRoutes(track);
  const timesOf = (skill: DriverSkill): number[][] => WEATHERS.map((weather) => timesIn(track, routes, skill, weather, seed));
  const road = timesOf(PILOTS.average);
  const shortcut = timesOf(PILOTS.averageJumping);
  return {
    road: averageOf(road.map(sharesOf)),
    shortcut: averageOf(shortcut.map(sharesOf)),
    gained: mean(road.flat()) - mean(shortcut.flat()),
  };
}
