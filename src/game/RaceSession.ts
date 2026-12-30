import { GRID_VEHICLES } from '../garage/appearance';
import { blendPoses, type CarPose, poseOf } from '../render/cars/pose';
import type { DrivingLines, Routes } from '../sim/ai/drivingLine';
import {
  createField,
  createSubstitute,
  type DriverField,
  FIELD_SIZE,
  fieldInputs,
  paceField,
  PLAYER_SLOT,
} from '../sim/ai/field';
import type { Difficulty } from '../sim/ai/skill';
import { createRace, IDLE_INPUT, stepRace } from '../sim/race';
import type { Track } from '../sim/track/types';
import { DT } from '../sim/tuning';
import type { CarInput, RaceState, SimEvent } from '../sim/types';
import type { VehicleId } from '../sim/vehicles';
import type { WeatherId } from '../sim/weather';

const MAX_STEPS = 6;

export interface SessionOptions {
  difficulty: Difficulty;
  seed: number;
  withPlayer: boolean;
  laps?: number;
  vehicles?: readonly VehicleId[];
  weather?: WeatherId;
  windSeed?: number;
}

export class RaceSession {
  readonly state: RaceState;
  inputs: CarInput[] = [];
  private readonly field: DriverField;
  private readonly lines: DrivingLines[];
  private before: CarPose[];
  private after: CarPose[];
  private pending = 0;

  constructor(
    private readonly track: Track,
    routes: Routes,
    readonly options: SessionOptions,
  ) {
    this.field = createField(options.difficulty, options.seed, options.withPlayer ? PLAYER_SLOT : null);
    this.state = createRace(track, {
      seed: options.seed,
      cars: FIELD_SIZE,
      laps: options.laps,
      vehicles: options.vehicles ?? GRID_VEHICLES,
      weather: options.weather,
      windSeed: options.windSeed,
    });
    this.lines = paceField(routes, this.state);
    this.after = this.state.cars.map(poseOf);
    this.before = this.after;
  }

  get playerFinished(): boolean {
    return this.state.cars[PLAYER_SLOT].finishedAt !== null;
  }

  skip(seconds: number): void {
    for (let i = 0; i < seconds / DT; i++) this.step(IDLE_INPUT);
  }

  private step(playerInput: CarInput): SimEvent[] {
    this.inputs = fieldInputs(this.track, this.lines, this.state, this.field, playerInput);
    stepRace(this.track, this.state, this.inputs);
    this.before = this.after;
    this.after = this.state.cars.map(poseOf);
    if (this.options.withPlayer && this.playerFinished && this.field[PLAYER_SLOT] === null) {
      this.field[PLAYER_SLOT] = createSubstitute(this.options.seed);
    }
    return this.state.events;
  }

  advance(seconds: number, playerInput: CarInput): SimEvent[] {
    this.pending = Math.min(this.pending + seconds, MAX_STEPS * DT);
    const events: SimEvent[] = [];
    while (this.pending >= DT) {
      this.pending -= DT;
      events.push(...this.step(playerInput));
    }
    return events;
  }

  poses(): CarPose[] {
    const share = this.pending / DT;
    return this.after.map((pose, index) => blendPoses(this.before[index], pose, share));
  }

  get obstacleTime(): number {
    return Math.max(0, this.state.tick - 2) * DT + this.pending;
  }
}
