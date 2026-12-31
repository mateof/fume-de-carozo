import { Color, Group, type Texture } from 'three';
import { driftLevel } from '../../sim/drift';
import { clamp } from '../../sim/math';
import { patchUnder } from '../../sim/patches';
import type { Track } from '../../sim/track/types';
import { DT } from '../../sim/tuning';
import type { RaceState, SimEvent } from '../../sim/types';
import type { Atmosphere } from '../atmosphere/looks';
import type { CarFleet, CarVisual } from '../cars/CarFleet';
import type { Point } from '../cars/models/vehicleModel';
import { linearColor, PALETTE } from '../core/palette';
import type { CourseProps } from '../world/courseProps';
import { LightTrails } from './LightTrails';
import { Particles } from './Particles';
import { SkidMarks } from './SkidMarks';

const MIST = linearColor(0xb9cbca, 0.55);
const SMOKE_BY_LEVEL = [linearColor(0xe4ece8, 0.8), linearColor(0xffe08a, 1.15), linearColor(0xff8f55, 1.3)];
const SPARK_BY_LEVEL = [linearColor(PALETTE.foam, 1.2), linearColor(PALETTE.maize, 3), linearColor(PALETTE.ember, 4.2)];
const WATER = linearColor(0xbfe6e4, 0.8);
const SCRAPE = linearColor(0xffb060, 4);
const DUST = linearColor(0x8c9a86, 0.5);
const SOIL = linearColor(0xb07a4a, 0.75);
const FLAME = linearColor(PALETTE.maize, 3.4);
const FLAME_HOT = linearColor(PALETTE.ember, 3.6);
const TAIL_TRAIL = linearColor(PALETTE.port, 0.9);
const TURBO_TRAIL = linearColor(PALETTE.ember, 2.4);

const SPAWNERS = 4;

const random = (size: number): number => (Math.random() - 0.5) * 2 * size;

const pick = <T>(options: readonly T[]): T => options[Math.floor(Math.random() * options.length)];

function worldPoint(visual: CarVisual, [x, y, z]: Point): { x: number; y: number; z: number } {
  const cos = Math.cos(visual.heading);
  const sin = Math.sin(visual.heading);
  return { x: visual.x + cos * x - sin * z, y: visual.y + y, z: visual.z + sin * x + cos * z };
}

export class RaceEffects {
  readonly group = new Group();
  readonly puffs: Particles;
  readonly sparks: Particles;
  private readonly skids: SkidMarks;
  private readonly trails: LightTrails;
  private readonly trailColors: Color[];
  private readonly carry: number[];
  private trailClock = 0;
  private spray = linearColor(0x9fc3c4, 0.5);
  private sprayShare = 1;
  private loose = DUST;

  constructor(
    private readonly cars: number,
    puff: Texture,
  ) {
    this.puffs = new Particles(900, puff);
    this.sparks = new Particles(500, null);
    this.skids = new SkidMarks(cars * 2);
    this.trails = new LightTrails(cars * 2);
    this.trailColors = Array.from({ length: cars }, () => new Color());
    this.carry = new Array<number>(cars * SPAWNERS).fill(0);
    this.group.add(this.skids.mesh, this.trails.mesh, this.puffs.points, this.sparks.points);
  }

  setShare(share: number): void {
    this.puffs.setShare(share);
    this.sparks.setShare(share);
  }

