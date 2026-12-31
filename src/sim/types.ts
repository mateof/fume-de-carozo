import type { TrackId } from './track/types';
import type { VehicleId } from './vehicles';
import type { WeatherId } from './weather';

export type RoadName = 'main' | 'shortcut';

export interface CarInput {
  throttle: number;
  brake: number;
  steer: number;
  drift: boolean;
  turbo: boolean;
  rescue: boolean;
}

export interface Placement {
  road: RoadName;
  index: number;
  distance: number;
  lateral: number;
}

export interface DriftState {
  direction: -1 | 0 | 1;
  angle: number;
  charge: number;
}

export interface CarState {
  vehicle: VehicleId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  heading: number;
  yawRate: number;
  steer: number;
  airborne: boolean;
  airTime: number;
  drift: DriftState;
  driftRecovery: number;
  boostTime: number;
  turbo: number;
  turboActive: boolean;
  oilTime: number;
  oilImmunity: number;
  oilWobble: number;
  place: Placement;
  onVerge: boolean;
  holdTime: number;
  ghostTime: number;
  sinkTime: number;
  stuckTime: number;
  wrongWayTime: number;
  wrongWay: boolean;
  lap: number;
  nextGate: number;
  lapStartedAt: number;
  bestLap: number | null;
  finishedAt: number | null;
  travelled: number;
  progress: number;
}

export interface CrateState {
  hiddenFor: number;
}

export type RacePhase = 'countdown' | 'racing' | 'finished';

export type SimEvent =
  | { type: 'count'; remaining: number }
  | { type: 'go' }
  | { type: 'wall'; car: number; strength: number; x: number; y: number; z: number }
  | { type: 'bump'; car: number; other: number; strength: number; x: number; y: number; z: number }
  | { type: 'obstacle'; car: number; obstacle: number; strength: number }
  | { type: 'crate'; car: number; crate: number; speed: number }
  | { type: 'oil'; car: number }
  | { type: 'takeoff'; car: number }
  | { type: 'landing'; car: number; strength: number; clean: boolean }
  | { type: 'splash'; car: number }
  | { type: 'rescue'; car: number }
  | { type: 'driftStart'; car: number }
  | { type: 'driftBoost'; car: number; level: 1 | 2 }
  | { type: 'turboStart'; car: number }
  | { type: 'lap'; car: number; lap: number; time: number; best: boolean }
  | { type: 'finish'; car: number };

export interface RaceConditions {
  track: TrackId;
  weather: WeatherId;
  windSeed: number;
}

export interface RaceState {
  conditions: RaceConditions;
  tick: number;
  seed: number;
  laps: number;
  phase: RacePhase;
  time: number;
  cars: CarState[];
  crates: CrateState[];
  events: SimEvent[];
}
