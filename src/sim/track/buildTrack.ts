import { angleDelta, lerp } from '../math';
import type { RoadName } from '../types';
import type { Road, RoadPoint, RoadSample, Track, TrackDefinition } from './types';

const TARGET_SPACING = 2;
const STEPS_PER_SEGMENT = 40;

function knot(previous: number, a: RoadPoint, b: RoadPoint): number {
  return previous + Math.sqrt(Math.hypot(b.x - a.x, b.z - a.z));
}

function blend(a: RoadPoint, b: RoadPoint, amount: number): RoadPoint {
  return {
    x: lerp(a.x, b.x, amount),
    y: lerp(a.y, b.y, amount),
    z: lerp(a.z, b.z, amount),
    width: lerp(a.width, b.width, amount),
  };
}

function centripetalPoint(
  p0: RoadPoint,
  p1: RoadPoint,
  p2: RoadPoint,
  p3: RoadPoint,
  amount: number,
): RoadPoint {
  const t0 = 0;
  const t1 = knot(t0, p0, p1);
  const t2 = knot(t1, p1, p2);
  const t3 = knot(t2, p2, p3);
  const t = lerp(t1, t2, amount);
  const a1 = blend(p0, p1, (t - t0) / (t1 - t0));
  const a2 = blend(p1, p2, (t - t1) / (t2 - t1));
  const a3 = blend(p2, p3, (t - t2) / (t3 - t2));
  const b1 = blend(a1, a2, (t - t0) / (t2 - t0));
  const b2 = blend(a2, a3, (t - t1) / (t3 - t1));
  return blend(b1, b2, (t - t1) / (t2 - t1));
}

function mirrored(end: RoadPoint, inner: RoadPoint): RoadPoint {
  return { ...end, x: end.x * 2 - inner.x, z: end.z * 2 - inner.z };
}

function densePath(points: RoadPoint[], closed: boolean): RoadPoint[] {
  const count = points.length;
  const segments = closed ? count : count - 1;
  const at = (index: number): RoadPoint => {
    if (closed) return points[(index + count) % count];
    if (index < 0) return mirrored(points[0], points[1]);
    if (index >= count) return mirrored(points[count - 1], points[count - 2]);
    return points[index];
  };
  const path: RoadPoint[] = [];
  for (let segment = 0; segment < segments; segment++) {
    for (let step = 0; step < STEPS_PER_SEGMENT; step++) {
      path.push(
        centripetalPoint(
          at(segment - 1),
          at(segment),
          at(segment + 1),
          at(segment + 2),
          step / STEPS_PER_SEGMENT,
        ),
      );
    }
  }
  path.push(closed ? path[0] : points[count - 1]);
  return path;
}

function evenlySpaced(path: RoadPoint[], closed: boolean): { points: RoadPoint[]; length: number } {
  const distances = [0];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    distances.push(distances[i - 1] + Math.hypot(b.x - a.x, b.z - a.z));
  }
  const length = distances[distances.length - 1];
  const intervals = Math.round(length / TARGET_SPACING);
  const count = closed ? intervals : intervals + 1;
  const points: RoadPoint[] = [];
  let cursor = 0;
  for (let i = 0; i < count; i++) {
    const wanted = (i * length) / intervals;
    while (cursor < path.length - 2 && distances[cursor + 1] < wanted) cursor++;
    const span = distances[cursor + 1] - distances[cursor];
    points.push(blend(path[cursor], path[cursor + 1], span > 0 ? (wanted - distances[cursor]) / span : 0));
  }
  return { points, length };
}

export function buildRoad(name: RoadName, points: RoadPoint[], closed: boolean, verge: number): Road {
  const { points: even, length } = evenlySpaced(densePath(points, closed), closed);
  const count = even.length;
  const spacing = length / (closed ? count : count - 1);
  const neighbour = (index: number): RoadPoint =>
    closed ? even[(index + count) % count] : even[Math.min(Math.max(index, 0), count - 1)];
  const samples: RoadSample[] = even.map((point, index) => {
    const before = neighbour(index - 1);
    const after = neighbour(index + 1);
    const span = Math.hypot(after.x - before.x, after.z - before.z);
    return {
      x: point.x,
      y: point.y,
      z: point.z,
      tx: (after.x - before.x) / span,
      tz: (after.z - before.z) / span,
      halfWidth: point.width / 2,
      curvature: 0,
    };
  });
  samples.forEach((sample, index) => {
    const before = samples[closed ? (index - 2 + count) % count : Math.max(index - 2, 0)];
    const after = samples[closed ? (index + 2) % count : Math.min(index + 2, count - 1)];
    const turn = angleDelta(Math.atan2(before.tz, before.tx), Math.atan2(after.tz, after.tx));
    sample.curvature = turn / (4 * spacing);
  });
  return { name, closed, samples, spacing, length, verge };
}

export function buildTrack(definition: TrackDefinition): Track {
  return {
    definition,
    main: buildRoad('main', definition.points, true, definition.verge),
    shortcut: buildRoad('shortcut', definition.shortcut.points, false, definition.shortcut.verge),
  };
}
