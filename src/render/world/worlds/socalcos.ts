import { type Group, type Material, Vector3 } from 'three';
import { clamp, lerp, smoothstep } from '../../../sim/math';
import { pointAt } from '../../../sim/track/locate';
import type { Track } from '../../../sim/track/types';
import type { Atmosphere } from '../../atmosphere/looks';
import { placeInChunks, placeInstances, type Spot } from '../../core/instances';
import { linearColor } from '../../core/palette';
import type { Landscape } from '../landscape';
import { outsideBox, type Relief, SEA_BED, valueNoise } from '../relief';
import { type Area, facingRoad, scatter, split } from '../scenery';
import { fishingBoat } from '../shapes/harbour';
import {
  chestnutTree,
  dryWall,
  grapeRail,
  hillsideChapel,
  roseBush,
  VINE_ROW,
  vineRow,
  wineCellar,
} from '../shapes/terraces';
import { house } from '../shapes/village';
import type { WorldPlan } from '../worldPlan';

const AREA: Area = { x: -400, z: -250, width: 750, depth: 395 };
const VALLEY = { x0: -300, x1: 234, z0: -164, z1: 1000 };
const RAVINE = { x0: -53.5, x1: -6.5, z0: -400, z1: -30 };
const RIVER = { from: 146, to: 214 };
const LOW = { base: 2.6, rise: 6.6 };
const JUMP_Z = -76;
const HIGH = { step: 2.3, width: 9, terraces: 14 };
const RISER = 0.7;
const CHAPEL = { x: 166, z: -27, turn: 0.35 };
const ROW_GAP = 4.3;
const WALL_ROWS = 4;

function terraced(climb: number): number {
  const level = Math.floor(climb);
  return level + smoothstep(RISER, 1, climb - level);
}

function meander(x: number, z: number): number {
  return (valueNoise(x / 60 + 2, z / 60) - 0.5) * 18;
}

function upTheValley(x: number, z: number): number {
  return outsideBox(x, z, VALLEY.x0, VALLEY.x1, VALLEY.z0, VALLEY.z1) + meander(x, z);
}

function aroundRavine(x: number, z: number): number {
  const beyond = smoothstep(20, 80, Math.abs(z - JUMP_Z));
  const bend = Math.sin((z - JUMP_Z) / 38) * 16 * beyond;
  const ragged = (valueNoise(x / 13 + 5, z / 13) - 0.5) * lerp(1.4, 15, beyond);
  return outsideBox(x + bend, z, RAVINE.x0, RAVINE.x1, RAVINE.z0, RAVINE.z1) + ragged;
}

function lineAt(line: number, x: number): number {
  return line + Math.sin(x / 45) * 7;
}

const relief: Relief = {
  wildness: () => 1,

  shore(x, z) {
    const ragged = (valueNoise(x / 14, z / 14) - 0.5) * 7;
    const river = Math.max(RIVER.from - z, z - RIVER.to) + ragged;
    return Math.min(river, aroundRavine(x, z));
  },

  bank(x, z) {
    return lerp(4.5, 13, smoothstep(0, 18, aroundRavine(x, z)));
  },

  natural(x, z, _wild, shore) {
    const low = LOW.base + smoothstep(118, -126, z + meander(x, z)) * LOW.rise;
    const climb = clamp(upTheValley(x, z) / HIGH.width, 0, HIGH.terraces);
    const across = clamp((z - RIVER.to - 4) / HIGH.width, 0, HIGH.terraces);
    const inland = (z > RIVER.to ? LOW.base : low) + terraced(Math.max(climb, across)) * HIGH.step;
    return shore < 0 ? lerp(inland, SEA_BED, clamp(-shore / 1.3, 0, 1)) : inland;
  },
};

interface Edge {
  x: number;
  z: number;
  outX: number;
  outZ: number;
}

function valleyEdges(): Edge[] {
  const { x0, x1, z0 } = VALLEY;
  const edges: Edge[] = [];
  for (let z = RIVER.from - 18; z > z0; z -= VINE_ROW) edges.push({ x: x0, z, outX: -1, outZ: 0 });
  for (let x = x0; x < x1; x += VINE_ROW) edges.push({ x, z: z0, outX: 0, outZ: -1 });
  for (let z = z0; z < RIVER.from - 18; z += VINE_ROW) edges.push({ x: x1, z, outX: 1, outZ: 0 });
  return edges;
}

