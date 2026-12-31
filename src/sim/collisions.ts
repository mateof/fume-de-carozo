import { angleDelta, clamp, decay } from './math';
import { cancelDrift } from './drift';
import { type ObstacleBody, obstacleBody } from './obstacles';
import { findWallContact, type WallContact } from './track/corridor';
import { mainIndexOf, pointAt, roadOf } from './track/locate';
import { findRampContact } from './track/rampWalls';
import type { Track } from './track/types';
import { CAR, DRIFT, DT, IMPACT } from './tuning';
import type { CarState, RaceState, SimEvent } from './types';
import { VEHICLE_SPECS } from './vehicles';

const CIRCLE_SIDES = [1, -1] as const;

function circleX(car: CarState, side: number): number {
  return car.x + Math.cos(car.heading) * CAR.circleOffset * side;
}

function circleZ(car: CarState, side: number): number {
  return car.z + Math.sin(car.heading) * CAR.circleOffset * side;
}

function alignWith(car: CarState, tangentHeading: number): void {
  const error = angleDelta(car.heading, tangentHeading);
  if (Math.abs(error) < Math.PI / 2) car.heading += error * (1 - decay(IMPACT.wallAlign, DT));
}

function bounceOff(car: CarState, contact: WallContact, x: number, z: number, index: number, events: SimEvent[]): void {
  car.x += contact.nx * contact.depth;
  car.z += contact.nz * contact.depth;
  const into = car.vx * contact.nx + car.vz * contact.nz;
  if (into >= 0) return;
  const bounce = -(1 + IMPACT.wallBounce) * into;
  car.vx = car.vx * IMPACT.wallFriction + contact.nx * bounce;
  car.vz = car.vz * IMPACT.wallFriction + contact.nz * bounce;
  const along = -contact.nz * car.vx + contact.nx * car.vz;
  const direction = along >= 0 ? 1 : -1;
  alignWith(car, Math.atan2(contact.nx * direction, -contact.nz * direction));
  if (-into > DRIFT.breakingImpact) cancelDrift(car);
  if (-into > 2) {
    events.push({
      type: 'wall',
      car: index,
      strength: -into,
      x: x - contact.nx * CAR.circleRadius,
      y: car.y,
      z: z - contact.nz * CAR.circleRadius,
    });
  }
}

export function collideWithWalls(track: Track, car: CarState, index: number, events: SimEvent[]): void {
  for (const side of CIRCLE_SIDES) {
    const x = circleX(car, side);
    const z = circleZ(car, side);
    const contact = findWallContact(track, x, z, CAR.circleRadius, mainIndexOf(track, car.place));
    if (contact) bounceOff(car, contact, x, z, index, events);
  }
}

export function collideWithRamps(track: Track, car: CarState, index: number, events: SimEvent[]): void {
  for (const side of CIRCLE_SIDES) {
    const x = circleX(car, side);
    const z = circleZ(car, side);
    const contact = findRampContact(track, car, x, z, CAR.circleRadius);
    if (contact) bounceOff(car, contact, x, z, index, events);
  }
}

function massOf(car: CarState): number {
  return VEHICLE_SPECS[car.vehicle].mass;
}

function collidePair(a: CarState, b: CarState, first: number, second: number, events: SimEvent[]): void {
  if (Math.abs(a.y - b.y) > CAR.height) return;
  if ((a.x - b.x) ** 2 + (a.z - b.z) ** 2 > (4 * CAR.circleRadius) ** 2) return;
  const reach = CAR.circleRadius * 2;
  const shareA = massOf(b) / (massOf(a) + massOf(b));
  const shareB = massOf(a) / (massOf(a) + massOf(b));
  for (const sideA of CIRCLE_SIDES) {
    for (const sideB of CIRCLE_SIDES) {
      const ax = circleX(a, sideA);
      const az = circleZ(a, sideA);
      const bx = circleX(b, sideB);
      const bz = circleZ(b, sideB);
      const distance = Math.hypot(bx - ax, bz - az);
      if (distance >= reach) continue;
      const nx = distance > 0.001 ? (bx - ax) / distance : 1;
      const nz = distance > 0.001 ? (bz - az) / distance : 0;
      const overlap = reach - distance;
      a.x -= nx * overlap * shareA;
      a.z -= nz * overlap * shareA;
      b.x += nx * overlap * shareB;
      b.z += nz * overlap * shareB;
      const closing = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
      if (closing >= 0) continue;
      const change = -(1 + IMPACT.carBounce) * closing;
      a.vx -= nx * change * shareA;
      a.vz -= nz * change * shareA;
      b.vx += nx * change * shareB;
      b.vz += nz * change * shareB;
      if (-closing > 2) {
        const at = { x: (ax + bx) / 2, y: a.y, z: (az + bz) / 2 };
        events.push({ type: 'bump', car: first, other: second, strength: -closing, ...at });
      }
    }
  }
}

