import { Color, type Group, type Material, Vector3 } from 'three';
import type { HourId } from '../../../atmosphere/hours';
import { clamp, lerp, smoothstep } from '../../../sim/math';
import { pointAt } from '../../../sim/track/locate';
import { socalcos } from '../../../sim/track/socalcos';
import type { Track } from '../../../sim/track/types';
import type { Atmosphere } from '../../atmosphere/looks';
import { placeInChunks, placeInstances, type Spot } from '../../core/instances';
import { linearColor } from '../../core/palette';
import type { Landscape } from '../landscape';
import { outsideBox, type Relief, type RoadProximity, SEA_BED, valueNoise } from '../relief';
import { type Area, facingRoad, scatter, split } from '../scenery';
import { fishingBoat } from '../shapes/harbour';
import {
  chestnutTree,
  grapeRail,
  hillsideChapel,
  roseBush,
  terraceWall,
  VINE_ROW,
  vineRow,
  wineCellar,
} from '../shapes/terraces';
import { house } from '../shapes/village';
import type { WorldPlan } from '../worldPlan';

const AREA: Area = { x: -400, z: -250, width: 750, depth: 395 };
const RAVINE = { x0: -53.5, x1: -6.5, z0: -400, z1: -30 };
const RIVER = { from: 146, to: 214 };
const JUMP_Z = -76;
const TERRACE = { first: 6.5, width: 8, step: 2.5, count: 5 };
const TERRACE_CHUNK = 60;
const SUMMIT = TERRACE.first + TERRACE.width * TERRACE.count;
const SNAP = 3.2;
const LOWEST = 1.3;
const FAR_BANK = 2.6;
const VINES_AT = [2.7, 5.6];
const CHAPEL = { x: 158, z: -26, turn: 0.1 };

interface Climb {
  along: number;
  dirX: number;
  dirZ: number;
}

function climbAt(x: number, z: number, near: RoadProximity): Climb {
  if (z > RIVER.to) return { along: z - RIVER.to, dirX: 0, dirZ: 1 };
  const away = Math.hypot(x - near.x, z - near.z) || 1;
  return { along: near.clearance, dirX: (x - near.x) / away, dirZ: (z - near.z) / away };
}

function terracesAt(along: number): number {
  return clamp(Math.floor((along - TERRACE.first) / TERRACE.width) + 1, 0, TERRACE.count);
}

function slopeAt(x: number, z: number): number {
  if (z > RIVER.to) return 1;
  const uphill = smoothstep(42, 50 + Math.max(-110 - z, 0) * 0.8, outsideBox(x, z, RAVINE.x0, RAVINE.x1, RAVINE.z0, RAVINE.z1));
  return 2 * Math.min(uphill, smoothstep(119, 105, z)) - 1;
}

const HEIGHTS = [...socalcos.points, ...socalcos.shortcut.points];

function roadLevel(x: number, z: number): number {
  let total = 0;
  let weights = 0;
  for (const point of HEIGHTS) {
    const weight = 1 / ((point.x - x) ** 2 + (point.z - z) ** 2 + 30) ** 2;
    total += point.y * weight;
    weights += weight;
  }
  return total / weights - 0.4;
}

function aroundRavine(x: number, z: number): number {
  const beyond = smoothstep(20, 80, Math.abs(z - JUMP_Z));
  const bend = Math.sin((z - JUMP_Z) / 38) * 16 * beyond;
  const ragged = (valueNoise(x / 13 + 5, z / 13) - 0.5) * lerp(1.4, 15, beyond);
  return outsideBox(x + bend, z, RAVINE.x0, RAVINE.x1, RAVINE.z0, RAVINE.z1) + ragged;
}

const relief: Relief = {
  wildness: () => 1,

  shore(x, z) {
    const ragged = (valueNoise(x / 14, z / 14) - 0.5) * 7;
    const river = Math.max(RIVER.from - z, z - RIVER.to) + ragged;
    return Math.min(river, aroundRavine(x, z));
  },

  bank: () => 4,

  natural(x, z, _wild, shore, near) {
    const base = z > RIVER.to ? FAR_BANK : roadLevel(x, z);
    const terraces = terracesAt(climbAt(x, z, near).along);
    const ground = Math.max(base + terraces * TERRACE.step * slopeAt(x, z), LOWEST);
    return shore < 0 ? lerp(ground, SEA_BED, clamp(-shore / 1.3, 0, 1)) : ground;
  },

  settle(x, z, near) {
    const { along, dirX, dirZ } = climbAt(x, z, near);
    const terrace = clamp(Math.round((along - TERRACE.first) / TERRACE.width), 0, TERRACE.count - 1);
    const wall = TERRACE.first + terrace * TERRACE.width;
    if (Math.abs(along - wall) > SNAP) return { x, z, near };
    const shift = (along < wall ? wall - 0.15 : wall + 0.35) - along;
    const clearance = z > RIVER.to ? near.clearance : near.clearance + shift;
    return { x: x + dirX * shift, z: z + dirZ * shift, near: { ...near, clearance } };
  },
};

