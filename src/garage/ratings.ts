import { handlingOf } from '../sim/handling';
import { createRace, IDLE_INPUT } from '../sim/race';
import type { Road, Track } from '../sim/track/types';
import { DT, TICK_RATE } from '../sim/tuning';
import type { CarInput, CarState, RoadName } from '../sim/types';
import { speedOf, stepVehicle } from '../sim/vehicle';
import { VEHICLES, type VehicleId } from '../sim/vehicles';

export const ATTRIBUTES = ['speed', 'acceleration', 'control', 'turbo'] as const;
export type Attribute = (typeof ATTRIBUTES)[number];
export type Measures = Record<Attribute, number>;
export type Ratings = Record<Attribute, number>;

export const TOP_RATING = 5;

const FIELD_LENGTH = 6000;
const FIELD_HALF_WIDTH = 2000;
const OUT_OF_REACH = -1e6;
const LAUNCH_SPEED = 40;
const CORNER_SPEED = 30;
const CORNER_ENTRY = 0.25;
const LONGEST_RUN = 20;
const TURBO_RUN = 6;

function openField(name: RoadName): Road {
  const samples = [0, 1, 2].map((step) => ({
    x: (step * FIELD_LENGTH) / 2,
    y: 0,
    z: 0,
    tx: 1,
    tz: 0,
    halfWidth: FIELD_HALF_WIDTH,
    curvature: 0,
  }));
  return { name, closed: false, samples, spacing: FIELD_LENGTH / 2, length: FIELD_LENGTH, verge: 0 };
}

const PROVING_GROUND: Track = {
  definition: {
    id: 'peirao-vello',
    laps: 1,
    verge: 0,
    points: [],
    gates: [0],
    shortcut: { leavesAt: OUT_OF_REACH, joinsAt: OUT_OF_REACH, points: [], verge: 0, gap: { from: 0, to: 0 }, minTurbo: 0, savingDistance: 0 },
    ramps: [],
    oils: [],
    puddles: [],
    patches: [],
    obstacles: [],
    crates: [],
  },
  main: openField('main'),
  shortcut: openField('shortcut'),
};

class TestDrive {
  readonly car: CarState;
  private readonly handling;

  constructor(vehicle: VehicleId) {
    this.handling = handlingOf(vehicle, 'drizzle');
    [this.car] = createRace(PROVING_GROUND, { seed: 1, cars: 1, vehicles: [vehicle] }).cars;
  }

  step(input: Partial<CarInput>): void {
    stepVehicle(PROVING_GROUND, this.car, { ...IDLE_INPUT, ...input }, this.handling, 0, []);
  }

  run(seconds: number, input: Partial<CarInput>): number {
    const from = this.car.x;
    for (let tick = 0; tick < seconds * TICK_RATE; tick++) this.step(input);
    return this.car.x - from;
  }
}

function secondsToLaunch(vehicle: VehicleId): number {
  const launch = new TestDrive(vehicle);
  let seconds = 0;
  while (speedOf(launch.car) < LAUNCH_SPEED && seconds < LONGEST_RUN) {
    launch.step({ throttle: 1 });
    seconds += DT;
  }
  return seconds;
}

export function measureVehicle(vehicle: VehicleId): Measures {
  const straight = new TestDrive(vehicle);
  straight.run(LONGEST_RUN, { throttle: 1 });
  const speed = speedOf(straight.car);

  const corner = new TestDrive(vehicle);
  corner.car.vx = CORNER_SPEED;
  corner.run(CORNER_ENTRY, { steer: 1, throttle: 0.6 });
  const radius = speedOf(corner.car) / Math.abs(corner.car.yawRate);

  straight.car.turbo = 1;
  const pushed = straight.run(TURBO_RUN, { throttle: 1, turbo: true });
  return { speed, acceleration: -secondsToLaunch(vehicle), control: -radius, turbo: pushed - speed * TURBO_RUN };
}

function rateAll(): Record<VehicleId, Ratings> {
  const measures = VEHICLES.map(measureVehicle);
  const rate = (attribute: Attribute, value: number): number => {
    const values = measures.map((measure) => measure[attribute]);
    const worst = Math.min(...values);
    return 1 + Math.round(((TOP_RATING - 1) * (value - worst)) / (Math.max(...values) - worst));
  };
  const rated = VEHICLES.map((vehicle, index) => [
    vehicle,
    Object.fromEntries(ATTRIBUTES.map((attribute) => [attribute, rate(attribute, measures[index][attribute])])),
  ]);
  return Object.fromEntries(rated);
}

let ratings: Record<VehicleId, Ratings> | null = null;

export function ratingsOf(vehicle: VehicleId): Ratings {
  ratings ??= rateAll();
  return ratings[vehicle];
}
