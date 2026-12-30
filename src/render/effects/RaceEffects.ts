import { Color, Group, type Texture } from 'three';
import { driftLevel } from '../../sim/drift';
import { clamp } from '../../sim/math';
import type { RaceState, SimEvent } from '../../sim/types';
import type { CarFleet, CarVisual } from '../cars/CarFleet';
import { linearColor, PALETTE } from '../core/palette';
import type { CourseProps } from '../world/courseProps';
import { LightTrails } from './LightTrails';
import { Particles } from './Particles';
import { SkidMarks } from './SkidMarks';

const MIST = linearColor(0xb9cbca, 0.55);
const SMOKE_BY_LEVEL = [linearColor(0xe4ece8, 0.8), linearColor(0xffe08a, 1.15), linearColor(0xff8f55, 1.3)];
const SPARK_BY_LEVEL = [linearColor(PALETTE.foam, 1.2), linearColor(PALETTE.maize, 3), linearColor(PALETTE.ember, 4.2)];
const SPRAY = linearColor(0x9fc3c4, 0.5);
const WATER = linearColor(0xbfe6e4, 0.8);
const SCRAPE = linearColor(0xffb060, 4);
const DUST = linearColor(0x8c9a86, 0.5);
const FLAME = linearColor(PALETTE.maize, 3.4);
const FLAME_HOT = linearColor(PALETTE.ember, 3.6);
const TAIL_TRAIL = linearColor(PALETTE.port, 0.9);
const TURBO_TRAIL = linearColor(PALETTE.ember, 2.4);

const random = (size: number): number => (Math.random() - 0.5) * 2 * size;

export class RaceEffects {
  readonly group = new Group();
  readonly puffs: Particles;
  readonly sparks: Particles;
  private readonly skids: SkidMarks;
  private readonly trails: LightTrails;
  private readonly trailColors: Color[];
  private readonly carry: number[];
  private trailClock = 0;

  constructor(
    private readonly cars: number,
    puff: Texture,
  ) {
    this.puffs = new Particles(900, puff);
    this.sparks = new Particles(500, null);
    this.skids = new SkidMarks(cars * 2);
    this.trails = new LightTrails(cars * 2);
    this.trailColors = Array.from({ length: cars }, () => new Color());
    this.carry = new Array<number>(cars * 3).fill(0);
    this.group.add(this.skids.mesh, this.trails.mesh, this.puffs.points, this.sparks.points);
  }

  setShare(share: number): void {
    this.puffs.setShare(share);
    this.sparks.setShare(share);
  }

  reset(): void {
    this.skids.clear();
  }

  private due(slot: number, rate: number, dt: number): number {
    this.carry[slot] += rate * dt;
    const whole = Math.floor(this.carry[slot]);
    this.carry[slot] -= whole;
    return whole;
  }

  update(fleet: CarFleet, state: RaceState, dt: number, pixelScale: number): void {
    this.trailClock += dt;
    const addLinks = this.trailClock > 1 / 60;
    if (addLinks) this.trailClock %= 1 / 60;
    for (let index = 0; index < this.cars; index++) {
      const visual = fleet.visuals[index];
      this.followCar(index, visual, state, dt);
      if (addLinks) this.extendTrails(index, visual, state);
    }
    this.trails.update((trail) => this.trailColors[Math.floor(trail / 2)]);
    this.skids.update(dt);
    this.puffs.update(dt, pixelScale);
    this.sparks.update(dt, pixelScale);
  }