function onContour(landscape: Landscape, { x, z, outX, outZ }: Edge, height: number): Spot {
  let out = height;
  for (let i = 0; i < 5; i++) out = height - meander(x + outX * out, z + outZ * out);
  const at = { x: x + outX * out, z: z + outZ * out };
  return { ...at, y: landscape.height(at.x, at.z), turn: outX === 0 ? 0 : Math.PI / 2 };
}

function isWood(x: number, z: number): boolean {
  return valueNoise(x / 44 + 7, z / 44) > 0.77;
}

function isRoomFor(landscape: Landscape, { x, z }: Spot, clearance: number): boolean {
  return landscape.proximity(x, z).clearance > clearance && landscape.shore(x, z) > 3.5;
}

function* addHighTerraces(group: Group, landscape: Landscape, material: Material): Generator<void, void> {
  const edges = valleyEdges();
  const walls: Spot[] = [];
  const vines: Spot[] = [];
  for (let terrace = 0; terrace < 10; terrace++) {
    for (const edge of edges) {
      const wall = onContour(landscape, edge, (terrace + 0.94) * HIGH.width);
      if (isRoomFor(landscape, wall, 6)) walls.push({ ...wall, y: wall.y - HIGH.step + 0.5 });
      for (const share of terrace < 5 ? [0.18, 0.5] : [0.35]) {
        const row = onContour(landscape, edge, (terrace + share) * HIGH.width);
        if (isRoomFor(landscape, row, 4.8)) vines.push(row);
      }
    }
    yield;
  }
  group.add(placeInChunks(dryWall(HIGH.step), material, walls));
  yield;
  for (const [index, spots] of split(vines, 2).entries()) {
    group.add(placeInChunks(vineRow(3 + index), material, spots, false));
    yield;
  }
}

function* addLowVineyards(group: Group, landscape: Landscape, material: Material, taken: Spot[]): Generator<void, void> {
  const vines: Spot[] = [];
  const walls: Spot[] = [];
  const roses: Spot[] = [];
  for (let row = 0; VALLEY.z0 + row * ROW_GAP < RIVER.from - 8; row++) {
    let planted = false;
    for (let x = VALLEY.x0 + 4; x < VALLEY.x1; x += VINE_ROW) {
      const z = lineAt(VALLEY.z0 + row * ROW_GAP, x);
      const spot = { x, y: landscape.height(x, z), z, turn: -Math.atan((Math.cos(x / 45) * 7) / 45) };
      const free =
        landscape.proximity(x, z).clearance < 70 &&
        isRoomFor(landscape, spot, 4.8) &&
        upTheValley(x, z) < 0 &&
        !isWood(x, z) &&
        taken.every((other) => Math.hypot(other.x - x, other.z - z) > (other.scale ?? 1) * 9);
      if (free && !planted) roses.push({ ...spot, x: x - 3.6, scale: 1.2 });
      if (free) (row % WALL_ROWS === 0 ? walls : vines).push(spot);
      planted = free;
    }
    yield;
  }
  group.add(placeInChunks(dryWall(1), material, walls));
  for (const [index, spots] of split(vines, 3).entries()) {
    group.add(placeInChunks(vineRow(11 + index), material, spots, false));
    yield;
  }
  group.add(placeInChunks(roseBush(), material, roses.filter((spot) => isRoomFor(landscape, spot, 1.6)), false));
}

function railPoints(track: Track, landscape: Landscape): Vector3[] {
  const [lower, upper] = track.definition.obstacles.flatMap((item) => (item.kind === 'wagon' ? [item.distance] : [])).sort((a, b) => b - a);
  const across = (distance: number, lateral: number): Vector3 => {
    const { x, y, z } = pointAt(track.main, distance, lateral);
    return new Vector3(x, y + 0.1, z);
  };
  const stops = [across(lower, 26), across(lower, 13), across(lower, -13), across(upper, -13), across(upper, 13), across(upper, 27)];
  return stops.flatMap((stop, index) => {
    const next = stops[index + 1];
    if (!next) return [stop];
    const steps = Math.ceil(stop.distanceTo(next) / 3.5);
    return Array.from({ length: steps }, (_, step) => {
      const point = stop.clone().lerp(next, step / steps);
      const isCrossing = index === 1 || index === 3;
      if (!isCrossing && step > 0) point.y = landscape.height(point.x, point.z) + 0.6;
      return point;
    });
  });
}

