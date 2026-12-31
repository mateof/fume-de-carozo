import { handlingOf, type Handling } from '../handling';
import { angleDelta, approach, clamp, lerp, wrap } from '../math';
import { driftLevel, driftTurnScale } from '../drift';
import { obstacleLateral, tailOf } from '../obstacles';
import { handlingOn, isPatchActive } from '../patches';
import { nextRandom, type RandomSource } from '../random';
import { recommendedTurbo } from '../shortcut';
import { roadOf } from '../track/locate';
import type { Track } from '../track/types';
import { CAR, DRIFT, DT } from '../tuning';
import type { CarInput, CarState, RaceState } from '../types';
import { forwardSpeedOf, speedOf, yawLimit } from '../vehicle';
import type { DrivingLine, DrivingLines, LinePoint } from './drivingLine';
import type { DriverSkill } from './skill';

export interface DriverState extends RandomSource {
  skill: DriverSkill;
  route: 'main' | 'shortcut';
  decided: boolean;
  lineIndex: number;
  offset: number;
  wanderPhase: number;
  stalledFor: number;
  reversingFor: number;
  drifting: boolean;
  boosting: boolean;
}

const LINE_SEARCH = 20;
const LAUNCH_REACH = 45;
const LAUNCH_SECONDS = 4;
const DECISION_DISTANCE = 60;
const AVOID_AHEAD = 62;
const OFFSET_RATE = 12;
const PUDDLE_WARNING = 0.7;
const RUN_UP = 34;
const FORK_LENGTH = 40;
const JUMP_SPARE = 0.05;
const JUMP_LATERAL = 1.8;
const JUMP_ANGLE = 0.07;

export function createDriver(skill: DriverSkill, seed: number): DriverState {
  const driver: DriverState = {
    seed,
    skill,
    route: 'main',
    decided: false,
    lineIndex: -1,
    offset: 0,
    wanderPhase: 0,
    stalledFor: 0,
    reversingFor: 0,
    drifting: false,
    boosting: false,
  };
  driver.wanderPhase = nextRandom(driver) * 100;
  return driver;
}

function nearestPoint(line: DrivingLine, car: CarState, hint: number): number {
  const count = line.points.length;
  const from = hint < 0 ? 0 : hint - LINE_SEARCH;
  const to = hint < 0 ? count - 1 : hint + LINE_SEARCH;
  let best = 0;
  let bestDistance = Infinity;
  for (let i = from; i <= to; i++) {
    const index = wrap(i, count);
    const point = line.points[index];
    const distance = (point.x - car.x) ** 2 + (point.z - car.z) ** 2;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  }
  return hint >= 0 && bestDistance > 30 ** 2 ? nearestPoint(line, car, -1) : best;
}

function chooseRoute(track: Track, lines: DrivingLines, driver: DriverState, handling: Handling, car: CarState): void {
  const { shortcut } = track.definition;
  const toFork = shortcut.leavesAt - car.place.distance;
  const approaching = car.place.road === 'main' && toFork > 0 && toFork < DECISION_DISTANCE;
  if (approaching && !driver.decided) {
    driver.decided = true;
    const wants = nextRandom(driver) < driver.skill.shortcut;
    if (wants && car.turbo > recommendedTurbo(track, handling)) {
      driver.route = 'shortcut';
      driver.lineIndex = nearestPoint(lines.shortcut, car, -1);
    }
    return;
  }
  const pastJoin = car.place.road === 'main' && car.place.distance > shortcut.joinsAt + 10;
  const rescuedBack = car.holdTime > 0 && driver.route === 'shortcut';
  if (pastJoin || rescuedBack) {
    driver.decided = rescuedBack;
    if (driver.route === 'shortcut') {
      driver.route = 'main';
      driver.lineIndex = -1;
    }
  }
}

function pointAhead(line: DrivingLine, index: number, metres: number): LinePoint {
  return line.points[(index + Math.round(metres / line.spacing)) % line.points.length];
}

function isRunningUp(track: Track, driver: DriverState, car: CarState): boolean {
  return (
    driver.route === 'shortcut' &&
    car.place.road === 'shortcut' &&
    car.place.distance < track.definition.shortcut.gap.from
  );
}

function isLinedUp(track: Track, car: CarState): boolean {
  const { tx, tz } = roadOf(track, car.place.road).samples[car.place.index];
  const road = Math.atan2(tz, tx);
  return (
    Math.abs(car.place.lateral) < JUMP_LATERAL &&
    Math.abs(angleDelta(road, Math.atan2(car.vz, car.vx))) < JUMP_ANGLE &&
    Math.abs(angleDelta(road, car.heading)) < JUMP_ANGLE
  );
}

function sidestep(target: number, blocked: number, clearance: number, limit: number): number {
  if (Math.abs(target - blocked) >= clearance) return target;
  const left = blocked - clearance;
  const right = blocked + clearance;
  const leftFits = left > -limit;
  const rightFits = right < limit;
  if (leftFits && (!rightFits || target <= blocked)) return left;
  return rightFits ? right : target;
}