  setGround({ spray, sprayShare, snow, sand }: Atmosphere): void {
    this.spray = spray;
    this.sprayShare = sprayShare;
    this.loose = snow > 0 || sand > 0 ? spray : DUST;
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

  update(track: Track, fleet: CarFleet, state: RaceState, dt: number, pixelScale: number): void {
    this.trailClock += dt;
    const addLinks = this.trailClock > 1 / 60;
    if (addLinks) this.trailClock %= 1 / 60;
    for (let index = 0; index < this.cars; index++) {
      this.followCar(track, index, fleet, state, dt);
      if (addLinks) this.extendTrails(index, fleet, state);
    }
    this.trails.update((trail) => this.trailColors[Math.floor(trail / 2)]);
    this.skids.update(dt);
    this.puffs.update(dt, pixelScale);
    this.sparks.update(dt, pixelScale);
  }

  private followCar(track: Track, index: number, fleet: CarFleet, state: RaceState, dt: number): void {
    const car = state.cars[index];
    const visual = fleet.visuals[index];
    const { smoke, exhaust } = fleet.anchors[index];
    const speed = Math.hypot(visual.vx, visual.vz);
    const cos = Math.cos(visual.heading);
    const sin = Math.sin(visual.heading);
    const lateral = Math.abs(-visual.vx * sin + visual.vz * cos);
    const drifting = car.drift.direction !== 0;
    const level = driftLevel(car.drift.charge);
    const skidding = car.airborne ? 0 : clamp((lateral - 3) / 12, 0, 1) * 0.72;
    const paved = car.airborne || car.onVerge ? undefined : patchUnder(track, car.place, state.tick * DT)?.kind;
    const soft = car.onVerge || paved === 'dirt' || paved === 'sand';
    const loose = paved === 'dirt' ? SOIL : this.loose;
    const launching = !car.airborne && speed > 0.5 && speed < 13 && state.phase === 'racing' ? 0.5 : 0;
    for (const side of [0, 1]) {
      const { x, z } = worldPoint(visual, smoke[side]);
      const strength = soft || paved === 'wash' ? 0 : Math.max(skidding, launching, car.oilTime > 0 ? 0.3 : 0);
      this.skids.trace(index * 2 + side, x, visual.ground, z, strength);
    }
    if (car.holdTime > 0 || car.sinkTime > 0) return;
    this.breathe(index, fleet, dt);
    if (car.airborne) return;

    const smokeRate = drifting ? 62 : launching > 0 ? 40 : skidding > 0.3 ? 26 : 0;
    for (let i = this.due(index * SPAWNERS, smokeRate, dt); i > 0; i--) {
      const wheel = worldPoint(visual, pick(smoke));
      this.puffs.spawn({
        x: wheel.x + random(0.25),
        y: visual.y + 0.35,
        z: wheel.z + random(0.25),
        vx: visual.vx * 0.22 + random(1.6),
        vy: 1.1 + Math.random() * 1.3,
        vz: visual.vz * 0.22 + random(1.6),
        life: 0.75 + Math.random() * 0.55,
        size: 1,
        growth: 4.6,
        color: soft ? loose : SMOKE_BY_LEVEL[drifting ? level : 0],
        alpha: 0.42,
        drag: 1.6,
      });
    }
    const wet = speed > 20 ? clamp((speed - 20) / 30, 0, 1) * 26 : 0;
    for (let i = this.due(index * SPAWNERS + 1, soft || paved === 'wash' ? wet * 1.6 : wet * this.sprayShare, dt); i > 0; i--) {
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
        color: soft ? loose : paved === 'wash' ? WATER : this.spray,
        alpha: 0.2,
        gravity: 3,
      });
    }
    const sparkRate = car.turboActive || car.boostTime > 0 ? 120 : drifting && level > 0 ? 34 * level : 0;
    for (let i = this.due(index * SPAWNERS + 2, sparkRate, dt); i > 0; i--) {
      const flame = car.turboActive || car.boostTime > 0;
      const source = worldPoint(visual, pick(flame ? exhaust : smoke));
      this.sparks.spawn({
        x: source.x,
        y: flame ? source.y : visual.y + 0.15,
        z: source.z,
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

  splash(index: number, fleet: CarFleet): void {
    const { x, ground, z, vx, vz } = fleet.visuals[index];
    const count = Math.round(clamp(Math.hypot(vx, vz) * 0.6, 4, 24));
    this.burst(this.puffs, count, { x, y: ground, z }, { spread: 8, rise: 6, life: 0.6, size: 0.7, growth: 2.2, color: WATER, alpha: 0.5, gravity: 14 });
  }

  private breathe(index: number, fleet: CarFleet, dt: number): void {
    const { chimney } = fleet.anchors[index];
    if (!chimney) return;
    const visual = fleet.visuals[index];
    for (let i = this.due(index * SPAWNERS + 3, visual.motion[chimney.when] * 13, dt); i > 0; i--) {
      this.puffs.spawn({
        ...worldPoint(visual, chimney.at),
        vx: visual.vx * 0.45 + random(0.6),
        vy: 2.4 + Math.random(),
        vz: visual.vz * 0.45 + random(0.6),
        life: 0.6,
        size: 0.5,
        growth: 1.9,
        color: linearColor(chimney.color, 0.7),
        alpha: 0.5,
        drag: 1.4,
      });
    }
  }

  private extendTrails(index: number, fleet: CarFleet, state: RaceState): void {
    const car = state.cars[index];
    const visual = fleet.visuals[index];
    const speed = Math.hypot(visual.vx, visual.vz);
    const boosting = car.turboActive || car.boostTime > 0;
    const wanted = boosting ? TURBO_TRAIL : TAIL_TRAIL;
    this.trailColors[index].lerp(wanted, 0.2);
    const power = car.holdTime > 0 ? 0 : boosting ? 0.8 : clamp((speed - 18) / 40, 0, 1) * 0.3;
    for (const side of [0, 1]) {
      const { x, y, z } = worldPoint(visual, fleet.anchors[index].tails[side]);
      this.trails.push(
        index * 2 + side,
        x,
        y,
        z,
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
    if (event.type === 'wall' || event.type === 'bump' || event.type === 'obstacle') fleet.shakeHead(event.car);
    if (event.type === 'bump') fleet.shakeHead(event.other);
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
