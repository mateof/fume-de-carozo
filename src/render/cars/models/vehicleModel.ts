import type { BufferGeometry } from 'three';
import type { Entrant } from '../../../garage/appearance';
import type { RunningShape } from './runningShapes';

export type Point = [x: number, y: number, z: number];

export interface Motion {
  time: number;
  gait: number;
  stride: number;
  hop: number;
  steer: number;
  drift: number;
  turbo: number;
  throttle: number;
  braking: number;
  air: number;
  shake: number;
}

export interface PartPose {
  move?: Point;
  turn?: Point;
  scale?: Point;
}

export interface MovingPart {
  geometry: BufferGeometry;
  at: Point;
  pose(motion: Motion): PartPose;
  on?: number;
  ornament?: boolean;
  floats?: boolean;
  onlyAfloat?: boolean;
}

export interface RunningPart {
  shape: RunningShape;
  at: Point;
  size: Point;
  motion: 'roll' | 'swing';
  steers?: boolean;
  phase?: number;
  on?: number;
}

export interface Chimney {
  at: Point;
  when: 'throttle' | 'turbo';
  color: number;
}

export interface VehicleModel {
  body: BufferGeometry;
  parts: MovingPart[];
  running: RunningPart[];
  tails: [Point, Point];
  exhaust: Point[];
  smoke: [Point, Point];
  chimney?: Chimney;
}

export type VehicleBuilder = (entrant: Entrant) => VehicleModel;

export const SIDES = [-1, 1] as const;

export function mirrored([x, y, z]: Point): [Point, Point] {
  return [
    [x, y, -z],
    [x, y, z],
  ];
}
