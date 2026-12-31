import { type Group, type Material, Mesh } from 'three';
import { clamp, lerp, smoothstep } from '../../../sim/math';
import { placeInChunks, type Spot } from '../../core/instances';
import { linearColor, PALETTE } from '../../core/palette';
import type { Landscape } from '../landscape';
import { outsideBox, type Relief, SEA_BED, valueNoise } from '../relief';
import { type Area, facingRoad, scatter, split } from '../scenery';
import {
  crateStack,
  dockCrane,
  dryingNets,
  fishingBoat,
  fishMarket,
  musselRaft,
  seaContainer,
} from '../shapes/harbour';
import { boulder, eucalyptus, gorseBush } from '../shapes/nature';
import { granary, house, lighthouse } from '../shapes/village';
import type { WorldPlan } from '../worldPlan';

const AREA: Area = { x: -345, z: -275, width: 610, depth: 445 };
const LIGHTHOUSE_SPOT = { x: 186, z: -196 };

const relief: Relief = {
  wildness(x: number, z: number): number {
    return smoothstep(-24, -84, z + (valueNoise(x / 40, z / 40) - 0.5) * 30);
  },

  shore(x: number, z: number): number {
    const lagoon = (Math.hypot((x - 24) / 122, (z - 18) / 64) - 1) * 64;
    const basin = outsideBox(x, z, -274, -60, -6, 35);
    const slipway = outsideBox(x, z, -217, -184, 30, 47);
    const dock = Math.min(basin, slipway);
    const coast = Math.min(172 - z, 266 - x, z + 282, x + 352);
    const ragged = (valueNoise(x / 14, z / 14) - 0.5) * 12 * relief.wildness(x, z);
    return Math.min(Math.min(lagoon, coast) + ragged, dock);
  },

  natural(x, z, wild, shore) {
    const hills = valueNoise(x / 46 + 9, z / 46) * 13 + valueNoise(x / 17, z / 17) * 3;
    const inland = lerp(1.8, 2 + hills, wild) * smoothstep(-4, lerp(1, 26, wild), shore);
    return shore < 0 ? lerp(inland, SEA_BED, clamp(-shore / lerp(1.5, 9, wild), 0, 1)) : inland;
  },
};

function awayFromLighthouse(x: number, z: number): boolean {
  return Math.hypot(x - LIGHTHOUSE_SPOT.x, z - LIGHTHOUSE_SPOT.z) > 17;
}

function* addForest(group: Group, landscape: Landscape, material: Material): Generator<void, void> {
  const trees = scatter(landscape, AREA, {
    tries: 2600,
    seed: 21,
    spacing: 5.2,
    accepts: (x, z, clearance) =>
      clearance > 8 && clearance < 70 && landscape.wildness(x, z) > 0.55 && landscape.shore(x, z) > 7 && awayFromLighthouse(x, z),
  });
  split(trees, 3).forEach((spots, index) => group.add(placeInChunks(eucalyptus(31 + index), material, spots)));
  yield;
  const rocks = scatter(landscape, AREA, {
    tries: 900,
    seed: 5,
    spacing: 5,
    accepts: (x, z, clearance) => {
      const shore = landscape.shore(x, z);
      return clearance > 3 && landscape.wildness(x, z) > 0.4 && shore > -5 && shore < 8;
    },
  });
  group.add(placeInChunks(boulder(3), material, rocks));
  yield;
  const gorse = scatter(landscape, AREA, {
    tries: 1500,
    seed: 61,
    spacing: 4,
    accepts: (x, z, clearance) =>
      clearance > 1.6 && clearance < 16 && landscape.wildness(x, z) > 0.3 && landscape.shore(x, z) > 4 && awayFromLighthouse(x, z),
  });
  group.add(placeInChunks(gorseBush(17), material, gorse, false));
}

