import { angleDelta, approach, clamp, decay, lerp } from './math';
import { advanceDrift, canStartDrift, cancelDrift, driftLevel, startDrift } from './drift';
import type { Handling } from './handling';
import { isInPuddle } from './puddles';
import { groundHeight, isOnVerge, isOverWater } from './track/ground';
import { locate, roadOf } from './track/locate';
import type { Track } from './track/types';
import { AIR, BOOST, DRIFT, DT, ENGINE, GRAVITY, GRIP, OIL, STEERING, TURBO, WATER_SURFACE } from './tuning';
import type { CarInput, CarState, SimEvent } from './types';

export function speedOf(car: CarState): number {
  return Math.hypot(car.vx, car.vz);
}

export function forwardSpeedOf(car: CarState): number {
  return car.vx * Math.cos(car.heading) + car.vz * Math.sin(car.heading);
}

export function yawLimit(speed: number, handling: Handling): number {
  const reach = clamp(Math.abs(speed) / STEERING.fullYawSpeed, 0, 1);
  const share = clamp(Math.abs(speed) / ENGINE.topSpeed, 0, 1.2);
  return reach * lerp(STEERING.yawAtLowSpeed, STEERING.yawAtTopSpeed, share) * handling.turn;
}

export function topSpeedOf(car: CarState, throttle: number, handling: Handling): number {
  if (car.onVerge && !car.turboActive) return handling.vergeTopSpeed;
  let top = handling.topSpeed * throttle;
  if (car.drift.direction !== 0) top *= DRIFT.topSpeedFactor;
  if (car.boostTime > 0) top = Math.max(top, handling.topSpeed * BOOST.topSpeedFactor);
  if (car.turboActive) top = handling.turboTopSpeed;
  return car.onVerge ? top * 0.75 : top;
}

function updateTurbo(car: CarState, input: CarInput, handling: Handling, index: number, events: SimEvent[]): void {
  if (!input.turbo || car.turbo <= 0) {
    car.turboActive = false;
  } else if (!car.turboActive && car.turbo >= TURBO.minToStart && !car.airborne) {
    car.turboActive = true;
    events.push({ type: 'turboStart', car: index });
  }
  if (car.airborne) return;
  const change = car.turboActive ? -handling.turboDrain : handling.turboRecharge;
  car.turbo = clamp(car.turbo + change * DT, 0, 1);
}

function longitudinalSpeed(car: CarState, input: CarInput, forward: number, handling: Handling): number {
  const powered = Math.max(input.throttle, car.turboActive || car.boostTime > 0 ? 1 : 0);
  const top = topSpeedOf(car, Math.max(input.throttle, 0.01), handling);
  if (input.brake > 0 && !car.turboActive) {
    if (forward > 0.5) return Math.max(0, forward - handling.brake * input.brake * DT);
    return Math.max(-ENGINE.reverseTopSpeed * input.brake, forward - ENGINE.reverseAcceleration * DT);
  }
  if (powered > 0 && forward < top) {
    let push = handling.acceleration * powered;
    if (car.boostTime > 0) push += BOOST.acceleration;
    if (car.turboActive) push += TURBO.acceleration;
    const headroom = 1 - Math.pow(clamp(forward / top, 0, 1), 3);
    return Math.min(top, forward + push * headroom * DT);
  }
  const full = topSpeedOf(car, 1, handling);
  const drag = car.onVerge ? ENGINE.vergeDrag : ENGINE.overspeedDrag;
  const held = forward > full ? full + (forward - full) * decay(drag, DT) : forward;
  const extra = car.onVerge ? ENGINE.coastDrag * 2 : ENGINE.coastDrag;
  const coasting = Math.min(held, approach(forward, 0, (extra + Math.abs(forward) * 0.1) * DT));
  if (powered === 0) return coasting;
  return forward > full ? lerp(coasting, held, powered) : Math.max(top, coasting);
}

