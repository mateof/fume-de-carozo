import { PerspectiveCamera, Vector2, Vector3 } from 'three';
import { angleDelta, clamp, decay, lerp } from '../sim/math';
import type { CarVisual } from './cars/CarFleet';

export type CameraMode = 'follow' | 'north';

const TILT = 0.88;
const BASE_FOV = 40;
const TURN_RATE = 3.1;
const LEAD_RATE = 3.6;
const NORTH_BEARING = -Math.PI / 2;

export interface CameraSettings {
  mode: CameraMode;
  calm: boolean;
}

export class CameraRig {
  readonly camera = new PerspectiveCamera(BASE_FOV, 1, 1, 620);
  readonly focus = new Vector3();
  readonly subject = new Vector3();
  readonly heading = new Vector2(1, 0);
  settings: CameraSettings = { mode: 'follow', calm: false };
  private bearing = 0;
  private leadX = 0;
  private leadZ = 0;
  private distance = 40;
  private shake = 0;
  private time = 0;
  private portrait = 0;
  private started = false;
  private raise = 0;
  private width = 1;
  private height = 1;

  resize(width: number, height: number): void {
    this.camera.aspect = width / height;
    this.portrait = clamp((1.15 - width / height) / 0.6, 0, 1);
    this.camera.updateProjectionMatrix();
    this.raise = lerp(0.055, 0.1, this.portrait);
    this.width = width;
    this.height = height;
  }

  jolt(strength: number): void {
    if (!this.settings.calm) this.shake = Math.min(1, this.shake + strength);
  }

  cut(): void {
    this.started = false;
  }

  private watch(car: CarVisual): void {
    this.subject.set(car.x, car.ground, car.z);
    this.heading.set(Math.cos(car.heading), Math.sin(car.heading));
  }

  followCar(car: CarVisual, turbo: boolean, dt: number): void {
    this.watch(car);
    const speed = Math.hypot(car.vx, car.vz);
    const forward = car.vx * Math.cos(car.heading) + car.vz * Math.sin(car.heading);
    const travel = speed > 6 && forward > 0 ? Math.atan2(car.vz, car.vx) : car.heading;
    const wantedBearing =
      this.settings.mode === 'north' ? NORTH_BEARING : travel + angleDelta(travel, car.heading) * 0.35;
    const lead = 5 + speed * (this.settings.mode === 'north' ? 0.24 : 0.17);
    const wantedLeadX = Math.cos(travel) * lead;
    const wantedLeadZ = Math.sin(travel) * lead;
    const wantedDistance = 47 + speed * 0.2 + (turbo ? 3 : 0) + this.portrait * 13 + Math.max(car.y - car.ground, 0) * 0.7;

    if (!this.started) {
      this.started = true;
      this.bearing = wantedBearing;
      this.leadX = wantedLeadX;
      this.leadZ = wantedLeadZ;
      this.distance = wantedDistance;
      this.camera.fov = BASE_FOV;
    }
    this.bearing += angleDelta(this.bearing, wantedBearing) * (1 - decay(TURN_RATE, dt));
    this.leadX = lerp(wantedLeadX, this.leadX, decay(LEAD_RATE, dt));
    this.leadZ = lerp(wantedLeadZ, this.leadZ, decay(LEAD_RATE, dt));
    this.distance = lerp(wantedDistance, this.distance, decay(2.4, dt));
    const wantedFov = BASE_FOV + (turbo && !this.settings.calm ? 8 : 0);
    this.camera.fov = lerp(wantedFov, this.camera.fov, decay(5, dt));

    this.focus.set(car.x + this.leadX, lerp(car.ground, car.y, 0.4) + 0.8, car.z + this.leadZ);
    const back = Math.cos(TILT) * this.distance;
    this.camera.position.set(
      this.focus.x - Math.cos(this.bearing) * back,
      this.focus.y + Math.sin(TILT) * this.distance,
      this.focus.z - Math.sin(this.bearing) * back,
    );
    this.camera.lookAt(this.focus);
    this.camera.setViewOffset(this.width, this.height, 0, this.height * this.raise, this.width, this.height);
    this.applyShake(turbo, dt);
    this.camera.updateProjectionMatrix();
  }

  private applyShake(turbo: boolean, dt: number): void {
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 2.6);
    const amount = this.shake ** 2 * 1.5 + (turbo && !this.settings.calm ? 0.045 : 0);
    if (amount <= 0) return;
    this.camera.position.x += Math.sin(this.time * 71) * amount;
    this.camera.position.y += Math.sin(this.time * 93 + 1) * amount * 0.6;
    this.camera.position.z += Math.sin(this.time * 83 + 2) * amount;
    this.camera.rotateZ(Math.sin(this.time * 57) * amount * 0.012);
  }

  get viewBearing(): number {
    return Math.atan2(this.focus.z - this.camera.position.z, this.focus.x - this.camera.position.x);
  }

  project(car: CarVisual, height: number): { x: number; y: number } {
    this.camera.updateMatrixWorld();
    const spot = new Vector3(car.x, car.y + height, car.z).project(this.camera);
    return { x: ((spot.x + 1) / 2) * this.width, y: ((1 - spot.y) / 2) * this.height };
  }

  cruise(car: CarVisual, dt: number): void {
    this.watch(car);
    this.time += dt;
    const swing = this.settings.calm ? 0 : Math.sin(this.time * 0.11) * 0.5;
    const travel = Math.atan2(car.vz, car.vx || 0.001);
    if (!this.started) {
      this.started = true;
      this.bearing = travel;
      this.focus.set(car.x, car.y, car.z);
    }
    this.bearing += angleDelta(this.bearing, travel) * (1 - decay(0.7, dt));
    this.focus.x = lerp(car.x + car.vx * 0.32, this.focus.x, decay(3, dt));
    this.focus.y = lerp(car.y, this.focus.y, decay(3, dt));
    this.focus.z = lerp(car.z + car.vz * 0.32, this.focus.z, decay(3, dt));
    const angle = this.bearing + swing;
    const wide = 1 - this.portrait;
    const aside = wide * 8;
    const look = new Vector3(
      this.focus.x + Math.sin(angle) * aside,
      this.focus.y + 1,
      this.focus.z - Math.cos(angle) * aside,
    );
    this.camera.clearViewOffset();
    this.camera.fov = 44;
    this.camera.position.set(look.x - Math.cos(angle) * 30, look.y + 25, look.z - Math.sin(angle) * 30);
    this.camera.lookAt(look);
    this.camera.updateProjectionMatrix();
  }
}
