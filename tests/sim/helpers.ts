import { buildDrivingLines, buildRoutes, type Routes } from '../../src/sim/ai/drivingLine';
import { createRace, IDLE_INPUT, stepRace, type RaceOptions } from '../../src/sim/race';
import { buildTrack } from '../../src/sim/track/buildTrack';
import { placeOnRoad, pointAt } from '../../src/sim/track/locate';
import { TRACKS } from '../../src/sim/track/catalog';
import { peiraoVello } from '../../src/sim/track/peiraoVello';
import type { Road, Track, TrackId } from '../../src/sim/track/types';
import { COUNTDOWN_SECONDS, TICK_RATE } from '../../src/sim/tuning';
import type { CarInput, CarState, RaceState, SimEvent } from '../../src/sim/types';

export const track = buildTrack(peiraoVello);
export const lines = buildDrivingLines(track);
export const routes = buildRoutes(track);

export function courseOf(id: TrackId): { track: Track; routes: Routes } {
  if (id === track.definition.id) return { track, routes };
  const other = buildTrack(TRACKS[id]);
  return { track: other, routes: buildRoutes(other) };
}

export function input(partial: Partial<CarInput> = {}): CarInput {
  return { ...IDLE_INPUT, ...partial };
}

export function startedRace(cars = 1, seed = 1, options: Partial<RaceOptions> = {}, on: Track = track): RaceState {
  const race = createRace(on, { seed, cars, ...options });
  for (let i = 0; i <= COUNTDOWN_SECONDS * TICK_RATE; i++) stepRace(on, race, []);
  return race;
}

export function putCar(
  car: CarState,
  distance: number,
  lateral: number,
  speed: number,
  turn = 0,
  road: Road = track.main,
): void {
  const pose = pointAt(road, distance, lateral);
  car.x = pose.x;
  car.y = pose.y;
  car.z = pose.z;
  car.heading = Math.atan2(pose.tz, pose.tx) + turn;
  car.vx = Math.cos(car.heading) * speed;
  car.vz = Math.sin(car.heading) * speed;
  car.place = placeOnRoad(road, pose.x, pose.z, null);
}

export function run(
  race: RaceState,
  seconds: number,
  decide: (tick: number) => CarInput,
  watch?: (events: SimEvent[]) => void,
  on: Track = track,
): void {
  for (let tick = 0; tick < seconds * TICK_RATE; tick++) {
    stepRace(on, race, [decide(tick)]);
    watch?.(race.events);
  }
}