function isWood(x: number, z: number): boolean {
  return valueNoise(x / 44 + 7, z / 44) > 0.8;
}

function isRoomFor(landscape: Landscape, { x, z }: Spot, clearance: number): boolean {
  return landscape.proximity(x, z).clearance > clearance && landscape.shore(x, z) > 3.5;
}

function isFree(taken: Spot[], { x, z }: Spot, room: number): boolean {
  return taken.every((other) => Math.hypot(other.x - x, other.z - z) > (other.scale ?? 1) * room);
}

function contour(track: Track, landscape: Landscape, out: number): Spot[] {
  const spots: Spot[] = [];
  for (const road of [track.main, track.shortcut]) {
    for (const side of [-1, 1]) {
      let last: Spot | null = null;
      for (let distance = 0; distance < road.length; distance += 0.5) {
        const { halfWidth } = pointAt(road, distance, 0);
        const { x, z, tx, tz } = pointAt(road, distance, side * (halfWidth + road.verge + out));
        if (last && Math.hypot(x - last.x, z - last.z) < VINE_ROW) continue;
        if (Math.abs(landscape.proximity(x, z).clearance - out) > 0.3) continue;
        last = { x, y: 0, z, turn: -Math.atan2(tz, tx) };
        spots.push(last);
      }
    }
  }
  for (let x = AREA.x; x < AREA.x + AREA.width; x += VINE_ROW) spots.push({ x, y: 0, z: RIVER.to + out, turn: 0 });
  return spots.map((spot) => ({ ...spot, y: landscape.height(spot.x, spot.z) }));
}

function wallAt(landscape: Landscape, { x, z, turn = 0 }: Spot): { top: number; drop: number; facing: number } {
  const [acrossX, acrossZ] = [Math.sin(turn) * 0.6, Math.cos(turn) * 0.6];
  const sides = [-1, 1].map((side) => landscape.height(x + acrossX * side, z + acrossZ * side));
  const [behind, ahead] = sides;
  return { top: Math.max(behind, ahead), drop: Math.abs(behind - ahead), facing: behind < ahead ? turn + Math.PI : turn };
}

function* addTerraces(group: Group, track: Track, landscape: Landscape, material: Material, taken: Spot[]): Generator<void, void> {
  const walls: Spot[] = [];
  const vines: Spot[] = [];
  const roses: Spot[] = [];
  for (let terrace = 0; terrace < TERRACE.count; terrace++) {
    const wall = TERRACE.first + terrace * TERRACE.width;
    for (const spot of contour(track, landscape, wall)) {
      const { top, drop, facing } = wallAt(landscape, spot);
      if (drop > 0.7 && isRoomFor(landscape, spot, 5) && isFree(taken, spot, 6)) {
        walls.push({ ...spot, y: top - TERRACE.step, turn: facing });
      }
    }
    yield;
    for (const row of VINES_AT) {
      let planted = false;
      for (const spot of contour(track, landscape, wall + row)) {
        const free = isRoomFor(landscape, spot, 5) && !isWood(spot.x, spot.z) && isFree(taken, spot, 9);
        if (free) (planted ? vines : roses).push(spot);
        planted = free;
      }
      yield;
    }
  }
  group.add(placeInChunks(terraceWall(TERRACE.step), material, walls, false, TERRACE_CHUNK));
  yield;
  for (const [index, spots] of split(vines, 3).entries()) {
    group.add(placeInChunks(vineRow(3 + index), material, spots, false, TERRACE_CHUNK));
    yield;
  }
  group.add(placeInChunks(roseBush(), material, roses, false));
}

function highestAround(landscape: Landscape, { x, z }: Vector3): number {
  return Math.max(...[-4, 0, 4].map((ahead) => landscape.height(x, z + ahead)));
}

