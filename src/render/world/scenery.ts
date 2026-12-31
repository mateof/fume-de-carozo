import { Group, type Material, Mesh } from 'three';
import { nextRandom } from '../../sim/random';
import { pointAt } from '../../sim/track/locate';
import type { Track } from '../../sim/track/types';
import { placeInChunks, type Spot } from '../core/instances';
import type { Landscape } from './landscape';
import type { Lamp } from './lamps';
import { cornerBoard } from './shapes/course';
import {
  crateStack,
  dockCrane,
  dryingNets,
  fishingBoat,
  fishMarket,
  lampPost,
  musselRaft,
  portBuoy,
  seaContainer,
  starboardBuoy,
} from './shapes/harbour';
import { boulder, eucalyptus, gorseBush } from './shapes/nature';
import { granary, house, lighthouse } from './shapes/village';

interface ScatterRule {
  tries: number;
  seed: number;
  spacing: number;
  accepts: (x: number, z: number, clearance: number) => boolean;
}

const BOARD_CURVATURE = 1 / 62;
const BUOY_EVERY = 26;

export const LIGHTHOUSE_SPOT = { x: 186, z: -196 };

function scatter(landscape: Landscape, rule: ScatterRule): Spot[] {
  const random = { seed: rule.seed };
  const spots: Spot[] = [];
  for (let i = 0; i < rule.tries; i++) {
    const x = -345 + nextRandom(random) * 610;
    const z = -275 + nextRandom(random) * 445;
    const near = landscape.proximity(x, z);
    const turn = nextRandom(random) * Math.PI * 2;
    const scale = 0.8 + nextRandom(random) * 0.45;
    if (!rule.accepts(x, z, near.clearance)) continue;
    if (spots.some((spot) => Math.hypot(spot.x - x, spot.z - z) < rule.spacing)) continue;
    spots.push({ x, y: landscape.height(x, z, near), z, turn, scale });
  }
  return spots;
}

function split<T>(items: T[], ways: number): T[][] {
  return Array.from({ length: ways }, (_, way) => items.filter((_, index) => index % ways === way));
}

function awayFromLighthouse(x: number, z: number): boolean {
  return Math.hypot(x - LIGHTHOUSE_SPOT.x, z - LIGHTHOUSE_SPOT.z) > 17;
}

function addForest(group: Group, landscape: Landscape, material: Material): void {
  const trees = scatter(landscape, {
    tries: 2600,
    seed: 21,
    spacing: 5.2,
    accepts: (x, z, clearance) =>
      clearance > 8 && clearance < 70 && landscape.wildness(x, z) > 0.55 && landscape.shore(x, z) > 7 && awayFromLighthouse(x, z),
  });
  split(trees, 3).forEach((spots, index) => group.add(placeInChunks(eucalyptus(31 + index), material, spots)));
  const rocks = scatter(landscape, {
    tries: 900,
    seed: 5,
    spacing: 5,
    accepts: (x, z, clearance) => {
      const shore = landscape.shore(x, z);
      return clearance > 3 && landscape.wildness(x, z) > 0.4 && shore > -5 && shore < 8;
    },
  });
  group.add(placeInChunks(boulder(3), material, rocks));
  const gorse = scatter(landscape, {
    tries: 1500,
    seed: 61,
    spacing: 4,
    accepts: (x, z, clearance) =>
      clearance > 1.6 && clearance < 16 && landscape.wildness(x, z) > 0.3 && landscape.shore(x, z) > 4 && awayFromLighthouse(x, z),
  });
  group.add(placeInChunks(gorseBush(17), material, gorse, false));
}

function facingRoad(landscape: Landscape, spot: Spot): Spot {
  const step = 3;
  const dx = landscape.proximity(spot.x + step, spot.z).clearance - landscape.proximity(spot.x - step, spot.z).clearance;
  const dz = landscape.proximity(spot.x, spot.z + step).clearance - landscape.proximity(spot.x, spot.z - step).clearance;
  return { ...spot, turn: Math.atan2(-dx, -dz), scale: 1 };
}

