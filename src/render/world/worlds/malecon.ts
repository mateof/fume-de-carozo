import type { Group, Material } from 'three';
import { clamp, lerp, smoothstep } from '../../../sim/math';
import { placeOnRoad, pointAt } from '../../../sim/track/locate';
import type { Track } from '../../../sim/track/types';
import type { Atmosphere } from '../../atmosphere/looks';
import { placeInChunks, placeInstances, type Spot } from '../../core/instances';
import { linearColor } from '../../core/palette';
import type { Landscape } from '../landscape';
import { outsideBox, type Relief, SEA_BED, valueNoise } from '../relief';
import { type Area, scatter, split, streetFronts } from '../scenery';
import { clothesLine, FACADE, facade, type FacadeLook, harbourFort, openArcade, palmTree, reefRocks, seaWall } from '../shapes/seafront';
import type { WorldPlan } from '../worldPlan';

const LEVEL = 2.6;
const BAY = { x: 0, z: 190, radius: 327.5, endsAt: 212 };
const MOAT = { x0: 26.5, x1: 73.5, z0: 14, z1: 76 };
const FORT = { x: 286, z: -122, radius: 25 };
const CITY: Area = { x: -330, z: -110, width: 660, depth: 330 };
const GARDEN = { z: -32, wide: 165, deep: 42 };
const WALL_PIECE = 6;
const COLUMNS_EVERY = 6.3;

function coastAt(x: number): number {
  const reach = Math.min(Math.abs(x - BAY.x), BAY.endsAt);
  return BAY.z - Math.sqrt(BAY.radius ** 2 - reach ** 2);
}

const relief: Relief = {
  wildness(x, z) {
    const garden = Math.hypot(x / GARDEN.wide, (z - GARDEN.z) / GARDEN.deep) - 1 + (valueNoise(x / 24, z / 24) - 0.5) * 0.3;
    return Math.max(smoothstep(0.08, -0.08, garden), smoothstep(178, 200, z + (valueNoise(x / 30, z / 30) - 0.5) * 20));
  },

  shore(x, z) {
    const coast = z - coastAt(x) + (Math.abs(x) > BAY.endsAt ? (valueNoise(x / 12, z / 12) - 0.5) * 5 : 0);
    const islet = FORT.radius - Math.hypot(x - FORT.x, z - FORT.z);
    return Math.max(islet, Math.min(coast, outsideBox(x, z, MOAT.x0, MOAT.x1, MOAT.z0, MOAT.z1)));
  },

  natural(x, z, _wild, shore) {
    const worn = (valueNoise(x / 18, z / 18) - 0.5) * 0.24;
    return shore < 0 ? lerp(LEVEL, SEA_BED, clamp(-shore / 1.5, 0, 1)) : LEVEL + worn;
  },
};

const FACADES: FacadeLook[] = [
  { storeys: 3, wall: 0xef8a72, shutters: 0x2f8f8c },
  { storeys: 2, wall: 0x57bdb6, shutters: 0xf4ead2 },
  { storeys: 4, wall: 0xf2dfb4, shutters: 0x3f8f9c },
  { storeys: 3, wall: 0x8fcfc4, shutters: 0xb5523e },
  { storeys: 2, wall: 0xf4b98a, shutters: 0x3a7f86 },
];

function* addCity(group: Group, track: Track, landscape: Landscape, material: Material): Generator<void, void> {
  const fronts = streetFronts(track, landscape, { ...FACADE, setback: 5, accepts: (x, z) => landscape.shore(x, z) > 3 });
  yield;
  for (const [index, spots] of split(fronts, FACADES.length).entries()) {
    group.add(placeInChunks(facade(FACADES[index]), material, spots));
    yield;
  }
  const blocks = scatter(landscape, CITY, {
    tries: 700,
    seed: 90,
    spacing: 24,
    accepts: (x, z, clearance) =>
      clearance > 24 &&
      landscape.shore(x, z) > 22 &&
      landscape.wildness(x, z) < 0.05 &&
      fronts.every((front) => Math.hypot(front.x - x, front.z - z) > 19),
  }).map((spot) => ({ ...spot, scale: 1, turn: Math.round(spot.turn ?? 0) * (Math.PI / 2) }));
  split(blocks, 2).forEach((spots, index) => group.add(placeInChunks(facade(FACADES[index]), material, spots)));
  yield;
  const homes = [...fronts, ...blocks];
  const apart = (x: number, z: number, reach: number): boolean => homes.every((front) => Math.hypot(front.x - x, front.z - z) > reach);
  const palms = scatter(landscape, CITY, {
    tries: 1300,
    seed: 18,
    spacing: 13,
    accepts: (x, z, clearance) => clearance > 5 && landscape.shore(x, z) > 5 && apart(x, z, 13),
  });
  split(palms, 2).forEach((spots, index) => group.add(placeInChunks(palmTree(7 + index), material, spots)));
  yield;
  const courtyards = scatter(landscape, CITY, {
    tries: 900,
    seed: 52,
    spacing: 17,
    accepts: (x, z, clearance) =>
      clearance > 8 && landscape.shore(x, z) > 6 && apart(x, z, 13) && palms.every((palm) => Math.hypot(palm.x - x, palm.z - z) > 6),
  });
  group.add(placeInChunks(clothesLine(), material, courtyards.map((spot) => ({ ...spot, scale: 1 }))));
}

