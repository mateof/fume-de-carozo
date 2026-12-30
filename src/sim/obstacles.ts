import { TAU, lerp } from './math';
import { pointAt, roadOf } from './track/locate';
import type { ObstacleDefinition, Track } from './track/types';
import { DT } from './tuning';

export interface ObstacleBody {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  lateral: number;
}

export function obstacleLateral(obstacle: ObstacleDefinition, time: number): number {
  if ('lateral' in obstacle) return obstacle.lateral;
  const swing = 0.5 - 0.5 * Math.cos((time / obstacle.period + obstacle.phase) * TAU);
  return lerp(obstacle.fromLateral, obstacle.toLateral, swing);
}

export function obstacleBody(track: Track, obstacle: ObstacleDefinition, time: number): ObstacleBody {
  const lateral = obstacleLateral(obstacle, time);
  const speed = (lateral - obstacleLateral(obstacle, time - DT)) / DT;
  const pose = pointAt(roadOf(track, obstacle.road), obstacle.distance, lateral);
  return { x: pose.x, y: pose.y, z: pose.z, vx: -pose.tz * speed, vz: pose.tx * speed, lateral };
}
