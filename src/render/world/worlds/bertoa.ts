import type { Group, Material } from 'three';
import { clamp, lerp, smoothstep } from '../../../sim/math';
import { pointAt } from '../../../sim/track/locate';
import type { Track } from '../../../sim/track/types';
import { linearColor } from '../../core/palette';
import { placeInChunks, placeInstances, type Spot } from '../../core/instances';
import type { Atmosphere } from '../../atmosphere/looks';
import type { Landscape } from '../landscape';
import { outsideBox, type Relief, SEA_BED, valueNoise } from '../relief';
import { type Area, scatter, split } from '../scenery';
import {
  dockSide,
  floodlight,
  grandstand,
  metalRings,
  pylon,
  reversingTruck,
  roofSign,
  streetSign,
  streetSignWidth,
  tyreWall,
  warehouse,
  type WarehouseLook,
} from '../shapes/estate';
import { crateStack, seaContainer } from '../shapes/harbour';
import { eucalyptus, gorseBush } from '../shapes/nature';
import type { WorldPlan } from '../worldPlan';

const AREA: Area = { x: -315, z: -310, width: 640, depth: 580 };
const YARD: Area = { x: -120, z: -225, width: 350, depth: 420 };
const LEVEL = 2.6;
const ROUNDABOUT = { x: -74, z: -155 };
const DIRT_FIELD = { x0: -260, x1: -58, z0: -76, z1: 112 };

const relief: Relief = {
  wildness(x, z) {
    const ragged = (valueNoise(x / 34, z / 34) - 0.5) * 26;
    const beyond = outsideBox(x, z, -245, 238, -232, 192) + ragged;
    const field = -outsideBox(x, z, DIRT_FIELD.x0, DIRT_FIELD.x1, DIRT_FIELD.z0, DIRT_FIELD.z1) + ragged * 0.3;
    return smoothstep(-6, 14, Math.max(beyond, field));
  },

  shore(x, z) {
    return outsideBox(x, z, 163, 262, -57, -7);
  },

  natural(x, z, wild, shore) {
    const beyond = smoothstep(0, 70, outsideBox(x, z, -245, 238, -232, 192));
    const hills = valueNoise(x / 52 + 4, z / 52) * 9 + valueNoise(x / 15, z / 15) * 1.6;
    const mounds = valueNoise(x / 11, z / 11) * 1.7 * wild;
    const inland = LEVEL + mounds + hills * beyond;
    return shore < 0 ? lerp(LEVEL, SEA_BED, clamp(-shore / 1.5, 0, 1)) : inland;
  },
};

interface Lot extends Spot {
  look: number;
}

const LOOKS: WarehouseLook[] = [
  { length: 38, width: 20, height: 6.6, wall: 0x8fa3a6, trim: 0x1f6f77, doors: 4 },
  { length: 30, width: 16, height: 6, wall: 0xa9aca0, trim: 0x9c4a33, doors: 3 },
  { length: 22, width: 14, height: 5.4, wall: 0x6f8791, trim: 0xc78a1e, doors: 2 },
];
const LOT_STEP = 5;
const LOT_CLEARANCE = 7.5;
const LOT_GAP = 5;
const SIGN_GAP = 0.3;
const SIGN_VIEW = 13;

function isLotFree(landscape: Landscape, x: number, z: number, halfX: number, halfZ: number): boolean {
  for (let dx = -halfX; dx <= halfX; dx += halfX / 2) {
    for (let dz = -halfZ; dz <= halfZ; dz += halfZ / 2) {
      if (landscape.shore(x + dx, z + dz) < 5 || landscape.wildness(x + dx, z + dz) > 0.35) return false;
      if (landscape.proximity(x + dx, z + dz).clearance < LOT_CLEARANCE) return false;
    }
  }
  return true;
}

