import { type Group, type Material, Mesh } from 'three';
import { clamp, lerp, smoothstep } from '../../../sim/math';
import { pointAt } from '../../../sim/track/locate';
import type { Track } from '../../../sim/track/types';
import type { Atmosphere } from '../../atmosphere/looks';
import { placeInChunks, placeInstances, type Spot } from '../../core/instances';
import { linearColor } from '../../core/palette';
import type { Landscape } from '../landscape';
import { outsideBox, type Relief, SEA_BED, valueNoise } from '../relief';
import { type Area, facingRoad, scatter, split } from '../scenery';
import {
  barnacleGatherer,
  breakwater,
  guardStones,
  memorialCross,
  plainLighthouse,
  rosyGranite,
  windTurbineMast,
  windTurbineRotor,
} from '../shapes/cape';
import { crateStack, dryingNets, fishingBoat } from '../shapes/harbour';
import { gorseBush } from '../shapes/nature';
import { granary, house } from '../shapes/village';
import type { Moving, WorldPlan } from '../worldPlan';

const AREA: Area = { x: -400, z: -190, width: 760, depth: 390 };
const LIGHTHOUSE = { x: -308, z: 46 };
const SOUTH_COAST: readonly (readonly [x: number, z: number])[] = [
  [-420, 56],
  [-334, 60],
  [-308, 74],
  [-288, 88],
  [-262, 96],
  [-246, 100],
  [-216, 108],
  [-182, 115],
  [-150, 119],
  [-124, 124],
  [-60, 124],
  [-26, 122],
  [-6, 114],
  [24, 110],
  [60, 116],
  [104, 122],
  [150, 125],
  [400, 125],
];
const NORTH_COAST: readonly (readonly [x: number, z: number])[] = [
  [-420, 30],
  [-334, 26],
  [-306, 18],
  [-268, 2],
  [-246, -8],
  [-212, -20],
  [-172, -44],
  [-150, -76],
  [-134, -120],
  [-110, -170],
  [400, -178],
];
const ROCK_REACH = 3.3;
const SEA_FOAM = linearColor(0xdfeae6, 0.9);
const FURNA = { x0: -118, x1: -71, z0: 41, z1: 220 };
const JUMP = { x0: -124, x1: -62, z0: 90, z1: 124 };

function along(coast: readonly (readonly [number, number])[], x: number): number {
  const next = coast.findIndex(([to]) => to > x);
  if (next <= 0) return next === 0 ? coast[0][1] : coast[coast.length - 1][1];
  const [fromX, fromZ] = coast[next - 1];
  const [toX, toZ] = coast[next];
  return lerp(fromZ, toZ, (x - fromX) / (toX - fromX));
}

const relief: Relief = {
  wildness(x, z) {
    return smoothstep(-4, 38, outsideBox(x, z, 112, 292, -44, 132) + (valueNoise(x / 30, z / 30) - 0.5) * 30);
  },

  shore(x, z) {
    const wild = relief.wildness(x, z);
    const ragged = (valueNoise(x / 12, z / 12) - 0.5) * 9 * wild;
    const coast = Math.min(along(SOUTH_COAST, x) - z, z - along(NORTH_COAST, x), x + 334, 352 - x);
    const furna = outsideBox(x, z, FURNA.x0, FURNA.x1, FURNA.z0, FURNA.z1);
    return Math.min(coast + ragged, furna + ragged * 0.25);
  },

  bank(x, z) {
    return lerp(2.8, lerp(5, 24, relief.wildness(x, z)), smoothstep(0, 16, outsideBox(x, z, JUMP.x0, JUMP.x1, JUMP.z0, JUMP.z1)));
  },

  natural(x, z, wild, shore) {
    const slope = smoothstep(96, -74, z) * 12.5 * smoothstep(300, 180, x);
    const headland = smoothstep(-190, -262, x) * 3;
    const hills = (valueNoise(x / 38 + 3, z / 38) * 5 + valueNoise(x / 12, z / 12) * 1.8) * (0.35 + smoothstep(-20, -120, z));
    const inland = lerp(2.6 + slope, 3 + slope + headland + hills, wild) * smoothstep(-2, lerp(1, 7, wild), shore);
    return shore < 0 ? lerp(inland, SEA_BED, clamp(-shore / lerp(1.5, 4, wild), 0, 1)) : inland;
  },
};

