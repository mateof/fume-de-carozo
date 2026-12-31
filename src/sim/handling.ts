import { PATCH_KINDS, type PatchKind } from './track/types';
import { ENGINE, GRIP, PATCHES, PUDDLE, TURBO } from './tuning';
import { VEHICLE_SPECS, type VehicleId, type VehicleSpec } from './vehicles';
import { WEATHER_SPECS, type WeatherId, type WeatherSpec } from './weather';

export interface Handling {
  topSpeed: number;
  vergeTopSpeed: number;
  turboTopSpeed: number;
  acceleration: number;
  brake: number;
  turn: number;
  driftTurn: number;
  driftCharge: number;
  roadGrip: number;
  vergeGrip: number;
  recoveryGrip: number;
  turboDrain: number;
  turboRecharge: number;
  turboDriftRecharge: number;
  gust: number;
  sight: number;
  waterDrag: number;
  soaked: Handling | null;
  patches: Record<PatchKind, Handling> | null;
}

function withHold(factor: number, hold: number): number {
  return factor < 1 ? 1 - (1 - factor) / hold : factor;
}

function holdOn(kind: PatchKind, vehicle: VehicleSpec): number {
  const { hold } = PATCHES[kind];
  if (hold === null) return 1;
  return hold === 'offroad' ? vehicle.offroad ** 2 : vehicle[hold];
}

function crossing(kind: PatchKind, vehicle: VehicleSpec, dry: Handling): Handling {
  const patch = PATCHES[kind];
  const hold = holdOn(kind, vehicle);
  const topSpeed = withHold(patch.topSpeed, hold);
  const turn = withHold(patch.turn, hold);
  return {
    ...dry,
    topSpeed: dry.topSpeed * topSpeed,
    turboTopSpeed: dry.turboTopSpeed * topSpeed,
    acceleration: dry.acceleration * withHold(patch.traction, hold),
    brake: dry.brake * withHold(patch.brake, hold),
    turn: dry.turn * turn,
    driftTurn: dry.driftTurn * turn,
    roadGrip: dry.roadGrip * withHold(patch.grip, hold),
  };
}

function resolveSurface(vehicle: VehicleSpec, weather: WeatherSpec): Handling {
  const hold = weather.hold ? vehicle[weather.hold] : 1;
  const turn = withHold(weather.turn, hold);
  const grip = withHold(weather.grip, hold);
  const topSpeed = ENGINE.topSpeed * vehicle.topSpeed;
  const dry: Handling = {
    topSpeed,
    vergeTopSpeed: ENGINE.vergeTopSpeed * vehicle.offroad,
    turboTopSpeed: topSpeed * TURBO.topSpeedFactor * vehicle.turboSpeed,
    acceleration: ENGINE.acceleration * vehicle.acceleration * withHold(weather.traction, hold),
    brake: ENGINE.brake * vehicle.brake * withHold(weather.brake, hold),
    turn: vehicle.turn * turn,
    driftTurn: vehicle.driftTurn * turn,
    driftCharge: vehicle.driftCharge,
    roadGrip: GRIP.road * grip,
    vergeGrip: GRIP.verge * vehicle.offroad * grip,
    recoveryGrip: GRIP.recovery * grip,
    turboDrain: TURBO.drain * vehicle.turboDrain,
    turboRecharge: TURBO.recharge * vehicle.turboRecharge,
    turboDriftRecharge: TURBO.driftRecharge * vehicle.turboRecharge,
    gust: weather.gust / Math.sqrt(vehicle.mass),
    sight: weather.sight,
    waterDrag: 0,
    soaked: null,
    patches: null,
  };
  if (!weather.puddles) return dry;
  const puddleTurn = withHold(PUDDLE.turn, vehicle.wetHold);
  return {
    ...dry,
    soaked: {
      ...dry,
      turn: dry.turn * puddleTurn,
      driftTurn: dry.driftTurn * puddleTurn,
      waterDrag: PUDDLE.drag / vehicle.wetHold,
    },
  };
}

function resolve(vehicle: VehicleSpec, weather: WeatherSpec): Handling {
  const surface = resolveSurface(vehicle, weather);
  const patches = Object.fromEntries(PATCH_KINDS.map((kind) => [kind, crossing(kind, vehicle, surface)]));
  return { ...surface, patches: patches as Record<PatchKind, Handling> };
}

const resolved = new Map<string, Handling>();

export function handlingOf(vehicle: VehicleId, weather: WeatherId): Handling {
  const key = `${vehicle}/${weather}`;
  const known = resolved.get(key);
  if (known) return known;
  const handling = resolve(VEHICLE_SPECS[vehicle], WEATHER_SPECS[weather]);
  resolved.set(key, handling);
  return handling;
}