  private followCar(index: number, visual: CarVisual, state: RaceState, dt: number): void {
    const car = state.cars[index];
    const speed = Math.hypot(visual.vx, visual.vz);
    const cos = Math.cos(visual.heading);
    const sin = Math.sin(visual.heading);
    const lateral = Math.abs(-visual.vx * sin + visual.vz * cos);
    const drifting = car.drift.direction !== 0;
    const level = driftLevel(car.drift.charge);
    const skidding = car.airborne ? 0 : clamp((lateral - 3) / 12, 0, 1) * 0.72;
    const launching = !car.airborne && speed > 0.5 && speed < 13 && state.phase === 'racing' ? 0.5 : 0;
    for (const side of [0, 1]) {
      const offset = side === 0 ? -0.98 : 0.98;
      const x = visual.x - cos * 1.45 - sin * offset;
      const z = visual.z - sin * 1.45 + cos * offset;
      const strength = car.onVerge ? 0 : Math.max(skidding, launching, car.oilTime > 0 ? 0.3 : 0);
      this.skids.trace(index * 2 + side, x, visual.ground, z, strength);
    }
    if (car.airborne || car.holdTime > 0 || car.sinkTime > 0) return;

    const smokeRate = drifting ? 62 : launching > 0 ? 40 : skidding > 0.3 ? 26 : 0;
    for (let i = this.due(index * 3, smokeRate, dt); i > 0; i--) {
      const side = Math.random() < 0.5 ? -0.95 : 0.95;
      this.puffs.spawn({
        x: visual.x - cos * 1.5 - sin * side + random(0.25),
        y: visual.y + 0.35,
        z: visual.z - sin * 1.5 + cos * side + random(0.25),
        vx: visual.vx * 0.22 + random(1.6),
        vy: 1.1 + Math.random() * 1.3,
        vz: visual.vz * 0.22 + random(1.6),
        life: 0.75 + Math.random() * 0.55,
        size: 1,
        growth: 4.6,
        color: car.onVerge ? DUST : SMOKE_BY_LEVEL[drifting ? level : 0],
        alpha: 0.42,
        drag: 1.6,
      });
    }
    const wet = speed > 20 ? clamp((speed - 20) / 30, 0, 1) * 26 : 0;
    for (let i = this.due(index * 3 + 1, car.onVerge ? wet * 1.6 : wet, dt); i > 0; i--) {
      this.puffs.spawn({
        x: visual.x - cos * 2 + random(0.9),
        y: visual.y + 0.25,
        z: visual.z - sin * 2 + random(0.9),
        vx: visual.vx * 0.5 + random(1.5),
        vy: 1.6 + Math.random() * 1.4,
        vz: visual.vz * 0.5 + random(1.5),
        life: 0.42,
        size: 0.5,
        growth: 2,
        color: car.onVerge ? DUST : SPRAY,
        alpha: 0.2,
        gravity: 3,
      });
    }
    const sparkRate = car.turboActive || car.boostTime > 0 ? 120 : drifting && level > 0 ? 34 * level : 0;
    for (let i = this.due(index * 3 + 2, sparkRate, dt); i > 0; i--) {
      const flame = car.turboActive || car.boostTime > 0;
      const side = Math.random() < 0.5 ? -1 : 1;
      const offset = side * (flame ? 0.33 : 0.95);
      this.sparks.spawn({
        x: visual.x - cos * (flame ? 2.45 : 1.5) - sin * offset,
        y: visual.y + (flame ? 0.5 : 0.15),
        z: visual.z - sin * (flame ? 2.45 : 1.5) + cos * offset,
        vx: visual.vx * (flame ? 0.62 : 0.3) + random(flame ? 1.4 : 5),
        vy: flame ? 0.4 : 2 + Math.random() * 4,
        vz: visual.vz * (flame ? 0.62 : 0.3) + random(flame ? 1.4 : 5),
        life: flame ? 0.16 + Math.random() * 0.12 : 0.3,
        size: flame ? 1.7 : 0.42,
        growth: flame ? -1 : -0.2,
        color: flame ? (Math.random() < 0.5 ? FLAME : FLAME_HOT) : SPARK_BY_LEVEL[level],
        alpha: flame ? 0.8 : 1,
        gravity: flame ? 0 : 14,
      });
    }
  }

