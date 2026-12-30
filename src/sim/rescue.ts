import { wrap } from './math';
import { cancelDrift } from './drift';
import { upcomingDistance } from './gates';
import { groundHeight } from './track/ground';
import { placeOnRoad, poseAt } from './track/locate';
import type { Track } from './track/types';
import { DT, RESCUE } from './tuning';
import { speedOf } from './vehicle';
import type { CarInput, CarState, SimEvent } from './types';

function rescueDistance(track: Track, car: CarState): number {
  const { leavesAt, joinsAt } = track.definition.shortcut;
  const target = Math.min(car.progress, upcomingDistance(track, car) - RESCUE.gateMargin);
  const local = wrap(target, track.main.length);
  const skipping = car.place.road === 'shortcut' && local > leavesAt && local < joinsAt;
  return skipping ? target - local + leavesAt : target;
}

export function rescue(track: Track, car: CarState, index: number, events: SimEvent[]): void {
  car.travelled = rescueDistance(track, car);
  const pose = poseAt(track.main, car.travelled);
  cancelDrift(car);
  car.x = pose.x;
  car.z = pose.z;
  car.place = placeOnRoad(track.main, pose.x, pose.z, null);
  car.y = groundHeight(track, car.place);
  car.vx = 0;
  car.vy = 0;
  car.vz = 0;
  car.heading = Math.atan2(pose.tz, pose.tx);
  car.yawRate = 0;
  car.steer = 0;
  car.airborne = false;
  car.airTime = 0;
  car.boostTime = 0;
  car.turboActive = false;
  car.oilTime = 0;
  car.onVerge = false;
  car.sinkTime = 0;
  car.stuckTime = 0;
  car.wrongWay = false;
  car.wrongWayTime = 0;
  car.holdTime = RESCUE.holdTime;
  car.ghostTime = RESCUE.holdTime + RESCUE.ghostTime;
  events.push({ type: 'rescue', car: index });
}

export function startSinking(car: CarState): void {
  cancelDrift(car);
  car.vx = 0;
  car.vy = -RESCUE.sinkSpeed;
  car.vz = 0;
  car.turboActive = false;
  car.boostTime = 0;
  car.sinkTime = RESCUE.sinkTime;
  car.ghostTime = RESCUE.sinkTime;
}

export function sink(car: CarState): boolean {
  car.y -= RESCUE.sinkSpeed * DT;
  car.sinkTime = Math.max(0, car.sinkTime - DT);
  return car.sinkTime === 0;
}

export function holdAfterRescue(car: CarState): boolean {
  if (car.holdTime <= 0) return false;
  car.holdTime = Math.max(0, car.holdTime - DT);
  if (car.holdTime === 0) {
    car.vx = Math.cos(car.heading) * RESCUE.launchSpeed;
    car.vz = Math.sin(car.heading) * RESCUE.launchSpeed;
  }
  return true;
}

export function isStuck(car: CarState, input: CarInput): boolean {
  const trying = input.throttle > 0.3 && !car.airborne;
  car.stuckTime = trying && speedOf(car) < RESCUE.stuckSpeed ? car.stuckTime + DT : 0;
  return car.stuckTime > RESCUE.stuckTime;
}
