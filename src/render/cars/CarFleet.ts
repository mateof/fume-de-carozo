import {
  BoxGeometry,
  DynamicDrawUsage,
  Euler,
  Group,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
} from 'three';
import type { Entrant } from '../../garage/appearance';
import { clamp, decay, lerp } from '../../sim/math';
import { groundHeight } from '../../sim/track/ground';
import type { Track } from '../../sim/track/types';
import type { CarInput, RaceState } from '../../sim/types';
import { linearColor, PALETTE } from '../core/palette';
import { BODY_PLANS } from './carBody';
import { createCarModel, createWheelModel } from './carModel';
import { createBlobShadows, createHeadlights } from './groundGlow';
import type { CarPose } from './pose';

const WHEELS = 4;
const WHEEL_HEIGHT = 0.4;
const HEADLIGHT_LENGTH = 19;
const HEADLIGHT_WIDTH = 9;
const CAR_SCALE = 1.12;

export interface CarVisual extends CarPose {
  ground: number;
  pitch: number;
  roll: number;
  squash: number;
  squashSpeed: number;
  wheelTurn: number;
  frontSteer: number;
}

export class CarFleet {
  readonly group = new Group();
  readonly visuals: CarVisual[];
  private readonly bodies: Mesh[];
  private readonly wheels: InstancedMesh;
  private readonly tailLights: InstancedMesh;
  private readonly shadows: InstancedMesh;
  private readonly headlights: InstancedMesh;
  private readonly plans;

  constructor(
    private readonly track: Track,
    entrants: Entrant[],
    paint: Material,
    solid: Material,
  ) {
    const count = entrants.length;
    this.plans = entrants.map((entrant) => BODY_PLANS[entrant.car.body]);
    this.bodies = entrants.map((entrant) => {
      const mesh = new Mesh(createCarModel(entrant), paint);
      mesh.castShadow = true;
      mesh.rotation.order = 'YZX';
      return mesh;
    });
    this.wheels = new InstancedMesh(createWheelModel(), solid, count * WHEELS);
    this.wheels.instanceMatrix.setUsage(DynamicDrawUsage);
    this.wheels.frustumCulled = false;
    this.tailLights = new InstancedMesh(new BoxGeometry(0.08, 0.13, 0.5), new MeshBasicMaterial(), count * 2);
    this.tailLights.instanceMatrix.setUsage(DynamicDrawUsage);
    this.tailLights.frustumCulled = false;
    this.shadows = createBlobShadows(count);
    this.headlights = createHeadlights(count);
    this.group.add(...this.bodies, this.wheels, this.tailLights, this.shadows, this.headlights);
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
      wheelTurn: 0,
      frontSteer: 0,
    }));
  }

  land(car: number, strength: number): void {
    this.visuals[car].squashSpeed -= clamp(strength * 0.32, 0, 4.5);
  }

  update(poses: CarPose[], state: RaceState, inputs: CarInput[], dt: number): void {
    poses.forEach((pose, index) => {
      this.moveVisual(index, pose, state, dt);
      this.placeCar(index, state, inputs[index]);
    });
    for (const mesh of [this.wheels, this.tailLights, this.shadows, this.headlights]) {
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
    visual.wheelTurn += (forward * dt) / WHEEL_HEIGHT;
    const wantedSteer = car.drift.direction !== 0 ? -car.drift.angle * car.drift.direction * 0.7 : car.steer * 0.42;
    visual.frontSteer = lerp(wantedSteer, visual.frontSteer, decay(18, dt));
  }

  private placeCar(index: number, state: RaceState, input: CarInput | undefined): void {
    const car = state.cars[index];
    const visual = this.visuals[index];
    const body = this.bodies[index];
    const blinking = car.ghostTime > 0 && Math.floor(car.ghostTime * 9) % 2 === 1;
    const scale = blinking ? 0.0001 : CAR_SCALE;
    body.position.set(visual.x, visual.y + visual.squash, visual.z);
    body.rotation.set(visual.roll, -visual.heading, visual.pitch);
    body.scale.set(scale, scale * (1 + visual.squash * 0.5), scale);
    body.updateMatrix();

    const plan = this.plans[index];
    const base = new Matrix4().compose(
      new Vector3(visual.x, visual.y, visual.z),
      new Quaternion().setFromEuler(new Euler(visual.roll * 0.3, -visual.heading, visual.pitch, 'YZX')),
      new Vector3(scale, scale, scale),
    );
    for (let wheel = 0; wheel < WHEELS; wheel++) {
      const front = wheel < 2;
      const side = wheel % 2 === 0 ? -1 : 1;
      const drop = car.airborne ? -0.12 : 0;
      const local = new Matrix4().compose(
        new Vector3(front ? plan.frontWheel : plan.rearWheel, WHEEL_HEIGHT + drop, side * plan.wheelTrack),
        new Quaternion().setFromEuler(new Euler(0, front ? -visual.frontSteer : 0, -visual.wheelTurn, 'YXZ')),
        new Vector3(1, 1, 1),
      );
      this.wheels.setMatrixAt(index * WHEELS + wheel, local.premultiply(base));
    }

    const braking = (input?.brake ?? 0) > 0;
    const tail = linearColor(PALETTE.port, braking ? 5 : 1.5);
    for (const side of [0, 1]) {
      const local = new Matrix4().makeTranslation(plan.stations[0].x - 0.03, 0.68 + visual.squash, side === 0 ? -0.42 : 0.42);
      this.tailLights.setMatrixAt(index * 2 + side, local.premultiply(base));
      this.tailLights.setColorAt(index * 2 + side, tail);
    }
    this.placeGroundEffects(index, visual, blinking);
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
        new Vector3(5.6 * spread, strength, (flying ? 5.6 : 3.4) * spread),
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
    this.bodies.forEach((body) => body.geometry.dispose());
  }
}
