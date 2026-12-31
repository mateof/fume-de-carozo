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
  tailX: number;
  tailZ: number;
}

export function obstacleLateral(obstacle: ObstacleDefinition, time: number): number {
  if ('lateral' in obstacle) return obstacle.lateral;
  const swing = 0.5 - 0.5 * Math.cos((time / obstacle.period + obstacle.phase) * TAU);
  return lerp(obstacle.fromLateral, obstacle.toLateral, swing);
}

export function sweepsAcross(obstacle: ObstacleDefinition): boolean {
  return obstacle.kind === 'wagon' || obstacle.kind === 'gondola';
}

export function tailOf(obstacle: ObstacleDefinition): number {
  if ('lateral' in obstacle) return 0;
  return (obstacle.tail ?? 0) * Math.sign(obstacle.fromLateral - obstacle.toLateral);
}

export function obstacleBody(track: Track, obstacle: ObstacleDefinition, time: number): ObstacleBody {
  const lateral = obstacleLateral(obstacle, time);
  const speed = (lateral - obstacleLateral(obstacle, time - DT)) / DT;
  const pose = pointAt(roadOf(track, obstacle.road), obstacle.distance, lateral);
  const tail = tailOf(obstacle);
  return {
    x: pose.x,
    y: pose.y,
    z: pose.z,
    vx: -pose.tz * speed,
    vz: pose.tx * speed,
    lateral,
    tailX: -pose.tz * tail,
    tailZ: pose.tx * tail,
  };
}
