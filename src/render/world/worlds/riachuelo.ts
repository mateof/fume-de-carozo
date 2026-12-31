import type { Group, Material } from 'three';
import { clamp, lerp } from '../../../sim/math';
import { pointAt } from '../../../sim/track/locate';
import type { Track } from '../../../sim/track/types';
import type { Atmosphere } from '../../atmosphere/looks';
import { placeInChunks, placeInstances, type Spot } from '../../core/instances';
import { linearColor } from '../../core/palette';
import type { Landscape } from '../landscape';
import { outsideBox, type Relief, SEA_BED, valueNoise } from '../relief';
import { type Area, scatter, split, streetFronts } from '../scenery';
import { dockSide, warehouse } from '../shapes/estate';
import { crateStack, dockCrane } from '../shapes/harbour';
import { chestnutTree } from '../shapes/terraces';
import { barge, ironBridge, TIN_HOUSE, tinHouse, type TinHouseLook, transporterBridge } from '../shapes/riverside';
import type { WorldPlan } from '../worldPlan';

const LEVEL = 2.6;
const RIVER = { from: 122, to: 184 };
const CANAL = { x0: 62.5, x1: 109.5, z0: 40, z1: 400 };
const BRIDGE_X = -112;
const YARDS: Area = { x: -300, z: -180, width: 640, depth: 300 };
const NO_BUILDING_NEAR_TOWERS = 27;

const relief: Relief = {
  wildness: () => 0,

  shore(x, z) {
    const river = Math.max(RIVER.from - z, z - RIVER.to);
    return Math.min(river, outsideBox(x, z, CANAL.x0, CANAL.x1, CANAL.z0, CANAL.z1 - 2 * Math.max(0, z - RIVER.to)));
  },

  natural(x, z, _wild, shore) {
    const worn = (valueNoise(x / 20, z / 20) - 0.5) * 0.3;
    return shore < 0 ? lerp(LEVEL, SEA_BED, clamp(-shore / 1.5, 0, 1)) : LEVEL + worn;
  },
};

const HOUSES: TinHouseLook[] = [
  { storeys: 2, wall: 0x2f5fa8, trim: 0xf2c230, accent: 0xd2573a, roof: 0xb8553a },
  { storeys: 2, wall: 0xf0bd35, trim: 0x2a4f94, accent: 0x2f8f86, roof: 0x3f6fb0 },
  { storeys: 3, wall: 0xc9543a, trim: 0xf4e3bd, accent: 0x35609f, roof: 0xd9a441 },
  { storeys: 2, wall: 0x2f8f86, trim: 0xe98a3a, accent: 0xf0bd35, roof: 0xa8492f },
  { storeys: 3, wall: 0x4a77b8, trim: 0xe9e2cc, accent: 0xc97a3f, roof: 0x4f9f97 },
  { storeys: 1, wall: 0xe08a4a, trim: 0x2a4f94, accent: 0x3f9a6a, roof: 0x8b9a9c },
];

function towersAt(track: Track): Spot {
  const platform = track.definition.obstacles.find(({ kind }) => kind === 'gondola')!;
  const { x, y, z, tx, tz } = pointAt(track.main, platform.distance, 0);
  return { x, y, z, turn: -Math.atan2(tz, tx) };
}

function* addHouses(group: Group, track: Track, landscape: Landscape, material: Material): Generator<void, Spot[]> {
  const towers = towersAt(track);
  const homes = streetFronts(track, landscape, {
    ...TIN_HOUSE,
    setback: 4.6,
    accepts: (x, z) =>
      landscape.shore(x, z) > 3 && Math.hypot(x - towers.x, z - towers.z) > NO_BUILDING_NEAR_TOWERS && Math.abs(x - BRIDGE_X) > (z > 100 ? 7 : 0),
  });
  yield;
  for (const [index, spots] of split(homes, HOUSES.length).entries()) {
    group.add(placeInChunks(tinHouse(HOUSES[index]), material, spots));
    yield;
  }
  return homes;
}

function addYards(group: Group, landscape: Landscape, material: Material, homes: Spot[]): void {
  const apart = (x: number, z: number, reach: number): boolean => homes.every((home) => Math.hypot(home.x - x, home.z - z) > reach);
  const halls = scatter(landscape, YARDS, {
    tries: 700,
    seed: 6,
    spacing: 46,
    accepts: (x, z, clearance) => clearance > 26 && landscape.shore(x, z) > 24 && apart(x, z, 27),
  }).map((spot) => ({ ...spot, scale: 1, turn: 0 }));
  group.add(placeInChunks(warehouse({ length: 34, width: 18, height: 7, wall: 0x9c5a40, trim: 0x2a4f94, doors: 3 }), material, halls));
  const taken = (x: number, z: number): boolean => halls.some((hall) => Math.abs(hall.x - x) < 21 && Math.abs(hall.z - z) < 14);
  const trees = scatter(landscape, YARDS, {
    tries: 900,
    seed: 41,
    spacing: 10,
    accepts: (x, z, clearance) => clearance > 7 && landscape.shore(x, z) > 6 && apart(x, z, 10.5) && !taken(x, z),
  }).map((spot) => ({ ...spot, scale: 0.8 }));
  group.add(placeInChunks(chestnutTree(33), material, trees));
}