function railPoints(track: Track, landscape: Landscape): Vector3[] {
  const [lower, upper] = track.definition.obstacles.flatMap((item) => (item.kind === 'wagon' ? [item.distance] : [])).sort((a, b) => b - a);
  const across = (distance: number, lateral: number): Vector3 => {
    const { x, y, z } = pointAt(track.main, distance, lateral);
    return new Vector3(x, y + 0.1, z);
  };
  const stops = [across(lower, 20), across(lower, 13), across(lower, -13), across(upper, -13), across(upper, 13), across(upper, 27)];
  return stops.flatMap((stop, index) => {
    const next = stops[index + 1];
    if (!next) return [stop];
    const steps = Math.ceil(stop.distanceTo(next) / 3.5);
    return Array.from({ length: steps }, (_, step) => {
      const point = stop.clone().lerp(next, step / steps);
      const isCrossing = index === 1 || index === 3;
      if (!isCrossing && step > 0) point.y = highestAround(landscape, point) + 0.5;
      return point;
    });
  });
}

function addBuildings(group: Group, landscape: Landscape, material: Material, rail: Vector3[]): Spot[] {
  const cellarAt = rail[0];
  const cellars = [
    { x: cellarAt.x - 11, z: cellarAt.z + 1 },
    { x: 116, z: 66 },
    { x: -196, z: 44 },
  ].map(({ x, z }) => facingRoad(landscape, { x, y: landscape.height(x, z), z }));
  group.add(placeInstances(wineCellar(), material, cellars));
  const chapel = { ...CHAPEL, y: landscape.height(CHAPEL.x, CHAPEL.z), scale: 1 };
  group.add(placeInstances(hillsideChapel(), material, [chapel]));
  const homes = scatter(landscape, AREA, {
    tries: 3600,
    seed: 26,
    spacing: 13,
    accepts: (x, z, clearance) =>
      clearance > TERRACE.first &&
      clearance < 32 &&
      Math.abs(((clearance - TERRACE.first) % TERRACE.width) - TERRACE.width / 2) < 0.9 &&
      landscape.shore(x, z) > 9 &&
      valueNoise(x / 70 + 4, z / 70) > 0.72 &&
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
      (isWood(x, z) || landscape.shore(x, z) < 8 || clearance > SUMMIT) &&
      clearance < 85 &&
      taken.every((other) => Math.hypot(other.x - x, other.z - z) > (other.scale ?? 1) * 10),
  });
  split(trees, 2).forEach((spots, index) => group.add(placeInChunks(chestnutTree(21 + index), material, spots)));
}

const GOLDEN = {
  haze: linearColor(0xf0c488, 0.82),
  sun: new Color(0xffb560),
  skyLight: new Color(0xa9bce8),
  seaCrest: linearColor(0xe0a878),
  glint: linearColor(0xffd9a0, 1.1),
};

function gild(look: Atmosphere): Atmosphere {
  return { ...look, ...GOLDEN, sunPower: Math.max(look.sunPower, 7.5), sunFrom: [-46, 21, -20], fill: look.fill * 0.62, hazeDensity: Math.min(look.hazeDensity, 0.0105) };
}

function adapt(look: Atmosphere, hour: HourId): Atmosphere {
  const lit = hour === 'dawn' && look.rain.share === 0 && look.snow === 0 ? gild(look) : look;
  return look.sand === 0 ? lit : { ...lit, flakes: 'leaves', spray: lit.haze, sprayShare: 0.1 };
}

export const socalcosWorld: WorldPlan = {
  relief,
  margin: 130,
  water: { x: -780, z: -400, width: 1500, depth: 900 },
  ground: {
    built: linearColor(0x6f7650),
    wild: linearColor(0x74804a),
    builtShore: linearColor(0x55534a),
    wildShore: linearColor(0x5c594e),
    surf: 0,
    plain: false,
    terraced: true,
  },
  road: { asphalt: 0x464a50, stone: 0x7d7668, grass: 0x66703f, dirt: 0x7a6247 },
  lamps: { every: 58, built: 0xffb878, wild: 0xffcf9c, wildShare: 1 },
  beam: null,
  *decorate({ group, track, landscape, solid, marks }) {
    const rail = railPoints(track, landscape);
    group.add(placeInstances(grapeRail(rail), marks, [{ x: 0, y: 0, z: 0 }]));
    const taken = addBuildings(group, landscape, solid, rail);
    yield;
    yield* addTerraces(group, track, landscape, solid, taken);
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