function isUnderTheJump({ shortcut }: Track, x: number, z: number): boolean {
  return shortcut.samples.some((sample) => Math.hypot(sample.x - x, sample.z - z) < sample.halfWidth + 6);
}

function* addGranite(group: Group, track: Track, landscape: Landscape, material: Material): Generator<void, void> {
  const coast = scatter(landscape, AREA, {
    tries: 5200,
    seed: 7,
    spacing: 4.4,
    accepts: (x, z, clearance) => {
      const shore = landscape.shore(x, z);
      return clearance > 3.4 && clearance < 70 && shore > -9 && shore < 7 && landscape.wildness(x, z) > 0.4 && !isUnderTheJump(track, x, z);
    },
  }).map((spot) => ({ ...spot, y: Math.max(spot.y, -0.7), scale: (spot.scale ?? 1) * (landscape.shore(spot.x, spot.z) < 0 ? 1.55 : 1.15) }));
  yield;
  const inland = scatter(landscape, AREA, {
    tries: 1700,
    seed: 31,
    spacing: 9,
    accepts: (x, z, clearance) => clearance > 4 && clearance < 60 && landscape.shore(x, z) > 9 && landscape.wildness(x, z) > 0.7,
  });
  yield;
  const besideRoad = [...coast, ...inland].filter(({ x, z, scale = 1 }) => landscape.proximity(x, z).clearance > ROCK_REACH * scale);
  split(besideRoad, 3).forEach((spots, index) => group.add(placeInChunks(rosyGranite(5 + index * 8), material, spots)));
}

function addHeath(group: Group, landscape: Landscape, material: Material): void {
  const gorse = scatter(landscape, AREA, {
    tries: 3600,
    seed: 61,
    spacing: 4.2,
    accepts: (x, z, clearance) =>
      clearance > 1.8 &&
      clearance < 46 &&
      landscape.wildness(x, z) > 0.5 &&
      landscape.shore(x, z) > 8 &&
      Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z) > 13,
  });
  group.add(placeInChunks(gorseBush(17), material, gorse, false));
}

function* addVillage(group: Group, landscape: Landscape, material: Material): Generator<void, void> {
  const homes = scatter(landscape, { x: 92, z: -120, width: 270, depth: 236 }, {
    tries: 2600,
    seed: 78,
    spacing: 11.5,
    accepts: (x, z, clearance) =>
      clearance > 7.5 && clearance < 48 && landscape.wildness(x, z) < 0.45 && landscape.shore(x, z) > 12,
  }).map((spot) => facingRoad(landscape, spot));
  const kinds = [house(2, 0xd9dcd2, 0x9c4a33), house(1, 0xb9cbd0, 0x8a3d2b), house(2, 0xd8b56a, 0x8a3d2b), house(2, 0x7fa3a8, 0x6f3426)];
  split(homes, kinds.length).forEach((spots, index) => group.add(placeInChunks(kinds[index], material, spots)));
  yield;
  const granaries = scatter(landscape, AREA, {
    tries: 900,
    seed: 44,
    spacing: 60,
    accepts: (x, z, clearance) => {
      const wild = landscape.wildness(x, z);
      return clearance > 5 && clearance < 12 && wild > 0.4 && x > -170 && z < 0 && landscape.shore(x, z) > 12;
    },
  }).map((spot) => facingRoad(landscape, spot));
  group.add(placeInChunks(granary(), material, granaries));
}

function addHarbour(group: Group, landscape: Landscape, material: Material): void {
  const stored = scatter(landscape, { x: 100, z: 112, width: 170, depth: 14 }, {
    tries: 260,
    seed: 12,
    spacing: 9,
    accepts: (x, z, clearance) => clearance > 2.2 && landscape.shore(x, z) > 2,
  }).map((spot) => ({ ...spot, scale: 1 }));
  const stores = [crateStack(), dryingNets()];
  split(stored, stores.length).forEach((spots, index) => group.add(placeInChunks(stores[index], material, spots)));
  const boats = scatter(landscape, { x: 96, z: 128, width: 200, depth: 44 }, {
    tries: 500,
    seed: 8,
    spacing: 12,
    accepts: (x, z) => landscape.shore(x, z) < -5,
  }).map((spot) => ({ ...spot, y: 0, scale: 1 }));
  const hulls = [fishingBoat(0x1c5f86, 0xe7dcc0), fishingBoat(0xa83228, 0xe7dcc0), fishingBoat(0x2d7f6c, 0xe7dcc0)];
  split(boats, hulls.length).forEach((spots, index) => group.add(placeInChunks(hulls[index], material, spots)));
  group.add(placeInstances(breakwater(130), material, [{ x: 190, y: 0, z: 181, turn: 0.06 }]));
}

