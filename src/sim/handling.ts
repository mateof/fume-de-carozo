import { ENGINE, GRIP, PUDDLE, TURBO } from './tuning';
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
}

function withHold(factor: number, hold: number): number {
  return factor < 1 ? 1 - (1 - factor) / hold : factor;
}

function resolve(vehicle: VehicleSpec, weather: WeatherSpec): Handling {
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

const resolved = new Map<string, Handling>();

export function handlingOf(vehicle: VehicleId, weather: WeatherId): Handling {
  const key = `${vehicle}/${weather}`;
  const known = resolved.get(key);
  if (known) return known;
  const handling = resolve(VEHICLE_SPECS[vehicle], WEATHER_SPECS[weather]);
  resolved.set(key, handling);
  return handling;
}