function sidestepTail(target: number, tip: number, clearance: number, outward: number): number {
  const inside = tip - outward * clearance;
  return (target - inside) * outward > 0 ? inside : target;
}

function wantedOffset(
  track: Track,
  state: RaceState,
  driver: DriverState,
  handling: Handling,
  carIndex: number,
  point: LinePoint,
): number {
  const car = state.cars[carIndex];
  const speed = Math.max(speedOf(car), 8);
  const limit = point.halfWidth - 1.2;
  const { skill } = driver;
  driver.wanderPhase += DT;
  const middle = isRunningUp(track, driver, car) ? 0 : point.lateral;
  let lateral = middle + Math.sin(driver.wanderPhase * 0.9) * skill.wander;

  for (const puddle of handling.soaked ? track.definition.puddles : []) {
    if (puddle.road !== car.place.road) continue;
    const gap = wrap(puddle.distance - car.place.distance, track.main.length);
    if (gap > AVOID_AHEAD * (skill.awareness - 0.3)) continue;
    lateral = sidestep(lateral, puddle.lateral, puddle.radius + 1, limit);
  }

  state.cars.forEach((other, index) => {
    if (index === carIndex || other.place.road !== car.place.road || other.ghostTime > 0) return;
    const gap = wrap(other.place.distance - car.place.distance, track.main.length);
    const closing = speed - speedOf(other);
    if (gap < 3 || gap > 8 + Math.max(closing, 0) * 1.4) return;
    lateral = sidestep(lateral, other.place.lateral, 2.7, limit);
  });

  for (const obstacle of track.definition.obstacles) {
    if (obstacle.road !== car.place.road) continue;
    const gap = wrap(obstacle.distance - car.place.distance, track.main.length);
    if (gap > AVOID_AHEAD * handling.sight * skill.awareness) continue;
    const seen = obstacleLateral(obstacle, state.tick * DT + gap / speed);
    const clearance = obstacle.radius + CAR.circleRadius + 0.9;
    const tail = tailOf(obstacle);
    lateral = tail === 0 ? sidestep(lateral, seen, clearance, limit) : sidestepTail(lateral, seen, clearance, Math.sign(tail));
  }
  for (const oil of track.definition.oils) {
    if (oil.road !== car.place.road) continue;
    const gap = wrap(oil.distance - car.place.distance, track.main.length);
    if (gap > AVOID_AHEAD * handling.sight * (skill.awareness - 0.3)) continue;
    lateral = sidestep(lateral, oil.lateral, oil.radius + 1, limit);
  }
  return clamp(lateral, -limit, limit) - point.lateral;
}

function driftSteer(speed: number, wantedYaw: number, direction: number, handling: Handling): number {
  const turn = (wantedYaw * direction) / (driftTurnScale(speed) * handling.driftTurn);
  return clamp((turn - DRIFT.baseTurn) / DRIFT.steerTurn, -1, 1) * direction;
}

function shouldDrift(
  driver: DriverState,
  line: DrivingLine,
  car: CarState,
  handling: Handling,
  speed: number,
): boolean {
  const ahead = pointAhead(line, driver.lineIndex, speed * 0.12);
  const later = pointAhead(line, driver.lineIndex, speed * 0.55);
  if (driver.drifting) {
    const direction = car.drift.direction || 1;
    const bend = Math.max(ahead.curvature * direction, later.curvature * direction) * speed;
    const almostCharged = car.drift.charge > DRIFT.firstCharge * 0.7 && driftLevel(car.drift.charge) === 0;
    return bend > (almostCharged ? 0.32 : 0.5);
  }
  const sharp = Math.abs(ahead.curvature) * speed > yawLimit(speed, handling) * lerp(1.2, 0.92, driver.skill.drift);
  const lasting = ahead.curvature * later.curvature > 0 && Math.abs(later.curvature) * speed > 0.5;
  return speed > DRIFT.minSpeed + 4 && sharp && lasting && driver.skill.drift > 0.12;
}

function recoverFromStall(driver: DriverState, car: CarState, targetAngle: number): CarInput | null {
  const speed = speedOf(car);
  driver.stalledFor = speed < 3 && car.holdTime <= 0 ? driver.stalledFor + DT : 0;
  if (driver.stalledFor > 0.7) {
    driver.reversingFor = 0.8;
    driver.stalledFor = 0;
  }
  if (driver.reversingFor <= 0) return null;
  driver.reversingFor -= DT;
  return {
    throttle: 0,
    brake: 1,
    steer: targetAngle > 0 ? -1 : 1,
    drift: false,
    turbo: false,
    rescue: false,
  };
}