  private extendTrails(index: number, visual: CarVisual, state: RaceState): void {
    const car = state.cars[index];
    const speed = Math.hypot(visual.vx, visual.vz);
    const boosting = car.turboActive || car.boostTime > 0;
    const cos = Math.cos(visual.heading);
    const sin = Math.sin(visual.heading);
    const wanted = boosting ? TURBO_TRAIL : TAIL_TRAIL;
    this.trailColors[index].lerp(wanted, 0.2);
    const power = car.holdTime > 0 ? 0 : boosting ? 0.8 : clamp((speed - 18) / 40, 0, 1) * 0.3;
    for (const side of [0, 1]) {
      const offset = side === 0 ? -0.55 : 0.55;
      this.trails.push(
        index * 2 + side,
        visual.x - cos * 2.35 - sin * offset,
        visual.y + 0.72,
        visual.z - sin * 2.35 + cos * offset,
        visual.heading,
        boosting ? 0.62 : 0.4,
        power,
      );
    }
  }

  private burst(
    system: Particles,
    count: number,
    at: { x: number; y: number; z: number },
    options: { spread: number; rise: number; life: number; size: number; growth: number; color: Color; alpha: number; gravity: number },
  ): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const push = options.spread * (0.35 + Math.random() * 0.65);
      system.spawn({
        x: at.x + random(0.3),
        y: at.y + 0.3,
        z: at.z + random(0.3),
        vx: Math.cos(angle) * push,
        vy: options.rise * (0.3 + Math.random() * 0.7),
        vz: Math.sin(angle) * push,
        life: options.life * (0.6 + Math.random() * 0.4),
        size: options.size,
        growth: options.growth,
        color: options.color,
        alpha: options.alpha,
        gravity: options.gravity,
        drag: 1.2,
      });
    }
  }

  handle(event: SimEvent, fleet: CarFleet, props: CourseProps, state: RaceState): void {
    if (event.type === 'wall' || event.type === 'bump') {
      const count = Math.round(clamp(event.strength * 1.6, 3, 34));
      const at = { x: event.x, y: event.y + 0.4, z: event.z };
      this.burst(this.sparks, count, at, { spread: 9, rise: 7, life: 0.45, size: 0.5, growth: -0.3, color: SCRAPE, alpha: 1, gravity: 20 });
      return;
    }
    if (!('car' in event)) return;
    const visual = fleet.visuals[event.car];
    const at = { x: visual.x, y: visual.ground, z: visual.z };
    if (event.type === 'obstacle') {
      this.burst(this.sparks, 26, at, { spread: 11, rise: 9, life: 0.5, size: 0.6, growth: -0.3, color: SCRAPE, alpha: 1, gravity: 20 });
      this.burst(this.puffs, 8, at, { spread: 5, rise: 2, life: 0.7, size: 1.4, growth: 3, color: MIST, alpha: 0.4, gravity: 0 });
    } else if (event.type === 'landing') {
      fleet.land(event.car, event.strength);
      const count = Math.round(clamp(event.strength * 1.6, 4, 22));
      this.burst(this.puffs, count, at, { spread: 9, rise: 1.4, life: 0.65, size: 1.1, growth: 3.4, color: MIST, alpha: 0.42, gravity: 0 });
    } else if (event.type === 'splash') {
      this.burst(this.puffs, 46, { ...at, y: 0 }, { spread: 9, rise: 15, life: 1.2, size: 1.2, growth: 3, color: WATER, alpha: 0.7, gravity: 18 });
    } else if (event.type === 'crate') {
      const car = state.cars[event.car];
      props.throwCrate(event.crate, car.vx, car.vz);
      this.burst(this.sparks, 12, at, { spread: 7, rise: 7, life: 0.4, size: 0.45, growth: -0.2, color: SPARK_BY_LEVEL[0], alpha: 0.9, gravity: 18 });
    } else if (event.type === 'driftBoost') {
      this.burst(this.sparks, 16 * event.level, at, { spread: 9, rise: 4, life: 0.4, size: 0.8, growth: -0.4, color: SPARK_BY_LEVEL[event.level], alpha: 1, gravity: 8 });
    } else if (event.type === 'rescue') {
      this.burst(this.puffs, 12, at, { spread: 4, rise: 3, life: 0.8, size: 1.4, growth: 3, color: MIST, alpha: 0.45, gravity: 0 });
    }
  }
}
