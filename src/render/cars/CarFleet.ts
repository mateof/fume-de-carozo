import {
  DynamicDrawUsage,
  Euler,
  Group,
  InstancedMesh,
  type Material,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three';
import type { Entrant } from '../../garage/appearance';
import { clamp, decay, lerp } from '../../sim/math';
import { groundHeight } from '../../sim/track/ground';
import type { Track } from '../../sim/track/types';
import type { CarInput, CarState, RaceState } from '../../sim/types';
import { linearColor, PALETTE } from '../core/palette';
import { WATER_LEVEL } from '../world/water';
import { borrowFleetParts, type FleetParts, returnFleetParts } from './fleetParts';
import { createGroundGlow } from './groundGlow';
import { buildVehicle } from './models';
import type { Motion, PartPose, RunningPart, VehicleModel } from './models/vehicleModel';
import type { CarPose } from './pose';
import { VehicleBatch } from './VehicleBatch';

const HEADLIGHT_LENGTH = 19;
const HEADLIGHT_WIDTH = 9;
const SHADOW_LENGTH = 4.9;
const SHADOW_WIDTH = 2.9;
const SHADOW_ORDER = 2;
const HEADLIGHT_ORDER = 3;
const HEAD_SHAKE_TIME = 0.8;
const FASTEST_GAIT = 17;
const COW_DRAUGHT = 0.78;
const AT_REST: PartPose = {};

type Anchors = Pick<VehicleModel, 'tails' | 'exhaust' | 'smoke' | 'chimney'>;

export interface CarVisual extends CarPose {
  ground: number;
  pitch: number;
  roll: number;
  squash: number;
  squashSpeed: number;
  travelled: number;
  frontSteer: number;
  shakeTime: number;
  motion: Motion;
}

export class CarFleet {
  readonly group = new Group();
  readonly visuals: CarVisual[];
  readonly anchors: Anchors[];
  private readonly batch: VehicleBatch;
  private readonly shared: FleetParts = borrowFleetParts();
  private readonly tailLights: InstancedMesh;
  private readonly shadows: InstancedMesh;
  private readonly headlights: InstancedMesh;

  constructor(
    private track: Track,
    entrants: Entrant[],
    paint: Material,
  ) {
    const count = entrants.length;
    const models = entrants.map(buildVehicle);
    this.anchors = models.map(({ tails, exhaust, smoke, chimney }) => ({ tails, exhaust, smoke, chimney }));
    this.batch = new VehicleBatch(models, paint);
    const { tail, tailLight, ground, shadow, headlight } = this.shared;
    this.tailLights = new InstancedMesh(tail, tailLight, count * 2);
    this.tailLights.instanceMatrix.setUsage(DynamicDrawUsage);
    this.tailLights.frustumCulled = false;
    this.shadows = createGroundGlow(count, ground, shadow, SHADOW_ORDER);
    this.headlights = createGroundGlow(count, ground, headlight, HEADLIGHT_ORDER);
    this.group.add(this.batch.mesh, this.tailLights, this.shadows, this.headlights);
    this.visuals = entrants.map(() => ({
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      heading: 0,
      ground: 0,
      pitch: 0,
      roll: 0,
      squash: 0,
      squashSpeed: 0,
      travelled: 0,
      frontSteer: 0,
      shakeTime: 0,
      motion: {
        time: 0,
        gait: 0,
        stride: 0,
        hop: 0,
        steer: 0,
        drift: 0,
        turbo: 0,
        throttle: 0,
        braking: 0,
        air: 0,
        shake: 0,
      },
    }));
  }

  changeTrack(track: Track): void {
    this.track = track;
  }

  setHeadlights(power: number): void {
    this.headlights.visible = power > 0;
    if (power > 0) this.shared.headlight.uniforms.power.value = power;
  }

  land(car: number, strength: number): void {
    this.visuals[car].squashSpeed -= clamp(strength * 0.32, 0, 4.5);
  }

  shakeHead(car: number): void {
    this.visuals[car].shakeTime = HEAD_SHAKE_TIME;
  }

  update(poses: CarPose[], state: RaceState, inputs: CarInput[], dt: number, calm: boolean): void {
    poses.forEach((pose, index) => {
      this.moveVisual(index, pose, state, dt);
      if (calm) this.visuals[index].squash = 0;
      this.animate(index, state.cars[index], inputs[index], dt);
      this.placeCar(index, state, inputs[index], calm);
    });
    for (const mesh of [this.tailLights, this.shadows, this.headlights]) {
      mesh.instanceMatrix.needsUpdate = true;
    }
    if (this.tailLights.instanceColor) this.tailLights.instanceColor.needsUpdate = true;
  }

  private moveVisual(index: number, pose: CarPose, state: RaceState, dt: number): void {
    const car = state.cars[index];
    const visual = this.visuals[index];
    Object.assign(visual, pose);
    visual.ground = Math.max(groundHeight(this.track, car.place), 0);
    const speed = Math.hypot(pose.vx, pose.vz);
    const forward = pose.vx * Math.cos(pose.heading) + pose.vz * Math.sin(pose.heading);
    const wantedPitch = speed > 3 ? clamp(Math.atan2(pose.vy, speed), -0.4, 0.4) : 0;
    const drifting = car.drift.direction * 0.09;
    const wantedRoll = clamp(car.yawRate * speed * 0.0026 + drifting, -0.17, 0.17);
    visual.pitch = lerp(wantedPitch, visual.pitch, decay(car.airborne ? 5 : 16, dt));
    visual.roll = lerp(wantedRoll, visual.roll, decay(9, dt));
    visual.squashSpeed += (-visual.squash * 260 - visual.squashSpeed * 15) * dt;
    visual.squash = clamp(visual.squash + visual.squashSpeed * dt, -0.26, 0.2);
    visual.travelled += forward * dt;
    const wantedSteer = car.drift.direction !== 0 ? -car.drift.angle * car.drift.direction * 0.7 : car.steer * 0.42;
    visual.frontSteer = lerp(wantedSteer, visual.frontSteer, decay(18, dt));
  }

  private animate(index: number, car: CarState, input: CarInput | undefined, dt: number): void {
    const visual = this.visuals[index];
    const { motion } = visual;
    const speed = Math.hypot(visual.vx, visual.vz);
    const ease = (current: number, wanted: number, rate: number): number => lerp(wanted, current, decay(rate, dt));
    visual.shakeTime = Math.max(0, visual.shakeTime - dt);
    motion.time += dt;
    motion.gait += Math.min(speed * 0.9, FASTEST_GAIT) * dt;
    motion.stride = car.sinkTime > 0 ? 0.5 : ease(motion.stride, clamp(speed / 12, 0, 1), 9);
    motion.steer = visual.frontSteer;
    motion.drift = ease(motion.drift, car.drift.direction, 8);
    motion.turbo = ease(motion.turbo, car.turboActive || car.boostTime > 0 ? 1 : 0, 9);
    motion.throttle = ease(motion.throttle, input?.throttle ?? 0, 10);
    motion.braking = ease(motion.braking, input?.brake ?? 0, 12);
    motion.air = ease(motion.air, car.airborne ? 1 : 0, 9);
    motion.hop =
      Math.abs(Math.sin(motion.time * 9.5 + index)) * clamp(speed / 35, 0, 1) * 0.09 +
      Math.max(visual.squash, 0) * 0.6 +
      motion.air * 0.12;
    motion.shake = Math.sin(visual.shakeTime * 24) * (visual.shakeTime / HEAD_SHAKE_TIME);
  }

  private placeCar(index: number, state: RaceState, input: CarInput | undefined, calm: boolean): void {
    const car = state.cars[index];
    const visual = this.visuals[index];
    const { batch } = this;
    const blinking = car.ghostTime > 0 && Math.floor(car.ghostTime * 9) % 2 === 1;
    const afloat = car.sinkTime > 0;
    const scale = blinking ? 0.0001 : 1;
    const body = new Matrix4().compose(
      new Vector3(visual.x, visual.y + visual.squash, visual.z),
      new Quaternion().setFromEuler(new Euler(visual.roll, -visual.heading, visual.pitch, 'YZX')),
      new Vector3(1, 1 + visual.squash * 0.5, 1),
    );
    const base = new Matrix4().compose(
      new Vector3(visual.x, visual.y, visual.z),
      new Quaternion().setFromEuler(new Euler(visual.roll * 0.3, -visual.heading, visual.pitch, 'YZX')),
      new Vector3(scale, scale, scale),
    );
    const buoyed = new Matrix4()
      .makeRotationY(-visual.heading)
      .setPosition(visual.x, Math.max(visual.y, WATER_LEVEL - COW_DRAUGHT), visual.z);

    const vehicle = batch.vehicles[index];
    batch.draw(vehicle.body, body, !blinking);
    const partMatrices: Matrix4[] = [];
    const shown = (floats: boolean): boolean => !blinking || (floats && afloat);
    vehicle.parts.forEach(({ id, part }) => {
      const { move = [0, 0, 0], turn = [0, 0, 0], scale: size = [1, 1, 1] } =
        calm && part.ornament ? AT_REST : part.pose(visual.motion);
      const matrix = new Matrix4().compose(
        new Vector3(part.at[0] + move[0], part.at[1] + move[1], part.at[2] + move[2]),
        new Quaternion().setFromEuler(new Euler(...turn)),
        new Vector3(...size),
      );
      const parent = part.on === undefined ? (part.floats && afloat ? buoyed : body) : partMatrices[part.on];
      partMatrices.push(matrix.premultiply(parent));
      batch.draw(id, matrix, shown(part.floats === true) && (!part.onlyAfloat || afloat));
    });
    vehicle.running.forEach(({ id, part }) => {
      const matrix = this.runningMatrix(part, visual, car.airborne);
      matrix.premultiply(part.on === undefined ? base : partMatrices[part.on]);
      batch.draw(id, matrix, shown(part.on !== undefined && vehicle.parts[part.on].part.floats === true));
    });

    const braking = (input?.brake ?? 0) > 0;
    const tail = linearColor(PALETTE.port, braking ? 5 : 1.5);
    this.anchors[index].tails.forEach(([x, y, z], side) => {
      const local = new Matrix4().makeTranslation(x, y + visual.squash, z);
      this.tailLights.setMatrixAt(index * 2 + side, local.premultiply(base));
      this.tailLights.setColorAt(index * 2 + side, tail);
    });
    this.placeGroundEffects(index, visual, blinking);
  }

  private runningMatrix(part: RunningPart, visual: CarVisual, airborne: boolean): Matrix4 {
    const { gait, stride } = visual.motion;
    const swings = part.motion === 'swing';
    const spin = swings ? Math.sin(gait + (part.phase ?? 0)) * 0.75 * stride : -visual.travelled / part.size[0];
    const drop = airborne && !swings ? 0.12 : 0;
    return new Matrix4().compose(
      new Vector3(part.at[0], part.at[1] - drop, part.at[2]),
      new Quaternion().setFromEuler(new Euler(0, part.steers ? -visual.frontSteer : 0, spin, 'YXZ')),
      new Vector3(...part.size),
    );
  }

  private placeGroundEffects(index: number, visual: CarVisual, blinking: boolean): void {
    const altitude = Math.max(visual.y - visual.ground, 0);
    const flying = altitude > 0.35;
    const spread = 1 + altitude * 0.13;
    const turn = new Quaternion().setFromEuler(new Euler(0, -visual.heading, flying ? 0 : visual.pitch, 'YZX'));
    const strength = blinking ? 0.0001 : flying ? 1 + clamp(altitude / 1.4, 0, 1) : 1;
    this.shadows.setMatrixAt(
      index,
      new Matrix4().compose(
        new Vector3(visual.x, visual.ground + 0.07, visual.z),
        turn,
        new Vector3(SHADOW_LENGTH * spread, strength, (flying ? SHADOW_LENGTH : SHADOW_WIDTH) * spread),
      ),
    );
    const cos = Math.cos(visual.heading);
    const sin = Math.sin(visual.heading);
    const reach = HEADLIGHT_LENGTH / 2 + 2;
    const dim = blinking ? 0.0001 : clamp(1 - altitude * 0.2, 0.15, 1);
    this.headlights.setMatrixAt(
      index,
      new Matrix4().compose(
        new Vector3(visual.x + cos * reach, visual.ground + 0.12 + Math.tan(visual.pitch) * reach * (flying ? 0 : 1), visual.z + sin * reach),
        turn,
        new Vector3(HEADLIGHT_LENGTH, dim, HEADLIGHT_WIDTH),
      ),
    );
  }

  dispose(): void {
    this.batch.dispose();
    for (const mesh of [this.tailLights, this.shadows, this.headlights]) mesh.dispose();
    returnFleetParts();
  }
}