function wantsTurbo(
  track: Track,
  driver: DriverState,
  line: DrivingLine,
  car: CarState,
  handling: Handling,
  speed: number,
): boolean {
  if (isRunningUp(track, driver, car)) {
    const left = track.definition.shortcut.gap.from - car.place.distance;
    return left < RUN_UP || isLinedUp(track, car);
  }
  const { skill } = driver;
  const toFork = track.definition.shortcut.leavesAt - car.place.distance;
  if (driver.route === 'shortcut' && toFork > -FORK_LENGTH && toFork < DECISION_DISTANCE) return false;
  const nearingFork = car.place.road === 'main' && wrap(toFork, track.main.length) < track.definition.shortcut.savingDistance;
  const savingForJump = skill.shortcut > 0.2 && nearingFork;
  const kept = savingForJump ? recommendedTurbo(track, handling) + JUMP_SPARE : 0.02;
  const enough = car.turbo > (driver.boosting ? kept : savingForJump ? 0.9 : skill.turboReserve + 0.1);
  if (!enough || car.drift.direction !== 0) return false;
  for (let metres = 0; metres < speed * 1.3; metres += 6) {
    if (pointAhead(line, driver.lineIndex, metres).speed < handling.topSpeed * 1.12) return false;
  }
  return true;
}

function corneringThroughWater(
  track: Track,
  time: number,
  driver: DriverState,
  handling: Handling,
  car: CarState,
  target: LinePoint,
  speed: number,
): number {
  const { patches, soaked } = handling;
  const lateral = target.lateral + driver.offset;
  const awash = track.definition.patches.some((patch) => {
    if (!patch.tide || patch.road !== car.place.road) return false;
    const inside = car.place.distance >= patch.from && car.place.distance < patch.to;
    const gap = inside ? 0 : wrap(patch.from - car.place.distance, track.main.length);
    return gap < speed * PUDDLE_WARNING && Math.abs(lateral - patch.lateral) < patch.width / 2 && isPatchActive(patch, time + gap / Math.max(speed, 1));
  });
  if (awash && patches) return driver.skill.cornering * (patches.wash.turn / handling.turn);
  if (!soaked) return driver.skill.cornering;
  const wet = track.definition.puddles.some((puddle) => {
    if (puddle.road !== car.place.road) return false;
    const gap = wrap(puddle.distance - car.place.distance, track.main.length);
    return gap < speed * PUDDLE_WARNING && Math.abs(lateral - puddle.lateral) < puddle.radius + CAR.halfWidth;
  });
  return wet ? driver.skill.cornering * (soaked.turn / handling.turn) : driver.skill.cornering;
}

export function decideInput(
  track: Track,
  lines: DrivingLines,
  state: RaceState,
  driver: DriverState,
  carIndex: number,
): CarInput {
  const car = state.cars[carIndex];
  const handling = handlingOf(car.vehicle, state.conditions.weather);
  chooseRoute(track, lines, driver, handling, car);
  const time = state.tick * DT;
  const felt = handlingOn(track, car.place, handling, time);
  const line = lines[driver.route];
  driver.lineIndex = nearestPoint(line, car, driver.lineIndex);

  const speed = speedOf(car);
  const settling = Math.max(0, LAUNCH_REACH * (1 - state.time / LAUNCH_SECONDS));
  const reach = 7 + settling + speed * (driver.drifting ? 0.26 : 0.3);
  const target = pointAhead(line, driver.lineIndex, reach);
  driver.offset = approach(
    driver.offset,
    wantedOffset(track, state, driver, handling, carIndex, target),
    OFFSET_RATE * DT,
  );
  const targetX = target.x - target.tz * driver.offset;
  const targetZ = target.z + target.tx * driver.offset;
  const travel = speed > 4 && forwardSpeedOf(car) > 0 ? Math.atan2(car.vz, car.vx) : car.heading;
  const error = angleDelta(travel, Math.atan2(targetZ - car.z, targetX - car.x));

  const recovery = recoverFromStall(driver, car, angleDelta(car.heading, travel + error));
  if (recovery) return recovery;

  const distance = Math.hypot(targetX - car.x, targetZ - car.z);
  const wantedYaw = (2 * Math.sin(clamp(error, -1.4, 1.4)) * speed) / Math.max(distance, 1);
  driver.drifting = !car.airborne && shouldDrift(driver, line, car, felt, speed);
  const sliding = car.drift.direction !== 0;
  const steer = sliding
    ? driftSteer(speed, wantedYaw, car.drift.direction, felt)
    : clamp(wantedYaw / Math.max(yawLimit(speed, felt), 0.2) + angleDelta(car.heading, travel) * 0.5, -1, 1);

  const cornering = corneringThroughWater(track, time, driver, handling, car, target, speed);
  const allowed = pointAhead(line, driver.lineIndex, speed * 0.1).speed * cornering;
  const excess = speed - allowed;
  driver.boosting = wantsTurbo(track, driver, line, car, handling, speed);
  return {
    throttle: excess > 1.5 ? 0 : driver.skill.throttle,
    brake: excess > 4 ? clamp(excess / 10, 0.3, 1) : 0,
    steer,
    drift: driver.drifting,
    turbo: driver.boosting,
    rescue: false,
  };
}