export function collideCars(state: RaceState): void {
  const { cars, events } = state;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      if (cars[i].ghostTime > 0 || cars[j].ghostTime > 0) continue;
      collidePair(cars[i], cars[j], i, j, events);
    }
  }
}

function shareAlongTail({ x, z, tailX, tailZ }: ObstacleBody, atX: number, atZ: number): number {
  const length = tailX ** 2 + tailZ ** 2;
  return length > 0 ? clamp(((atX - x) * tailX + (atZ - z) * tailZ) / length, 0, 1) : 0;
}

export function collideWithObstacles(track: Track, state: RaceState): void {
  track.definition.obstacles.forEach((obstacle, obstacleIndex) => {
    const body = obstacleBody(track, obstacle, state.tick * DT);
    state.cars.forEach((car, index) => {
      if (car.y > body.y + obstacle.height) return;
      const reach = obstacle.radius + CAR.circleRadius;
      if ((car.x - body.x) ** 2 + (car.z - body.z) ** 2 > (reach + CAR.circleOffset + Math.hypot(body.tailX, body.tailZ)) ** 2) return;
      for (const side of CIRCLE_SIDES) {
        const share = shareAlongTail(body, circleX(car, side), circleZ(car, side));
        const dx = circleX(car, side) - body.x - body.tailX * share;
        const dz = circleZ(car, side) - body.z - body.tailZ * share;
        const distance = Math.hypot(dx, dz);
        if (distance >= reach) continue;
        const nx = distance > 0.001 ? dx / distance : 1;
        const nz = distance > 0.001 ? dz / distance : 0;
        car.x += nx * (reach - distance);
        car.z += nz * (reach - distance);
        const into = (car.vx - body.vx) * nx + (car.vz - body.vz) * nz;
        if (into >= 0) continue;
        car.vx -= nx * into * (1 + IMPACT.obstacleBounce);
        car.vz -= nz * into * (1 + IMPACT.obstacleBounce);
        if (-into > DRIFT.breakingImpact) cancelDrift(car);
        if (-into > 2) {
          state.events.push({ type: 'obstacle', car: index, obstacle: obstacleIndex, strength: -into });
        }
      }
    });
  });
}

const CRATE_REACH = CAR.circleRadius + 0.75;

export function collideWithCrates(track: Track, state: RaceState): void {
  track.definition.crates.forEach((definition, crateIndex) => {
    const crate = state.crates[crateIndex];
    const spot = pointAt(roadOf(track, definition.road), definition.distance, definition.lateral);
    if (crate.hiddenFor > 0) {
      const occupied = state.cars.some((car) => Math.hypot(car.x - spot.x, car.z - spot.z) < 12);
      crate.hiddenFor = occupied ? Math.max(crate.hiddenFor, 0.5) : Math.max(0, crate.hiddenFor - DT);
      return;
    }
    state.cars.forEach((car, index) => {
      if (crate.hiddenFor > 0 || car.y > spot.y + 1.2) return;
      const hit = CIRCLE_SIDES.some(
        (side) => Math.hypot(circleX(car, side) - spot.x, circleZ(car, side) - spot.z) < CRATE_REACH,
      );
      if (!hit) return;
      const speed = Math.hypot(car.vx, car.vz);
      const kept = speedKeptAfterCrate(speed, massOf(car));
      car.vx *= kept;
      car.vz *= kept;
      crate.hiddenFor = IMPACT.crateReturn;
      state.events.push({ type: 'crate', car: index, crate: crateIndex, speed });
    });
  });
}

function speedKeptAfterCrate(speed: number, mass: number): number {
  return 1 - ((1 - IMPACT.crateSpeedKept) / mass) * clamp(speed / 20, 0, 1);
}