function addBuildings(group: Group, landscape: Landscape, material: Material, rail: Vector3[]): Spot[] {
  const cellarAt = rail[0];
  const cellars = [
    { x: cellarAt.x - 11, z: cellarAt.z - 3 },
    { x: 116, z: 66 },
    { x: -196, z: 44 },
  ].map(({ x, z }) => facingRoad(landscape, { x, y: landscape.height(x, z), z }));
  group.add(placeInstances(wineCellar(), material, cellars));
  const chapel = { ...CHAPEL, y: landscape.height(CHAPEL.x, CHAPEL.z), scale: 1 };
  group.add(placeInstances(hillsideChapel(), material, [chapel]));
  const homes = scatter(landscape, AREA, {
    tries: 1500,
    seed: 26,
    spacing: 13,
    accepts: (x, z, clearance) =>
      clearance > 8 &&
      clearance < 26 &&
      landscape.shore(x, z) > 9 &&
      upTheValley(x, z) < 2 &&
      valueNoise(x / 70 + 4, z / 70) > 0.76 &&
      [chapel, ...cellars, ...rail].every((other) => Math.hypot(other.x - x, other.z - z) > 15),
  }).map((spot) => facingRoad(landscape, spot));
  const kinds = [house(2, 0x9b937f, 0x3b444b), house(1, 0xb8b09b, 0x454f56)];
  split(homes, kinds.length).forEach((spots, index) => group.add(placeInChunks(kinds[index], material, spots)));
  return [{ ...chapel, scale: 1.6 }, ...cellars, ...homes, ...rail.map(({ x, y, z }) => ({ x, y, z, scale: 0.55 }))];
}

function addTrees(group: Group, landscape: Landscape, material: Material, taken: Spot[]): void {
  const trees = scatter(landscape, AREA, {
    tries: 1900,
    seed: 15,
    spacing: 7.5,
    accepts: (x, z, clearance) =>
      clearance > 6 &&
      landscape.shore(x, z) > 3 &&
      (isWood(x, z) || landscape.shore(x, z) < 8) &&
      upTheValley(x, z) < 90 &&
      taken.every((other) => Math.hypot(other.x - x, other.z - z) > (other.scale ?? 1) * 10),
  });
  split(trees, 2).forEach((spots, index) => group.add(placeInChunks(chestnutTree(21 + index), material, spots)));
}

function adapt(look: Atmosphere): Atmosphere {
  return look.sand === 0 ? look : { ...look, flakes: 'leaves', spray: look.haze, sprayShare: 0.1 };
}

export const socalcosWorld: WorldPlan = {
  relief,
  margin: 130,
  water: { x: -780, z: -400, width: 1500, depth: 900 },
  ground: {
    built: linearColor(0x7a7358),
    wild: linearColor(0x8a8150),
    builtShore: linearColor(0x55534a),
    wildShore: linearColor(0x5c594e),
    surf: 0,
    plain: false,
  },
  road: { asphalt: 0x464a50, stone: 0x7d7668, grass: 0x66703f, dirt: 0x7a6247 },
  lamps: { every: 58, built: 0xffb878, wild: 0xffcf9c, wildShare: 1 },
  beam: null,
  *decorate({ group, track, landscape, solid, marks }) {
    const rail = railPoints(track, landscape);
    group.add(placeInstances(grapeRail(rail), marks, [{ x: 0, y: 0, z: 0 }]));
    const taken = addBuildings(group, landscape, solid, rail);
    yield;
    yield* addHighTerraces(group, landscape, solid);
    yield;
    yield* addLowVineyards(group, landscape, solid, taken);
    yield;
    addTrees(group, landscape, solid, taken);
    group.add(
      placeInstances(fishingBoat(0xe6e1d2, 0x7b3f58), solid, [
        { x: -150, y: 0, z: 172, turn: 0.2 },
        { x: 96, y: 0, z: 186, turn: 3 },
      ]),
    );
    return [];
  },
  adapt,
};