function groundSpot(landscape: Landscape, x: number, z: number, turn: number, scale = 1): Spot {
  return { x, y: landscape.height(x, z), z, turn, scale };
}

function addCape(group: Group, landscape: Landscape, material: Material): void {
  group.add(placeInstances(plainLighthouse(), material, [groundSpot(landscape, LIGHTHOUSE.x, LIGHTHOUSE.z, 0.5)]));
  const crosses = [
    [-298, 68],
    [-293, 74],
    [-286, 79],
    [-206, 104],
    [-200, 106],
  ].map(([x, z], index) => groundSpot(landscape, x, z, 0.5 + index * 0.13, 0.9 + (index % 3) * 0.12));
  group.add(placeInstances(memorialCross(), material, crosses));
  const gatherers = [
    [-276, 91],
    [-270, 93],
    [-228, 105],
  ].map(([x, z], index) => ({ ...groundSpot(landscape, x, z, index * 2.1), scale: 1.15 }));
  group.add(placeInstances(barnacleGatherer(), material, gatherers));
}

function addTurbines(group: Group, landscape: Landscape, material: Material): Moving[] {
  const spots = [
    [-120, -98],
    [-66, -92],
    [-8, -108],
    [40, -112],
  ].map(([x, z]) => groundSpot(landscape, x, z, 0.7));
  group.add(placeInstances(windTurbineMast(), material, spots));
  const blades = windTurbineRotor();
  return spots.map(({ x, y, z, turn }, index) => {
    const rotor = new Mesh(blades, material);
    rotor.position.set(x - Math.cos(turn ?? 0) * 1.6, y + 29.2, z + Math.sin(turn ?? 0) * 1.6);
    rotor.rotation.y = turn ?? 0;
    rotor.castShadow = true;
    group.add(rotor);
    return {
      update(time) {
        rotor.rotation.x = time * 0.9 + index * 1.3;
      },
    };
  });
}

function addGuardStones(group: Group, track: Track, landscape: Landscape, material: Material): void {
  const { main } = track;
  const spots: Spot[] = [];
  for (let distance = 60; distance < 640; distance += 15) {
    const { halfWidth } = pointAt(main, distance, 0);
    const { x, y, z, tx, tz } = pointAt(main, distance, -(halfWidth + main.verge + 2.6));
    if (landscape.shore(x, z) < 1 || landscape.proximity(x, z).clearance < 1.6) continue;
    spots.push({ x, y: y - 0.2, z, turn: -Math.atan2(tz, tx) });
  }
  group.add(placeInChunks(guardStones(), material, spots));
}

function adapt(look: Atmosphere): Atmosphere {
  const rough = { ...look, foam: Math.max(look.foam, 0.6), seaCrest: look.seaCrest.clone().lerp(SEA_FOAM, 0.3 * look.airlight) };
  if (look.sand === 0) return rough;
  return { ...rough, foam: 1.4, wet: 0.45, flakes: 'foam', spray: linearColor(0x9fc3c4, 0.5), sprayShare: 0.6 };
}

export const estradaDoCaboWorld: WorldPlan = {
  relief,
  margin: 90,
  water: { x: -780, z: -690, width: 1500, depth: 1300 },
  ground: {
    built: linearColor(0x6d7470),
    wild: linearColor(0x4b6040),
    builtShore: linearColor(0x4d5654),
    wildShore: linearColor(0xa08074),
    surf: 1,
    plain: false,
  },
  road: { asphalt: 0x424b52, stone: 0x86786f, grass: 0x56684a, dirt: 0x8a6a4c },
  lamps: { every: 62, built: 0xffa64a, wild: 0xffd29a, wildShare: 1 },
  beam: null,
  *decorate({ group, track, landscape, solid }) {
    yield* addGranite(group, track, landscape, solid);
    yield;
    addHeath(group, landscape, solid);
    yield;
    yield* addVillage(group, landscape, solid);
    yield;
    addHarbour(group, landscape, solid);
    yield;
    addCape(group, landscape, solid);
    addGuardStones(group, track, landscape, solid);
    return addTurbines(group, landscape, solid);
  },
  adapt,
};
