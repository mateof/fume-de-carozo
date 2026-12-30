import { angleDelta, lerp } from '../../sim/math';
import type { CarState } from '../../sim/types';

export interface CarPose {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  heading: number;
}

export function poseOf(car: CarState): CarPose {
  const { x, y, z, vx, vy, vz, heading } = car;
  return { x, y, z, vx, vy, vz, heading };
}

const TELEPORT_DISTANCE = 8;

export function blendPoses(from: CarPose, to: CarPose, amount: number): CarPose {
  if (Math.hypot(to.x - from.x, to.z - from.z) > TELEPORT_DISTANCE) return to;
  return {
    x: lerp(from.x, to.x, amount),
    y: lerp(from.y, to.y, amount),
    z: lerp(from.z, to.z, amount),
    vx: lerp(from.vx, to.vx, amount),
    vy: lerp(from.vy, to.vy, amount),
    vz: lerp(from.vz, to.vz, amount),
    heading: from.heading + angleDelta(from.heading, to.heading) * amount,
  };
}
