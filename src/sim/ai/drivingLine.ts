import { handlingOf, type Handling } from '../handling';
import { angleDelta, clamp, lerp } from '../math';
import { driftTurnScale } from '../drift';
import { sweepsAcross, tailOf } from '../obstacles';
import { covers } from '../patches';
import { mainDistanceOf } from '../track/locate';
import type { PatchKind, Road, RoadSample, Track } from '../track/types';
import { CAR, DRIFT, ENGINE } from '../tuning';
import type { RoadName } from '../types';
import { yawLimit } from '../vehicle';

export interface RoutePoint {
  road: RoadName;
  roadDistance: number;
  mainDistance: number;
  x: number;
  z: number;
  tx: number;
  tz: number;
  lateral: number;
  halfWidth: number;
  curvature: number;
  patch: PatchKind | null;
}

export interface LinePoint extends RoutePoint {
  speed: number;
}

export interface Route {
  points: RoutePoint[];
  spacing: number;
}

export interface Routes {
  main: Route;
  shortcut: Route;
}

export interface DrivingLine {
  points: LinePoint[];
  spacing: number;
}

export interface DrivingLines {
  main: DrivingLine;
  shortcut: DrivingLine;
}

interface RouteNode {
  sample: RoadSample;
  road: RoadName;
  roadDistance: number;
  mainDistance: number;
  min: number;
  max: number;
  offset: number;
}

const EDGE_MARGIN = 1.7;
const SMOOTHING_PASSES = 900;
const CURVE_SPAN = 3;
const GRIP_USE = 0.9;
const DRIFT_USE = 0.8;
const BRAKING = 34;
const MIN_CORNER_SPEED = 14;
const HAZARD_LENGTH = 9;

function nodesOf(track: Track, road: Road, from: number, to: number): RouteNode[] {
  const nodes: RouteNode[] = [];
  road.samples.forEach((sample, index) => {
    const roadDistance = index * road.spacing;
    if (roadDistance < from || roadDistance >= to) return;
    const margin = sample.halfWidth - EDGE_MARGIN;
    const place = { road: road.name, index, distance: roadDistance, lateral: 0 };
    nodes.push({
      sample,
      road: road.name,
      roadDistance,
      mainDistance: mainDistanceOf(track, place),
      min: -margin,
      max: margin,
      offset: 0,
    });
  });
  return nodes;
}

function keepClearOfHazards(track: Track, nodes: RouteNode[]): void {
  const { oils, obstacles } = track.definition;
  const hazards = [
    ...oils.map((oil) => ({ ...oil, reach: oil.radius + CAR.halfWidth })),
    ...obstacles.filter((item) => !sweepsAcross(item)).map((item) => {
      const reach = item.radius + CAR.circleRadius + 0.5;
      if ('lateral' in item) return { ...item, reach };
      const lateral = (item.fromLateral + tailOf(item) + item.toLateral) / 2;
      return { ...item, lateral, reach: reach + Math.abs(item.toLateral - lateral) };
    }),
  ];
  for (const node of nodes) {
    for (const hazard of hazards) {
      if (hazard.road !== node.road || Math.abs(node.roadDistance - hazard.distance) > HAZARD_LENGTH) continue;
      const roomLeft = hazard.lateral - hazard.reach - node.min;
      const roomRight = node.max - hazard.lateral - hazard.reach;
      if (roomLeft > roomRight) node.max = Math.min(node.max, hazard.lateral - hazard.reach);
      else node.min = Math.max(node.min, hazard.lateral + hazard.reach);
    }
  }
}

function straighten(nodes: RouteNode[]): void {
  const count = nodes.length;
  for (const node of nodes) node.offset = clamp(node.offset, node.min, node.max);
  for (let pass = 0; pass < SMOOTHING_PASSES; pass++) {
    const reach = pass < SMOOTHING_PASSES / 2 ? 6 : 2;
    for (let i = 0; i < count; i++) {
      const node = nodes[i];
      const before = nodes[(i - reach + count) % count];
      const after = nodes[(i + reach) % count];
      const middleX = (nodeX(before) + nodeX(after)) / 2;
      const middleZ = (nodeZ(before) + nodeZ(after)) / 2;
      const { sample } = node;
      const wanted = -(middleX - sample.x) * sample.tz + (middleZ - sample.z) * sample.tx;
      node.offset = clamp(lerp(node.offset, wanted, 0.6), node.min, node.max);
    }
  }
}