function addVillage(group: Group, landscape: Landscape, material: Material): void {
  const homes = scatter(landscape, {
    tries: 1500,
    seed: 77,
    spacing: 12.5,
    accepts: (x, z, clearance) =>
      clearance > 7.5 && clearance < 34 && x > 120 && landscape.wildness(x, z) < 0.6 && landscape.shore(x, z) > 7,
  }).map((spot) => facingRoad(landscape, spot));
  const kinds = [house(2, 0xc9d2c8, 0x8a3d2b), house(1, 0xa7b7b4, 0x6f3426), house(2, 0x5f8f92, 0x8a3d2b)];
  split(homes, kinds.length).forEach((spots, index) => group.add(placeInChunks(kinds[index], material, spots)));

  const granaries = scatter(landscape, {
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

function addHarbour(group: Group, landscape: Landscape, material: Material): void {
  group.add(placeInChunks(fishMarket(), material, [{ x: 40, y: 2, z: 112 }]));
  group.add(
    placeInChunks(dockCrane(), material, [
      { x: -120, y: 1.8, z: 66, turn: 1.2 },
      { x: -258, y: 1.8, z: 44, turn: 0.6 },
      { x: 96, y: 1.8, z: 164, turn: -1.4 },
    ]),
  );
  const stored = scatter(landscape, {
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

  const afloat = (seed: number, spacing: number, tries: number, minDepth: number): Spot[] =>
    scatter(landscape, {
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

function addCourseMarks(group: Group, track: Track, lamps: Lamp[], material: Material, lampMaterial: Material): void {
  const { main } = track;
  const boards: Spot[] = [];
  const port: Spot[] = [];
  const starboard: Spot[] = [];
  for (let distance = 0; distance < main.length; distance += 9) {
    const sample = main.samples[Math.floor(distance / main.spacing)];
    if (Math.abs(sample.curvature) < BOARD_CURVATURE) continue;
    const outside = sample.curvature > 0 ? -1 : 1;
    const spot = pointAt(main, distance, outside * (sample.halfWidth + main.verge + 1.2));
    const heading = Math.atan2(sample.tz, sample.tx);
    boards.push({ x: spot.x, y: spot.y, z: spot.z, turn: -heading - (outside * Math.PI) / 2 });
  }
  for (let distance = 8; distance < main.length; distance += BUOY_EVERY) {
    const { halfWidth } = pointAt(main, distance, 0);
    for (const side of [-1, 1]) {
      const spot = pointAt(main, distance, side * (halfWidth + main.verge + 1.9));
      const taken = [...boards, ...lamps].some((other) => Math.hypot(other.x - spot.x, other.z - spot.z) < 3.4);
      if (taken) continue;
      (side < 0 ? port : starboard).push({ x: spot.x, y: spot.y - 0.3, z: spot.z, scale: 0.72 });
    }
  }
  const clear = (spot: Spot): boolean => {
    const { shortcut } = track;
    return shortcut.samples.every((sample) => Math.hypot(sample.x - spot.x, sample.z - spot.z) > sample.halfWidth + 2.4);
  };
  group.add(placeInChunks(cornerBoard(), material, boards.filter(clear)));
  group.add(placeInChunks(portBuoy(), material, port.filter(clear)));
  group.add(placeInChunks(starboardBuoy(), material, starboard.filter(clear)));
  group.add(placeInChunks(lampPost(), lampMaterial, lamps));
}

export function createScenery(
  track: Track,
  landscape: Landscape,
  lamps: Lamp[],
  material: Material,
  marks: Material,
  lampMaterial: Material,
): Group {
  const group = new Group();
  addForest(group, landscape, material);
  addVillage(group, landscape, material);
  addHarbour(group, landscape, material);
  addCourseMarks(group, track, lamps, marks, lampMaterial);
  const tower = new Mesh(lighthouse(), material);
  tower.position.set(LIGHTHOUSE_SPOT.x, landscape.height(LIGHTHOUSE_SPOT.x, LIGHTHOUSE_SPOT.z), LIGHTHOUSE_SPOT.z);
  tower.castShadow = true;
  group.add(tower);
  return group;
}