function addVillage(group: Group, landscape: Landscape, material: Material): void {
  const homes = scatter(landscape, AREA, {
    tries: 1500,
    seed: 77,
    spacing: 12.5,
    accepts: (x, z, clearance) =>
      clearance > 7.5 && clearance < 34 && x > 120 && landscape.wildness(x, z) < 0.6 && landscape.shore(x, z) > 7,
  }).map((spot) => facingRoad(landscape, spot));
  const kinds = [house(2, 0xc9d2c8, 0x8a3d2b), house(1, 0xa7b7b4, 0x6f3426), house(2, 0x5f8f92, 0x8a3d2b)];
  split(homes, kinds.length).forEach((spots, index) => group.add(placeInChunks(kinds[index], material, spots)));

  const granaries = scatter(landscape, AREA, {
    tries: 1600,
    seed: 40,
    spacing: 26,
    accepts: (x, z, clearance) => {
      const wild = landscape.wildness(x, z);
      return clearance > 4.6 && clearance < 12 && wild > 0.15 && landscape.shore(x, z) > 7 && awayFromLighthouse(x, z);
    },
  }).map((spot) => facingRoad(landscape, spot));
  group.add(placeInChunks(granary(), material, granaries));
}

function* addHarbour(group: Group, landscape: Landscape, material: Material): Generator<void, void> {
  group.add(placeInChunks(fishMarket(), material, [{ x: 40, y: 2, z: 112 }]));
  group.add(
    placeInChunks(dockCrane(), material, [
      { x: -120, y: 1.8, z: 66, turn: 1.2 },
      { x: -258, y: 1.8, z: 44, turn: 0.6 },
      { x: 96, y: 1.8, z: 164, turn: -1.4 },
    ]),
  );
  const stored = scatter(landscape, AREA, {
    tries: 1500,
    seed: 13,
    spacing: 10,
    accepts: (x, z, clearance) =>
      clearance > 5 &&
      clearance < 34 &&
      landscape.wildness(x, z) < 0.3 &&
      landscape.shore(x, z) > 5 &&
      x < 130 &&
      (Math.abs(x - 40) > 30 || Math.abs(z - 112) > 14),
  });
  const stores = [crateStack(), seaContainer(0x1f7480), dryingNets(), crateStack()];
  split(stored, stores.length).forEach((spots, index) =>
    group.add(placeInChunks(stores[index], material, spots.map((spot) => ({ ...spot, scale: 1 })))),
  );

  yield;

  const afloat = (seed: number, spacing: number, tries: number, minDepth: number): Spot[] =>
    scatter(landscape, AREA, {
      tries,
      seed,
      spacing,
      accepts: (x, z, clearance) => landscape.shore(x, z) < -minDepth && clearance > minDepth + 1,
    }).map((spot) => ({ ...spot, y: 0, scale: 1 }));
  const rafts = afloat(3, 27, 500, 11).map((spot) => ({ ...spot, turn: 0.35 }));
  group.add(placeInChunks(musselRaft(), material, rafts));
  const boats = afloat(8, 15, 420, 4.5).filter((boat) =>
    rafts.every((raft) => Math.hypot(raft.x - boat.x, raft.z - boat.z) > 15),
  );
  const hulls = [fishingBoat(0x1c5f86, 0xe7dcc0), fishingBoat(0xa83228, 0xe7dcc0), fishingBoat(0xd9d4c0, 0x2d7f6c)];
  split(boats, hulls.length).forEach((spots, index) => group.add(placeInChunks(hulls[index], material, spots)));
}

function addLighthouse(group: Group, landscape: Landscape, material: Material): void {
  const { x, z } = LIGHTHOUSE_SPOT;
  const tower = new Mesh(lighthouse(), material);
  tower.position.set(x, landscape.height(x, z), z);
  tower.castShadow = true;
  group.add(tower);
}

export const peiraoVelloWorld: WorldPlan = {
  relief,
  margin: 74,
  water: { x: -780, z: -690, width: 1500, depth: 1300 },
  ground: {
    built: linearColor(PALETTE.concrete),
    wild: linearColor(PALETTE.grass),
    builtShore: linearColor(PALETTE.graniteDark),
    wildShore: linearColor(PALETTE.sand),
    surf: 0,
    plain: false,
  },
  road: { asphalt: PALETTE.asphalt, stone: PALETTE.granite, grass: PALETTE.grass, dirt: 0x7d5a3a },
  lamps: { every: 31, built: PALETTE.sodium, wild: 0xbfe9e0, wildShare: 0.75 },
  beam: { ...LIGHTHOUSE_SPOT, rise: 17 },
  *decorate({ group, landscape, solid }) {
    yield* addForest(group, landscape, solid);
    yield;
    addVillage(group, landscape, solid);
    yield;
    yield* addHarbour(group, landscape, solid);
    yield;
    addLighthouse(group, landscape, solid);
    return [];
  },
};