function nodeX(node: RouteNode): number {
  return node.sample.x - node.sample.tz * node.offset;
}

function nodeZ(node: RouteNode): number {
  return node.sample.z + node.sample.tx * node.offset;
}

export function cornerSpeed(curvature: number, handling: Handling): number {
  const bend = Math.abs(curvature);
  let speed = handling.topSpeed * 1.35;
  while (speed > MIN_CORNER_SPEED) {
    const grip = yawLimit(speed, handling) * GRIP_USE;
    const drift =
      speed > DRIFT.minSpeed
        ? (DRIFT.baseTurn + DRIFT.steerTurn) * driftTurnScale(speed) * handling.driftTurn * DRIFT_USE
        : 0;
    if (bend * speed <= Math.max(grip, drift)) break;
    speed -= 0.5;
  }
  return speed;
}

function toRoute(track: Track, nodes: RouteNode[], spacing: number): Route {
  const lasting = track.definition.patches.filter(({ tide }) => !tide);
  const count = nodes.length;
  const at = (index: number): RouteNode => nodes[(index + count) % count];
  const headings = nodes.map((_, i) =>
    Math.atan2(nodeZ(at(i + 1)) - nodeZ(at(i - 1)), nodeX(at(i + 1)) - nodeX(at(i - 1))),
  );
  const points = nodes.map((node, i) => {
    const before = at(i - CURVE_SPAN);
    const after = at(i + CURVE_SPAN);
    const span = Math.hypot(nodeX(after) - nodeX(before), nodeZ(after) - nodeZ(before));
    const turn = angleDelta(headings[(i - CURVE_SPAN + count) % count], headings[(i + CURVE_SPAN) % count]);
    const curvature = turn / Math.max(span, 1);
    const place = { road: node.road, distance: node.roadDistance, lateral: node.offset };
    return {
      road: node.road,
      roadDistance: node.roadDistance,
      mainDistance: node.mainDistance,
      x: nodeX(node),
      z: nodeZ(node),
      tx: Math.cos(headings[i]),
      tz: Math.sin(headings[i]),
      lateral: node.offset,
      halfWidth: node.sample.halfWidth,
      curvature,
      patch: lasting.find((patch) => covers(patch, place))?.kind ?? null,
    };
  });
  return { points, spacing };
}

function paceRoute({ points: shape, spacing }: Route, handling: Handling): DrivingLine {
  const count = shape.length;
  const feltAt = ({ patch }: RoutePoint): Handling => (patch && handling.patches?.[patch]) || handling;
  const points = shape.map((point) => ({ ...point, speed: cornerSpeed(point.curvature, feltAt(point)) }));
  for (let i = count * 2 - 1; i >= 0; i--) {
    const point = points[i % count];
    const next = points[(i + 1) % count];
    const braking = BRAKING * (feltAt(point).brake / ENGINE.brake);
    point.speed = Math.min(point.speed, Math.sqrt(next.speed ** 2 + 2 * braking * spacing));
  }
  return { points, spacing };
}

export function buildRoutes(track: Track): Routes {
  const { main, shortcut, definition } = track;
  const { leavesAt, joinsAt } = definition.shortcut;
  const mainNodes = nodesOf(track, main, 0, main.length);
  const shortcutNodes = [
    ...nodesOf(track, main, 0, leavesAt),
    ...nodesOf(track, shortcut, 0, shortcut.length),
    ...nodesOf(track, main, joinsAt, main.length),
  ];
  for (const nodes of [mainNodes, shortcutNodes]) {
    keepClearOfHazards(track, nodes);
    straighten(nodes);
  }
  return { main: toRoute(track, mainNodes, main.spacing), shortcut: toRoute(track, shortcutNodes, main.spacing) };
}

export function paceRoutes(routes: Routes, handling: Handling): DrivingLines {
  return { main: paceRoute(routes.main, handling), shortcut: paceRoute(routes.shortcut, handling) };
}

export function buildDrivingLines(track: Track): DrivingLines {
  return paceRoutes(buildRoutes(track), handlingOf('lura', 'drizzle'));
}
