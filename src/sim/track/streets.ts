import { angleDelta, lerp } from '../math';
import type { RoadPoint } from './types';

export interface StreetCorner extends RoadPoint {
  radius: number;
}

const LONGEST_STRAIGHT = 45;
const WIDEST_STEP = Math.PI / 7;

function between(a: RoadPoint, b: RoadPoint, amount: number): RoadPoint {
  return {
    x: lerp(a.x, b.x, amount),
    y: lerp(a.y, b.y, amount),
    z: lerp(a.z, b.z, amount),
    width: lerp(a.width, b.width, amount),
  };
}

function bend(before: RoadPoint, corner: StreetCorner, after: RoadPoint): RoadPoint[] {
  const arriving = Math.atan2(corner.z - before.z, corner.x - before.x);
  const leaving = Math.atan2(after.z - corner.z, after.x - corner.x);
  const turn = angleDelta(arriving, leaving);
  const cut = corner.radius * Math.tan(Math.abs(turn) / 2);
  const side = Math.sign(turn);
  const startX = corner.x - Math.cos(arriving) * cut;
  const startZ = corner.z - Math.sin(arriving) * cut;
  const centerX = startX - Math.sin(arriving) * side * corner.radius;
  const centerZ = startZ + Math.cos(arriving) * side * corner.radius;
  const steps = Math.max(2, Math.ceil(Math.abs(turn) / WIDEST_STEP));
  return Array.from({ length: steps + 1 }, (_, step) => {
    const angle = arriving + (turn * step) / steps;
    return {
      x: centerX + Math.sin(angle) * side * corner.radius,
      y: corner.y,
      z: centerZ - Math.cos(angle) * side * corner.radius,
      width: corner.width,
    };
  });
}

export function streetsThrough(corners: readonly StreetCorner[]): RoadPoint[] {
  const count = corners.length;
  const bends = corners.map((corner, index) =>
    corner.radius > 0 ? bend(corners[(index + count - 1) % count], corner, corners[(index + 1) % count]) : [corner],
  );
  return bends.flatMap((points, index) => {
    const from = points[points.length - 1];
    const to = bends[(index + 1) % count][0];
    const pieces = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / LONGEST_STRAIGHT);
    const straight = Array.from({ length: Math.max(pieces - 1, 0) }, (_, step) => between(from, to, (step + 1) / pieces));
    return [...points.map(({ x, y, z, width }) => ({ x, y, z, width })), ...straight];
  });
}
