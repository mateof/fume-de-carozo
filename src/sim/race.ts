import { handlingOf } from './handling';
import { applyOil } from './oil';
import { collideCars, collideWithCrates, collideWithObstacles, collideWithRamps, collideWithWalls } from './collisions';
import { passGates, updateProgress } from './gates';
import { handlingOn } from './patches';
import { holdAfterRescue, isStuck, rescue, sink, startSinking } from './rescue';
import { groundHeight } from './track/ground';
import { placeOnRoad, pointAt, roadOf } from './track/locate';
import type { Track } from './track/types';
import { COUNTDOWN_SECONDS, DT, TICK_RATE, TURBO, WRONG_WAY_DELAY } from './tuning';
import type { CarInput, CarState, RaceState } from './types';
import type { VehicleId } from './vehicles';
import type { WeatherId } from './weather';
import { pushSideways, windAt, type Wind } from './wind';
import { isSubmerged, speedOf, stepVehicle } from './vehicle';

const GRID_START = -8;
const GRID_ROW_SPACING = 6;
const GRID_LATERAL = 3.4;

export const IDLE_INPUT: CarInput = {
  throttle: 0,
  brake: 0,
  steer: 0,
  drift: false,
  turbo: false,
  rescue: false,
};

function createCar(track: Track, slot: number, vehicle: VehicleId): CarState {
  const start = GRID_START - slot * GRID_ROW_SPACING;
  const spot = pointAt(track.main, start, slot % 2 === 0 ? -GRID_LATERAL : GRID_LATERAL);
  const place = placeOnRoad(track.main, spot.x, spot.z, null);
  const car: CarState = {
    vehicle,
    x: spot.x,
    y: groundHeight(track, place),
    z: spot.z,
    vx: 0,
    vy: 0,
    vz: 0,
    heading: Math.atan2(spot.tz, spot.tx),
    yawRate: 0,
    steer: 0,
    airborne: false,
    airTime: 0,
    drift: { direction: 0, angle: 0, charge: 0 },
    driftRecovery: 0,
    boostTime: 0,
    turbo: TURBO.startAmount,
    turboActive: false,
    oilTime: 0,
    oilImmunity: 0,
    oilWobble: 1,
    place,
    onVerge: false,
    holdTime: 0,
    ghostTime: 0,
    sinkTime: 0,
    stuckTime: 0,
    wrongWayTime: 0,
    wrongWay: false,
    lap: 0,
    nextGate: 0,
    lapStartedAt: 0,
    bestLap: null,
    finishedAt: null,
    travelled: start,
    progress: 0,
  };
  updateProgress(track, car);
  return car;
}

export interface RaceOptions {
  seed: number;
  cars: number;
  laps?: number;
  vehicles?: readonly VehicleId[];
  weather?: WeatherId;
  windSeed?: number;
}

export function createRace(track: Track, options: RaceOptions): RaceState {
  return {
    conditions: {
      track: track.definition.id,
      weather: options.weather ?? 'drizzle',
      windSeed: (options.windSeed ?? options.seed) | 0,
    },
    tick: 0,
    seed: options.seed | 0,
    laps: options.laps ?? track.definition.laps,
    phase: 'countdown',
    time: 0,
    cars: Array.from({ length: options.cars }, (_, slot) => createCar(track, slot, options.vehicles?.[slot] ?? 'lura')),
    crates: track.definition.crates.map(() => ({ hiddenFor: 0 })),
    events: [],
  };
}

function updateWrongWay(track: Track, car: CarState): void {
  const sample = roadOf(track, car.place.road).samples[car.place.index];
  const along = car.vx * sample.tx + car.vz * sample.tz;
  const against = along < -5 && along < -0.4 * speedOf(car);
  car.wrongWayTime = against ? car.wrongWayTime + DT : 0;
  car.wrongWay = car.wrongWayTime > WRONG_WAY_DELAY;
}

function stepCountdown(state: RaceState): void {
  const total = COUNTDOWN_SECONDS * TICK_RATE;
  if (state.tick >= total) {
    state.phase = 'racing';
    state.events.push({ type: 'go' });
    return;
  }
  if (state.tick % TICK_RATE === 0) {
    state.events.push({ type: 'count', remaining: COUNTDOWN_SECONDS - state.tick / TICK_RATE });
  }
}

function stepCar(track: Track, state: RaceState, index: number, input: CarInput, wind: Wind): void {
  const car = state.cars[index];
  if (holdAfterRescue(car)) return;
  if (car.sinkTime > 0) {
    if (sink(car)) rescue(track, car, index, state.events);
    return;
  }
  if (input.rescue || isStuck(car, input)) {
    rescue(track, car, index, state.events);
    return;
  }
  const handling = handlingOf(car.vehicle, state.conditions.weather);
  if (handling.gust > 0) pushSideways(track, car, wind, handling);
  const felt = car.airborne ? handling : handlingOn(track, car.place, handling, state.tick * DT);
  stepVehicle(track, car, input, felt, index, state.events);
  if (isSubmerged(track, car)) {
    startSinking(car);
    state.events.push({ type: 'splash', car: index });
  }
}

export function stepRace(track: Track, state: RaceState, inputs: CarInput[]): void {
  state.events = [];
  if (state.phase === 'countdown') {
    stepCountdown(state);
    state.tick += 1;
    return;
  }
  const before = state.cars.map((car) => ({ x: car.x, z: car.z }));
  const wind = windAt(state.conditions.windSeed, state.tick);
  state.cars.forEach((_, index) => stepCar(track, state, index, inputs[index] ?? IDLE_INPUT, wind));
  collideCars(state);
  collideWithObstacles(track, state);
  collideWithCrates(track, state);
  applyOil(track, state);
  state.cars.forEach((car, index) => {
    if (car.holdTime <= 0 && car.sinkTime <= 0) {
      collideWithRamps(track, car, index, state.events);
      collideWithWalls(track, car, index, state.events);
    }
    updateWrongWay(track, car);
    const rescued = state.events.some((event) => event.type === 'rescue' && event.car === index);
    if (rescued) updateProgress(track, car);
    else passGates(track, state, index, before[index].x, before[index].z, DT);
  });
  state.tick += 1;
  state.time += DT;
  if (state.cars.every((car) => car.finishedAt !== null)) state.phase = 'finished';
}