function* planLots(landscape: Landscape): Generator<void, Lot[]> {
  const lots: (Lot & { halfX: number; halfZ: number })[] = [];
  for (const [look, { length, width }] of LOOKS.entries()) {
    for (let z = YARD.z; z < YARD.z + YARD.depth; z += LOT_STEP) {
      for (let x = YARD.x; x < YARD.x + YARD.width; x += LOT_STEP) {
        for (const upright of [false, true]) {
          const halfX = (upright ? width : length) / 2;
          const halfZ = (upright ? length : width) / 2;
          const taken = lots.some(
            (lot) => Math.abs(lot.x - x) < lot.halfX + halfX + LOT_GAP && Math.abs(lot.z - z) < lot.halfZ + halfZ + LOT_GAP,
          );
          if (taken || Math.hypot(x - ROUNDABOUT.x, z - ROUNDABOUT.z) < 40) continue;
          if (!isLotFree(landscape, x, z, halfX, halfZ)) continue;
          lots.push({ x, y: LEVEL, z, turn: upright ? Math.PI / 2 : 0, look, halfX, halfZ });
        }
      }
      yield;
    }
  }
  return lots;
}

function insideLot(lots: Lot[], x: number, z: number, margin: number): boolean {
  return lots.some(({ x: lotX, z: lotZ, turn, look }) => {
    const { length, width } = LOOKS[look];
    const [halfX, halfZ] = turn ? [width / 2, length / 2] : [length / 2, width / 2];
    return Math.abs(lotX - x) < halfX + margin && Math.abs(lotZ - z) < halfZ + margin;
  });
}

const TRUCK_REACH = [-2, 3.5, 9.5];

function fitsTruck(landscape: Landscape, lots: Lot[], { x, z, turn = 0 }: Spot): boolean {
  return TRUCK_REACH.every((reach) => {
    const atX = x + Math.cos(turn) * reach;
    const atZ = z - Math.sin(turn) * reach;
    return landscape.proximity(atX, atZ).clearance > 4 && landscape.shore(atX, atZ) > 4 && !insideLot(lots, atX, atZ, 2);
  });
}

function* addWarehouses(group: Group, track: Track, landscape: Landscape, material: Material): Generator<void, void> {
  const lots = yield* planLots(landscape);
  LOOKS.forEach((look, index) => group.add(placeInChunks(warehouse(look), material, lots.filter((lot) => lot.look === index))));
  yield;
  const stored = scatter(landscape, YARD, {
    tries: 1500,
    seed: 19,
    spacing: 9,
    accepts: (x, z, clearance) =>
      clearance > 4.5 &&
      clearance < 30 &&
      landscape.wildness(x, z) < 0.3 &&
      landscape.shore(x, z) > 5 &&
      !insideLot(lots, x, z, 5) &&
      Math.hypot(x - ROUNDABOUT.x, z - ROUNDABOUT.z) > 16,
  }).map((spot) => ({ ...spot, scale: 1, turn: Math.round((spot.turn ?? 0) / (Math.PI / 2)) * (Math.PI / 2) }));
  const signs = signSpots(track);
  const inSight = ({ x, z }: Spot): boolean => signs.every((sign) => Math.hypot(sign.spot.x - x, sign.spot.z - z) > SIGN_VIEW);
  const [containers, crates, trucks] = split(stored, 3).map((spots) => spots.filter(inSight));
  group.add(placeInChunks(seaContainer(0x2b7fa0), material, containers));
  group.add(placeInChunks(crateStack(), material, crates));
  group.add(placeInChunks(reversingTruck(), material, trucks.filter((spot) => fitsTruck(landscape, lots, spot))));
}

function besideRoad(track: Track, distance: number, side: number, offset: number): Spot {
  const { main } = track;
  const { halfWidth } = pointAt(main, distance, 0);
  const { x, y, z, tx, tz } = pointAt(main, distance, side * (halfWidth + main.verge + offset));
  return { x, y, z, turn: -Math.atan2(tz, tx) };
}

function signSpots(track: Track): { name: string; spot: Spot }[] {
  const names: [name: string, distance: number, side: number][] = [
    ['COBRE', 318, 1],
    ['VOLFRAMIO', 706, -1],
    ['TITANIO', 1022, 1],
  ];
  return names.map(([name, distance, side]) => ({ name, spot: besideRoad(track, distance, side, streetSignWidth(name) / 2 + SIGN_GAP) }));
}

function addStreets(group: Group, track: Track, material: Material): void {
  for (const { name, spot } of signSpots(track)) {
    group.add(placeInstances(streetSign(name), material, [spot]));
  }
  group.add(placeInstances(metalRings(), material, [{ ...ROUNDABOUT, y: 3 }]));
  group.add(placeInstances(roofSign('CIRCUÍTO DE BÉRTOA', 0.72, 0x7df3e1), material, [{ x: 34, y: 10.4, z: 121 }]));
  group.add(placeInstances(roofSign('BÉRTOA', 1, 0xffc928), material, [{ x: 222, y: 8.4, z: 150, turn: -Math.PI / 2 }]));
}

