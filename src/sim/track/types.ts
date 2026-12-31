import type { RoadName } from '../types';

export interface RoadPoint {
  x: number;
  z: number;
  y: number;
  width: number;
}

export interface RampDefinition {
  road: RoadName;
  distance: number;
  length: number;
  height: number;
  lateral: number;
  width: number;
}

export const TRACK_IDS = ['peirao-vello', 'bertoa', 'estrada-do-cabo', 'socalcos', 'riachuelo', 'malecon'] as const;

export type TrackId = (typeof TRACK_IDS)[number];

export interface PuddleDefinition {
  road: RoadName;
  distance: number;
  lateral: number;
  radius: number;
}

export const PATCH_KINDS = ['dirt', 'sand', 'ice', 'wood', 'wash'] as const;

export type PatchKind = (typeof PATCH_KINDS)[number];

export interface Tide {
  period: number;
  phase: number;
  wet: number;
}

export interface PatchDefinition {
  kind: PatchKind;
  road: RoadName;
  from: number;
  to: number;
  lateral: number;
  width: number;
  tide?: Tide;
}

export interface OilDefinition {
  road: RoadName;
  distance: number;
  lateral: number;
  radius: number;
}

export interface FixedObstacle {
  kind: 'bollard' | 'granite' | 'tyres';
  road: RoadName;
  distance: number;
  lateral: number;
  radius: number;
  height: number;
}

export interface MovingObstacle {
  kind: 'forklift' | 'buoy' | 'truck' | 'wagon' | 'gondola';
  road: RoadName;
  distance: number;
  fromLateral: number;
  toLateral: number;
  period: number;
  phase: number;
  radius: number;
  height: number;
  tail?: number;
}

export type ObstacleDefinition = FixedObstacle | MovingObstacle;

export interface CrateDefinition {
  road: RoadName;
  distance: number;
  lateral: number;
}

export interface ShortcutDefinition {
  leavesAt: number;
  joinsAt: number;
  points: RoadPoint[];
  verge: number;
  gap: { from: number; to: number };
  minTurbo: number;
  savingDistance: number;
}

export interface TrackDefinition {
  id: TrackId;
  laps: number;
  verge: number;
  points: RoadPoint[];
  gates: number[];
  shortcut: ShortcutDefinition;
  ramps: RampDefinition[];
  oils: OilDefinition[];
  puddles: PuddleDefinition[];
  patches: PatchDefinition[];
  obstacles: ObstacleDefinition[];
  crates: CrateDefinition[];
}

export interface RoadSample {
  x: number;
  y: number;
  z: number;
  tx: number;
  tz: number;
  halfWidth: number;
  curvature: number;
}

export interface Road {
  name: RoadName;
  closed: boolean;
  samples: RoadSample[];
  spacing: number;
  length: number;
  verge: number;
}

export interface Track {
  definition: TrackDefinition;
  main: Road;
  shortcut: Road;
}