function* addFarBank(group: Group, landscape: Landscape, material: Material): Generator<void, void> {
  const row = Array.from({ length: 48 }, (_, index) => {
    const x = -292 + index * 12.6;
    return { x, y: landscape.height(x, 196), z: 196 + (index % 3) * 1.5, turn: Math.PI };
  }).filter(({ x }) => Math.abs(x - BRIDGE_X) > 10);
  for (const [index, spots] of split(row, 3).entries()) {
    group.add(placeInChunks(tinHouse(HOUSES[index * 2]), material, spots));
    yield;
  }
}

function addRiver(group: Group, track: Track, landscape: Landscape, material: Material): void {
  const middle = (RIVER.from + RIVER.to) / 2;
  group.add(placeInstances(ironBridge(RIVER.to - RIVER.from + 12), material, [{ x: BRIDGE_X, y: 0, z: middle }]));
  const moored: Spot[] = [
    { x: -220, y: 0, z: 134, turn: 0.04 },
    { x: -60, y: 0, z: 133, turn: Math.PI - 0.03 },
    { x: -8, y: 0, z: 154, turn: 0.1 },
    { x: 86, y: 0, z: 62, turn: Math.PI / 2 },
    { x: 150, y: 0, z: 136, turn: 0 },
    { x: 214, y: 0, z: 160, turn: Math.PI },
  ];
  const hulls = [barge(0x7b2f24, 0x8d7450), barge(0x1f4f7a, 0xb0793f), barge(0x2f6b5c, 0x9c5a40)];
  split(moored, hulls.length).forEach((spots, index) => group.add(placeInstances(hulls[index], material, spots)));
  const quays = [52, 128].flatMap((distance) =>
    [-1, 1].map((side) => {
      const { x, y, z, tx, tz } = pointAt(track.shortcut, distance, side * 8.1);
      return { x, y: y - 0.6, z, turn: -Math.atan2(tz, tx) };
    }),
  );
  group.add(placeInstances(dockSide(22), material, quays.filter(({ x, z }) => Math.abs(landscape.shore(x, z)) < 16)));
  const cranes = [-168, -30, 206].map((x, index) => ({ x, y: LEVEL, z: 118.5, turn: -Math.PI / 2 + index * 0.3 }));
  group.add(placeInstances(dockCrane(), material, cranes));
  const cargo = Array.from({ length: 11 }, (_, index) => ({ x: -205 + index * 19, y: LEVEL, z: 116.5, turn: index * 0.7 }));
  group.add(
    placeInChunks(
      crateStack(),
      material,
      cargo.filter(({ x, z }) => landscape.proximity(x, z).clearance > 3 && cranes.every((crane) => Math.abs(crane.x - x) > 6) && Math.abs(x - BRIDGE_X) > 8),
    ),
  );
}

function adapt(look: Atmosphere): Atmosphere {
  return look.sand === 0 ? look : { ...look, flakes: 'leaves', spray: look.haze, sprayShare: 0.1 };
}

export const riachueloWorld: WorldPlan = {
  relief,
  margin: 100,
  water: { x: -800, z: 38, width: 1600, depth: 148 },
  ground: {
    built: linearColor(0x6b625a),
    wild: linearColor(0x6a6550),
    builtShore: linearColor(0x4a4540),
    wildShore: linearColor(0x4a4540),
    surf: 0,
    plain: true,
  },
  road: { asphalt: 0x4d5158, stone: 0x86776a, grass: 0x6b6a4e, dirt: 0x7a5c42, cobbles: 1 },
  lamps: { every: 32, built: 0xffb765, wild: 0xffb765, wildShare: 0 },
  beam: null,
  *decorate({ group, track, landscape, solid, marks }) {
    const homes = yield* addHouses(group, track, landscape, solid);
    addYards(group, landscape, solid, homes);
    yield;
    yield* addFarBank(group, landscape, solid);
    addRiver(group, track, landscape, solid);
    yield;
    group.add(placeInstances(transporterBridge(), marks, [towersAt(track)]));
    return [];
  },
  adapt,
};
