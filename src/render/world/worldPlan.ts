import type { Color, Group, Material } from 'three';
import type { HourId } from '../../atmosphere/hours';
import type { Track } from '../../sim/track/types';
import type { Atmosphere } from '../atmosphere/looks';
import type { Landscape } from './landscape';
import type { Relief } from './relief';

export interface WaterArea {
  x: number;
  z: number;
  width: number;
  depth: number;
}

export interface GroundLook {
  built: Color;
  wild: Color;
  builtShore: Color;
  wildShore: Color;
  surf: number;
  plain: boolean;
  terraced?: boolean;
}

export interface RoadLook {
  asphalt: number;
  stone: number;
  grass: number;
  dirt: number;
  cobbles?: number;
}

export interface LampLook {
  every: number;
  built: number;
  wild: number;
  wildShare: number;
}

export interface Decoration {
  group: Group;
  track: Track;
  landscape: Landscape;
  solid: Material;
  marks: Material;
}

export interface Moving {
  update(time: number): void;
}

export interface WorldPlan {
  relief: Relief;
  margin: number;
  water: WaterArea;
  ground: GroundLook;
  road: RoadLook;
  lamps: LampLook;
  beam: { x: number; z: number; rise: number } | null;
  decorate(decoration: Decoration): Generator<void, Moving[]>;
  adapt?(atmosphere: Atmosphere, hour: HourId): Atmosphere;
}
