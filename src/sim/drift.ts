import type { Handling } from './handling';
import { angleDelta, clamp, decay, lerp } from './math';
import { DRIFT, DT } from './tuning';
import type { CarInput, CarState } from './types';

export function driftLevel(charge: number): 0 | 1 | 2 {
  if (charge >= DRIFT.secondCharge) return 2;
  return charge >= DRIFT.firstCharge ? 1 : 0;
}

export function driftTurnScale(speed: number): number {
  return clamp(Math.sqrt(DRIFT.referenceSpeed / Math.max(speed, 1)), 0.8, DRIFT.maxTurnScale);
}

export function canStartDrift(car: CarState, input: CarInput, forwardSpeed: number): boolean {
  return (
    input.drift &&
    car.drift.direction === 0 &&
    !car.airborne &&
    car.oilTime <= 0 &&
    forwardSpeed > DRIFT.minSpeed &&
    Math.abs(input.steer) > DRIFT.minSteer
  );
}

export function startDrift(car: CarState, steer: number): void {
  const direction = steer > 0 ? 1 : -1;
  const slip = angleDelta(Math.atan2(car.vz, car.vx), car.heading);
  car.drift = { direction, angle: slip * direction, charge: 0 };
  car.driftRecovery = 0;
}

export function cancelDrift(car: CarState): void {
  if (car.drift.direction === 0) return;
  car.drift = { direction: 0, angle: 0, charge: 0 };
  car.driftRecovery = DRIFT.recoveryTime;
}

export function advanceDrift(car: CarState, input: CarInput, speed: number, handling: Handling): void {
  const { drift } = car;
  const into = clamp(input.steer * drift.direction, -1, 1);
  const travel =
    Math.atan2(car.vz, car.vx) +
    drift.direction * (DRIFT.baseTurn + DRIFT.steerTurn * into) * driftTurnScale(speed) * handling.driftTurn * DT;
  const wantedAngle = DRIFT.baseAngle + DRIFT.steerAngle * into;
  drift.angle = lerp(wantedAngle, drift.angle, decay(DRIFT.angleResponse, DT));
  const heading = travel + drift.direction * drift.angle;
  car.yawRate = angleDelta(car.heading, heading) / DT;
  car.heading = heading;
  car.vx = Math.cos(travel) * speed;
  car.vz = Math.sin(travel) * speed;
  const commitment = 0.35 + 0.65 * Math.max(into, 0);
  drift.charge += commitment * handling.driftCharge * DT;
  if (!car.turboActive) {
    car.turbo = clamp(car.turbo + handling.turboDriftRecharge * commitment * DT, 0, 1);
  }
}