function speedThroughWater(car: CarState, input: CarInput, forward: number, handling: Handling): number {
  return longitudinalSpeed(car, input, forward, handling) * decay(handling.waterDrag, DT);
}

export function atFork(track: Track, car: CarState): boolean {
  const { leavesAt } = track.definition.shortcut;
  return car.place.road === 'main' && Math.abs(car.place.distance - leavesAt) < STEERING.forkFreedom;
}

function roadAlignment(track: Track, car: CarState, forward: number): number {
  if (car.onVerge || forward < STEERING.roadAlignMinSpeed || atFork(track, car)) return 0;
  const sample = roadOf(track, car.place.road).samples[car.place.index];
  const error = angleDelta(car.heading, Math.atan2(sample.tz, sample.tx));
  if (Math.abs(error) > STEERING.roadAlignReach) return 0;
  return error * STEERING.roadAlign * (1 - Math.abs(car.steer));
}

function gripOf(car: CarState, handling: Handling): number {
  if (car.oilTime > 0) return GRIP.oil;
  if (car.driftRecovery > 0) return handling.recoveryGrip;
  return car.onVerge ? handling.vergeGrip : handling.roadGrip;
}

function steerWithGrip(
  track: Track,
  car: CarState,
  input: CarInput,
  handling: Handling,
  forward: number,
  lateral: number,
): void {
  const oily = car.oilTime > 0;
  const steering = oily ? car.steer * OIL.steerFactor : car.steer;
  const reversing = forward < 0 ? -1 : 1;
  let wantedYaw = steering * yawLimit(forward, handling) * reversing;
  if (oily) wantedYaw += car.oilWobble * OIL.wobble * Math.sin((1 - car.oilTime / OIL.duration) * Math.PI * 2);
  else wantedYaw += roadAlignment(track, car, forward);
  car.yawRate = lerp(wantedYaw, car.yawRate, decay(STEERING.yawResponse, DT));
  car.heading += car.yawRate * DT;

  const pushed = speedThroughWater(car, input, forward, handling);
  const scrub = STEERING.cornerScrub * Math.abs(car.steer) * clamp(forward / ENGINE.topSpeed, 0, 1) ** 2;
  const drive = pushed > 0 && !oily ? Math.max(0, pushed - scrub * DT) : pushed;
  const grip = gripOf(car, handling);
  const speed = Math.hypot(drive, lateral);

  if (drive > 1 && Math.abs(lateral) < drive * 1.5) {
    const travel = Math.atan2(car.vz, car.vx);
    const slip = angleDelta(travel, car.heading);
    const closing = slip * (1 - decay(grip, DT));
    const share = car.driftRecovery > 0 ? 0.5 : 1;
    const direction = travel + closing * share;
    if (share < 1) car.heading -= closing * (1 - share);
    car.vx = Math.cos(direction) * speed;
    car.vz = Math.sin(direction) * speed;
    return;
  }
  const kept = lateral * decay(grip * 0.6, DT);
  const cos = Math.cos(car.heading);
  const sin = Math.sin(car.heading);
  car.vx = cos * drive - sin * kept;
  car.vz = sin * drive + cos * kept;
}

function releaseDrift(car: CarState, index: number, events: SimEvent[]): void {
  const level = driftLevel(car.drift.charge);
  cancelDrift(car);
  if (level === 0) return;
  car.boostTime = level === 2 ? BOOST.secondTime : BOOST.firstTime;
  events.push({ type: 'driftBoost', car: index, level });
}

