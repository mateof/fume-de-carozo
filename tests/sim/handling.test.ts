import { describe, expect, it } from 'vitest';
import { paceRoutes } from '../../src/sim/ai/drivingLine';
import { handlingOf } from '../../src/sim/handling';
import { ENGINE, GRIP, TURBO } from '../../src/sim/tuning';
import { VEHICLE_SPECS, VEHICLES, type VehicleId } from '../../src/sim/vehicles';
import { speedOf } from '../../src/sim/vehicle';
import type { WeatherId } from '../../src/sim/weather';
import { input, lines, putCar, routes, run, startedRace } from './helpers';

function speedAfter(vehicle: VehicleId, weather: WeatherId, lateral: number, from: number, seconds: number, throttle = 1): number {
  const race = startedRace(1, 1, { vehicles: [vehicle], weather });
  const [car] = race.cars;
  putCar(car, 20, lateral, from);
  run(race, seconds, () => input({ throttle, brake: 1 - throttle }));
  return speedOf(car);
}

describe('handling', () => {
  it('keeps the reference values for Lura in drizzle', () => {
    expect(handlingOf('lura', 'drizzle')).toMatchObject({
      topSpeed: ENGINE.topSpeed,
      turboTopSpeed: ENGINE.topSpeed * TURBO.topSpeedFactor,
      vergeTopSpeed: ENGINE.vergeTopSpeed,
      acceleration: ENGINE.acceleration,
      brake: ENGINE.brake,
      turn: 1,
      driftTurn: 1,
      driftCharge: 1,
      roadGrip: GRIP.road,
      vergeGrip: GRIP.verge,
      recoveryGrip: GRIP.recovery,
      turboDrain: TURBO.drain,
      turboRecharge: TURBO.recharge,
      gust: 0,
      sight: 1,
      soaked: null,
    });
    expect(paceRoutes(routes, handlingOf('lura', 'drizzle'))).toEqual(lines);
  });

  it('gives every vehicle enough speed with turbo to clear the gap of a shortcut', () => {
    VEHICLES.map((vehicle) => VEHICLE_SPECS[vehicle]).forEach(({ topSpeed, turboSpeed }) => {
      expect(topSpeed * turboSpeed).toBeGreaterThanOrEqual(0.9);
    });
  });

  it('never makes a vehicle more than four times heavier than another', () => {
    const masses = VEHICLES.map((vehicle) => VEHICLE_SPECS[vehicle].mass);
    expect(Math.max(...masses) / Math.min(...masses)).toBeLessThanOrEqual(4.0001);
  });

  it('makes the tractor leave the start sooner and the granary later than the squid', () => {
    const start = (vehicle: VehicleId): number => speedAfter(vehicle, 'drizzle', 0, 0, 0.6);
    expect(start('tractor')).toBeGreaterThan(start('lura') + 2);
    expect(start('horreo')).toBeLessThan(start('lura') - 2);
  });

  it('lets the tractor go faster than the rest off the asphalt', () => {
    const verge = (vehicle: VehicleId): number => speedAfter(vehicle, 'drizzle', 10.6, 40, 1.2);
    expect(verge('tractor')).toBeGreaterThan(verge('lura') + 5);
  });

  it('charges the drift of the pot sooner', () => {
    const charged = (vehicle: VehicleId): number => {
      const race = startedRace(1, 1, { vehicles: [vehicle] });
      putCar(race.cars[0], 120, 7, 40);
      run(race, 0.3, () => input({ throttle: 1, steer: -1, drift: true }));
      return race.cars[0].drift.charge;
    };
    expect(charged('pota')).toBeGreaterThan(charged('lura') * 1.2);
  });

  it('makes the turbo of the granary last and the one of the motorcart run out', () => {
    const left = (vehicle: VehicleId): number => {
      const race = startedRace(1, 1, { vehicles: [vehicle] });
      putCar(race.cars[0], 20, 0, 40);
      race.cars[0].turbo = 1;
      run(race, 1, () => input({ throttle: 1, turbo: true }));
      return race.cars[0].turbo;
    };
    expect(left('horreo')).toBeGreaterThan(left('lura') + 0.08);
    expect(left('motocarro')).toBeLessThan(left('lura') - 0.06);
  });

  it('brakes worse in snow, less so with the tractor', () => {
    const left = (vehicle: VehicleId, weather: WeatherId): number => speedAfter(vehicle, weather, 0, 45, 0.5, 0);
    const lost = (vehicle: VehicleId): number => left(vehicle, 'snow') - left(vehicle, 'drizzle');
    expect(lost('lura')).toBeGreaterThan(4);
    expect(lost('tractor')).toBeLessThan(lost('lura') * 0.7);
  });
});

describe('the pace of the rivals', () => {
  it('drops in the corners when it snows', () => {
    const slowest = (weather: WeatherId): number =>
      Math.min(...paceRoutes(routes, handlingOf('lura', weather)).main.points.map(({ speed }) => speed));
    expect(slowest('snow')).toBeLessThan(slowest('drizzle') - 2);
  });

  it('depends on the vehicle that each one drives', () => {
    const slowest = (vehicle: VehicleId): number =>
      Math.min(...paceRoutes(routes, handlingOf(vehicle, 'drizzle')).main.points.map(({ speed }) => speed));
    expect(slowest('elevadora')).toBeGreaterThan(slowest('furgoneta') + 2);
  });
});