function addSeaWall(group: Group, track: Track, landscape: Landscape, material: Material): void {
  const { main } = track;
  const walls: Spot[] = [];
  const reefs: Spot[] = [];
  for (let distance = 0; distance < main.length; distance += WALL_PIECE) {
    const { halfWidth } = pointAt(main, distance, 0);
    const { x, y, z, tx, tz } = pointAt(main, distance, -(halfWidth + main.verge + 3.7));
    const shore = landscape.shore(x, z);
    if (z > 0 || shore > 8 || shore < 0) continue;
    const turn = -Math.atan2(tz, tx);
    walls.push({ x, y, z, turn });
    const rocks = pointAt(main, distance, -(halfWidth + main.verge + 10));
    if ((distance / WALL_PIECE) % 2 === 0) reefs.push({ x: rocks.x, y: 0, z: rocks.z, turn, scale: 0.9 + ((distance * 7) % 5) * 0.12 });
  }
  group.add(placeInChunks(seaWall(WALL_PIECE + 0.35), material, walls));
  group.add(placeInChunks(reefRocks(12), material, reefs));
}

function isClearOfMain({ main }: Track, x: number, z: number, reach: number): boolean {
  const { index, lateral } = placeOnRoad(main, x, z, null);
  return Math.abs(lateral) > main.samples[index].halfWidth + main.verge + reach;
}

function addArcades(group: Group, track: Track, landscape: Landscape, material: Material): void {
  const { shortcut } = track;
  const spots: Spot[] = [];
  for (let distance = 6; distance < shortcut.length - 4; distance += COLUMNS_EVERY) {
    for (const side of [-1, 1]) {
      const { halfWidth } = pointAt(shortcut, distance, 0);
      const { x, y, z, tx, tz } = pointAt(shortcut, distance, side * (halfWidth + shortcut.verge + 1.5));
      if (landscape.height(x, z) < LEVEL - 0.6 || !isClearOfMain(track, x, z, 4.2)) continue;
      spots.push({ x, y: y - 0.2, z, turn: -Math.atan2(tz, tx) });
    }
  }
  split(spots, 3).forEach((part, index) => group.add(placeInstances(openArcade(index), material, part)));
}

function adapt(look: Atmosphere): Atmosphere {
  const lively = { ...look, foam: Math.max(look.foam, 0.5) };
  return look.sand === 0 ? lively : { ...lively, foam: 1.3, wet: 0.4, flakes: 'foam', spray: linearColor(0xa9cfcd, 0.5), sprayShare: 0.6 };
}

export const maleconWorld: WorldPlan = {
  relief,
  margin: 95,
  water: { x: -800, z: -800, width: 1600, depth: 1100 },
  ground: {
    built: linearColor(0x8f887a),
    wild: linearColor(0x64803f),
    builtShore: linearColor(0x6a665c),
    wildShore: linearColor(0x6a665c),
    surf: 0.6,
    plain: false,
  },
  road: { asphalt: 0x454c52, stone: 0xa89f8c, grass: 0x7a7a5c, dirt: 0x8a7050 },
  lamps: { every: 34, built: 0xffc88a, wild: 0xffc88a, wildShare: 0 },
  beam: null,
  *decorate({ group, track, landscape, solid }) {
    yield* addCity(group, track, landscape, solid);
    yield;
    addSeaWall(group, track, landscape, solid);
    yield;
    addArcades(group, track, landscape, solid);
    group.add(placeInstances(harbourFort(), solid, [{ x: FORT.x, y: LEVEL, z: FORT.z, turn: 0.5 }]));
    return [];
  },
  adapt,
};