function driveOnGround(
  track: Track,
  car: CarState,
  input: CarInput,
  handling: Handling,
  index: number,
  events: SimEvent[],
): void {
  const cos = Math.cos(car.heading);
  const sin = Math.sin(car.heading);
  const forward = car.vx * cos + car.vz * sin;
  const lateral = -car.vx * sin + car.vz * cos;

  if (canStartDrift(car, input, forward)) {
    startDrift(car, input.steer);
    events.push({ type: 'driftStart', car: index });
  } else if (car.drift.direction !== 0 && !input.drift) {
    releaseDrift(car, index, events);
  } else if (car.drift.direction !== 0 && (forward < DRIFT.exitSpeed || car.oilTime > 0)) {
    cancelDrift(car);
  }

  if (car.drift.direction !== 0) {
    const speed = speedOf(car);
    advanceDrift(car, input, speedThroughWater(car, input, speed, handling), handling);
  } else {
    steerWithGrip(track, car, input, handling, forward, lateral);
  }
}

function steerInAir(car: CarState): void {
  car.yawRate = lerp(car.steer * STEERING.airYaw, car.yawRate, decay(4, DT));
  car.heading += car.yawRate * DT;
}

function land(car: CarState, index: number, events: SimEvent[]): void {
  const slip = Math.abs(angleDelta(Math.atan2(car.vz, car.vx), car.heading));
  const clean = car.airTime > 0.35 && slip < 0.3;
  if (clean) car.turbo = clamp(car.turbo + TURBO.cleanLanding, 0, 1);
  if (car.airTime > 0.12) events.push({ type: 'landing', car: index, strength: Math.max(0, -car.vy), clean });
  car.airborne = false;
  car.airTime = 0;
}

function followGround(track: Track, car: CarState, index: number, events: SimEvent[]): void {
  const ground = groundHeight(track, car.place);
  const ballisticVy = car.vy - GRAVITY * DT;
  const ballisticY = car.y + ballisticVy * DT;

  if (car.airborne) {
    car.airTime += DT;
    if (ground - ballisticY > AIR.ledgeForgiveness) {
      car.vx *= -0.2;
      car.vz *= -0.2;
      car.x += car.vx * DT * 4;
      car.z += car.vz * DT * 4;
      car.vy = Math.min(ballisticVy, 0);
      car.y = ballisticY;
      return;
    }
    if (ballisticY > ground) {
      car.vy = ballisticVy;
      car.y = ballisticY;
      return;
    }
    car.vy = ballisticVy;
    land(car, index, events);
    car.y = ground;
    car.vy = 0;
    return;
  }

  if (ground < ballisticY - AIR.liftoffGap) {
    car.airborne = true;
    car.airTime = 0;
    car.vy = ballisticVy;
    car.y = ballisticY;
    events.push({ type: 'takeoff', car: index });
    return;
  }
  car.vy = clamp((ground - car.y) / DT, -AIR.maxLaunchSpeed, AIR.maxLaunchSpeed);
  car.y = ground;
}

export function isSubmerged(track: Track, car: CarState): boolean {
  return isOverWater(track, car.place) && car.y <= WATER_SURFACE;
}

export function stepVehicle(
  track: Track,
  car: CarState,
  input: CarInput,
  handling: Handling,
  index: number,
  events: SimEvent[],
): void {
  const wanted = clamp(input.steer, -1, 1);
  const settling = Math.abs(wanted) < Math.abs(car.steer) || wanted * car.steer < 0;
  car.steer = approach(car.steer, wanted, (settling ? STEERING.release : STEERING.response) * DT);

  const felt = handling.soaked && isInPuddle(track, car) ? handling.soaked : handling;
  updateTurbo(car, input, felt, index, events);
  if (car.airborne) steerInAir(car);
  else driveOnGround(track, car, input, felt, index, events);

  car.boostTime = Math.max(0, car.boostTime - DT);
  car.driftRecovery = Math.max(0, car.driftRecovery - DT);
  car.oilTime = Math.max(0, car.oilTime - DT);
  car.oilImmunity = Math.max(0, car.oilImmunity - DT);
  car.ghostTime = Math.max(0, car.ghostTime - DT);

  car.x += car.vx * DT;
  car.z += car.vz * DT;
  car.place = locate(track, car.x, car.z, car.place);
  car.onVerge = isOnVerge(track, car.place);
  followGround(track, car, index, events);
}