function addDock(group: Group, track: Track, material: Material): void {
  const { shortcut } = track;
  const spots = [52, 128].flatMap((distance) =>
    [-1, 1].map((side) => {
      const { x, y, z, tx, tz } = pointAt(shortcut, distance, side * 8.1);
      return { x, y: y - 0.6, z, turn: -Math.atan2(tz, tx) };
    }),
  );
  group.add(placeInstances(dockSide(28), material, spots));
}

function addDirtTrack(group: Group, track: Track, landscape: Landscape, material: Material): void {
  const patch = track.definition.patches[0];
  const walls: Spot[] = [];
  for (let distance = patch.from + 4; distance < patch.to; distance += 8) {
    const { main } = track;
    const { curvature } = main.samples[Math.floor(distance / main.spacing)];
    if (Math.abs(curvature) < 1 / 60) continue;
    walls.push(besideRoad(track, distance, curvature > 0 ? -1 : 1, 3));
  }
  group.add(placeInChunks(tyreWall(), material, walls.filter(({ x, z }) => landscape.proximity(x, z).clearance > 1.6)));
  const lights = [1052, 1118, 1186, 1250, 1316].map((distance, index) => {
    const side = index % 2 === 0 ? 1 : -1;
    const spot = besideRoad(track, distance, side, 5);
    return { ...spot, turn: (spot.turn ?? 0) + (side * Math.PI) / 2 };
  });
  group.add(placeInstances(floodlight(), material, lights));
  group.add(
    placeInstances(grandstand(), material, [
      { x: -152, y: LEVEL + 0.2, z: 8, turn: -Math.PI / 2 - 0.12 },
      { x: -158, y: LEVEL + 0.2, z: 44, turn: -Math.PI / 2 - 0.12 },
    ]),
  );
}

function* addOutskirts(group: Group, landscape: Landscape, material: Material): Generator<void, void> {
  const trees = scatter(landscape, AREA, {
    tries: 3400,
    seed: 23,
    spacing: 6,
    accepts: (x, z, clearance) => clearance > 12 && landscape.wildness(x, z) > 0.8 && outsideBox(x, z, -245, 238, -232, 192) > 2,
  });
  split(trees, 2).forEach((spots, index) => group.add(placeInChunks(eucalyptus(51 + index), material, spots)));
  yield;
  const bushes = scatter(landscape, AREA, {
    tries: 1300,
    seed: 67,
    spacing: 5,
    accepts: (x, z, clearance) => clearance > 5 && clearance < 26 && landscape.wildness(x, z) > 0.7 && (x < -215 || z < -60),
  });
  group.add(placeInChunks(gorseBush(9), material, bushes, false));
  group.add(
    placeInstances(pylon(), material, [
      { x: -150, y: LEVEL, z: -150 },
      { x: -185, y: LEVEL, z: -105 },
      { x: 252, y: LEVEL, z: 96 },
      { x: 254, y: LEVEL, z: -150 },
    ]),
  );
}

function adapt(look: Atmosphere): Atmosphere {
  if (look.sand === 0) return look;
  return { ...look, flakes: 'leaves', spray: look.haze, sprayShare: 0.1 };
}

export const bertoaWorld: WorldPlan = {
  relief,
  margin: 105,
  water: { x: 158, z: -62, width: 110, depth: 60 },
  ground: {
    built: linearColor(0x46555a),
    wild: linearColor(0x5a5638),
    builtShore: linearColor(0x2c3a3e),
    wildShore: linearColor(0x4a4a3a),
    surf: 0,
    plain: true,
  },
  road: { asphalt: 0x37444c, stone: 0x5e6b6e, grass: 0x55603a, dirt: 0x845b37 },
  lamps: { every: 29, built: 0xffb060, wild: 0xe6f2ff, wildShare: 1 },
  beam: null,
  *decorate({ group, track, landscape, solid, marks }) {
    yield* addWarehouses(group, track, landscape, solid);
    yield;
    addStreets(group, track, marks);
    addDock(group, track, marks);
    yield;
    addDirtTrack(group, track, landscape, solid);
    yield;
    yield* addOutskirts(group, landscape, solid);
    return [];
  },
  adapt,
};
