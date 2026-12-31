import { describe, expect, it } from 'vitest';
import { handlingOf } from '../../src/sim/handling';
import { wrap } from '../../src/sim/math';
import { obstacleBody, sweepsAcross } from '../../src/sim/obstacles';
import { handlingOn, isPatchActive, patchUnder, swellAt } from '../../src/sim/patches';
import { bertoa } from '../../src/sim/track/bertoa';
import { buildTrack } from '../../src/sim/track/buildTrack';
import { TRACKS } from '../../src/sim/track/catalog';
import { estradaDoCabo } from '../../src/sim/track/estradaDoCabo';
import { inspectTrack, paceReport } from '../../src/sim/track/inspectTrack';
import { peiraoVello } from '../../src/sim/track/peiraoVello';
import {
  type FixedObstacle,
  type MovingObstacle,
  type PatchKind,
  type RoadPoint,
  type ShortcutDefinition,
  TRACK_IDS,
  type TrackDefinition,
  type TrackId,
} from '../../src/sim/track/types';
import { speedOf } from '../../src/sim/vehicle';
import type { VehicleId } from '../../src/sim/vehicles';
import { input, putCar, run, startedRace } from './helpers';

describe.each(TRACK_IDS)('the track %s', (id) => {
  it('follows every rule of a track', () => {
    expect(TRACKS[id].id).toBe(id);
    expect(inspectTrack(TRACKS[id])).toEqual([]);
  });
});

const SLOWEST_CORNER: Record<TrackId, number | 'fast'> = {
  'peirao-vello': 'fast',
  bertoa: 25,
  'estrada-do-cabo': 25,
  socalcos: 27,
  riachuelo: 29,
  malecon: 27,
};

it.each(TRACK_IDS.filter((id) => SLOWEST_CORNER[id] !== 'fast'))('has corners slow enough for acceleration and handling to count on %s', (id) => {
  const { belowTop, slowest } = paceReport(buildTrack(TRACKS[id]));
  expect(belowTop).toBeGreaterThan(0.18);
  expect(slowest).toBeLessThan(SLOWEST_CORNER[id] as number);
});

it.each(TRACK_IDS)('stops a car hit by whatever crosses %s without holding it for long', (id) => {
  const track = buildTrack(TRACKS[id]);
  for (const crossing of track.definition.obstacles.filter(sweepsAcross) as MovingObstacle[]) {
    const race = startedRace(1, 3, {}, track);
    const [car] = race.cars;
    putCar(car, crossing.distance - 8, 0, 20, 0, track.main);
    let hits = 0;
    run(race, crossing.period * 1.5, () => input({ throttle: 1 }), (events) => (hits += events.filter(({ type }) => type === 'obstacle').length), track);
    expect(wrap(car.place.distance - crossing.distance, track.main.length), `${crossing.distance}`).toBeGreaterThan(20);
    expect(hits).toBeLessThan(12);
  }
});

describe('inspectTrack', () => {
  const { shortcut, obstacles, puddles, oils, ramps, crates, points, gates } = peiraoVello;
  const lap = buildTrack(peiraoVello).main.length;
  const wash = estradaDoCabo.patches[0];
  const dirt = bertoa.patches[0];
  const [granite, bollard] = obstacles as [FixedObstacle, FixedObstacle];
  const buoy = obstacles.find(({ kind }) => kind === 'buoy') as MovingObstacle;
  const wagon: MovingObstacle = { ...buoy, kind: 'wagon', fromLateral: -12, toLateral: 12, radius: 1.4 };
  const jump = ramps[2];
  const cut = (change: Partial<ShortcutDefinition>): Partial<TrackDefinition> => ({ shortcut: { ...shortcut, ...change } });
  const movedPoint = (index: number, change: Partial<RoadPoint>): RoadPoint[] =>
    points.map((point, position) => (position === index ? { ...point, ...change } : point));
  const cutPoint = (index: number, change: Partial<RoadPoint>): Partial<TrackDefinition> =>
    cut({ points: shortcut.points.map((point, position) => (position === index ? { ...point, ...change } : point)) });
  const facing = [
    { ...granite, distance: 262, lateral: -4.4, radius: 3 },
    { ...granite, distance: 268, lateral: 4.4, radius: 3 },
  ];

  const mistakes: [string, Partial<TrackDefinition>, RegExp][] = [
    ['a tiny lap', { points: points.map((point) => ({ ...point, x: point.x / 2, z: point.z / 2 })) }, /m long/],
    ['a slope that launches the cars', { points: movedPoint(5, { y: 14 }) }, /too steep/],
    ['a road narrower than two cars that pass', { points: movedPoint(8, { width: 7 }) }, /too narrow/],
    ['a corner tighter than the road', { points: movedPoint(6, { x: 214, z: -30 }) }, /tighter than its own width/],
    ['a road that touches itself', { points: movedPoint(13, { x: 158, z: -84 }) }, /touches itself/],
    ['a corner on the grid', { points: movedPoint(25, { z: 178 }) }, /bends under the starting grid/],
    ['no gate on the line', { gates: gates.slice(1) }, /no gate on the finish line/],
    ['a gate that the shortcut skips', { gates: [...gates.slice(0, -1), shortcut.leavesAt + 20] }, /gate that the shortcut skips/],
    ['gates out of order', { gates: [0, 60, 40] }, /out of order/],
    ['a gate past the lap', { gates: [...gates, lap + 5] }, /past the end of the lap/],
    ['too few gates', { gates: gates.slice(0, 5) }, /fewer than/],
    ['gates too far apart', { gates: gates.filter((_, index) => index < 3 || index > 6) }, /without a gate/],
    ['a shortcut that joins elsewhere', cut({ joinsAt: shortcut.joinsAt + 40 }), /meets the shortcut/],
    ['a shortcut that starts with a step', cutPoint(0, { y: 4 }), /another height/],
    ['a shortcut that saves nothing', cut({ joinsAt: shortcut.leavesAt + 200 }), /saves less/],
    ['a gap that anyone can jump', cut({ gap: { from: 69, to: 90 } }), /gap shorter/],
    ['a gap that nobody can jump', cut({ gap: { from: 69, to: 126 } }), /gap longer/],
    ['a gap back to front, without water', cut({ gap: { from: 119, to: 69 } }), /no water in the gap/],
    ['no room to run up', cut({ gap: { from: 40, to: 90 } }), /of run-up/],
    ['no room to land', cut({ gap: { from: 85, to: 135 } }), /to land/],
    ['a landing above the ramp', cutPoint(2, { y: 5 }), /lands higher/],
    ['a steep shortcut', cutPoint(1, { y: 12 }), /too steep at \d+ m of the shortcut/],
    ['a narrow shortcut', cutPoint(2, { width: 5 }), /too narrow at \d+ m of the shortcut/],
    ['a bent run-up', cutPoint(1, { x: -190 }), /bends in the run-up/],
    ['a bent landing', cutPoint(2, { x: -220 }), /bends where the shortcut lands/],
    ['a shortcut glued to the road', cut({ points: shortcut.points.map((point) => ({ ...point, x: point.x - 22 })) }), /touches its shortcut/],
    ['no ramp before the gap', { ramps: [] }, /no ramp/],
    ['a ramp narrower than the shortcut', { ramps: [{ ...jump, width: 4 }] }, /ramp narrower/],
    ['oil in the run-up', { oils: [{ ...oils[0], road: 'shortcut', distance: 30, lateral: 0 }] }, /way of the jump/],
    ['a crate where cars land', { crates: [{ road: 'shortcut', distance: 130, lateral: 1 }] }, /way of the jump/],
    ['something of the road in the way of the jump', { oils: [{ ...oils[0], distance: shortcut.leavesAt + 12, lateral: 0 }] }, /way of the jump/],
    ['a patch in the run-up', { patches: [{ ...dirt, road: 'shortcut', from: 10, to: 40, width: 9 }] }, /patch in the way of the jump/],
    ['ice from the very start of the shortcut', { patches: [{ kind: 'ice', road: 'shortcut', from: 0, to: 40, lateral: 0, width: 9 }] }, /patch in the way of the jump/],
    ['something off the road', { crates: [{ ...crates[0], lateral: 12 }] }, /off the road/],
    ['something past the end of the road', { crates: [{ ...crates[0], distance: lap + 3 }] }, /off the road/],
    ['a ramp past the end of the road', { ramps: [jump, { ...ramps[0], road: 'shortcut', distance: 165 }] }, /ramp past the end/],
    ['a blocked road', { obstacles: [{ ...granite, lateral: 0, radius: 5 }] }, /no free lane/],
    ['two obstacles that block the road between them', { obstacles: facing }, /no free lane/],
    ['a moving obstacle that sweeps the whole road', { obstacles: [{ ...buoy, fromLateral: -6, toLateral: 6 }] }, /no free lane/],
    ['something that crosses and rests on the road', { obstacles: [{ ...wagon, fromLateral: -4 }] }, /does not leave the road clear/],
    ['something that crosses and goes too far', { obstacles: [{ ...wagon, toLateral: 30 }] }, /does not leave the road clear/],
    ['something that crosses and fills the road', { obstacles: [{ ...wagon, fromLateral: -14, toLateral: 14, radius: 6 }] }, /too narrow for what crosses it/],
    ['a puddle that covers the road', { puddles: [{ ...puddles[0], lateral: 0, radius: 6 }] }, /no dry lane/],
    ['a puddle on a patch', { puddles: [{ ...puddles[1], distance: 70 }], patches: [wash] }, /puddle on a patch/],
    ['a puddle next to the oil', { puddles: [{ ...puddles[0], distance: oils[0].distance + 5 }] }, /too close/],
    ['a puddle on the grid', { puddles: [{ ...puddles[0], distance: lap - 30 }] }, /starting grid/],
    ['an obstacle on the grid', { obstacles: [{ ...bollard, distance: lap - 20 }] }, /starting grid/],
    ['a ramp on the grid', { ramps: [jump, { ...ramps[0], distance: lap - 62 }] }, /starting grid/],
    ['oil on the grid', { oils: [{ ...oils[0], distance: lap - 12 }] }, /starting grid/],
    ['a crate on the grid', { crates: [{ ...crates[0], distance: lap - 8 }] }, /starting grid/],
    ['a patch on the grid', { patches: [{ ...dirt, from: lap - 90, to: lap - 20 }] }, /patch under the starting grid/],
    ['a patch that ends before it starts', { patches: [{ ...dirt, from: 300, to: 260 }] }, /patch out of the road/],
    ['a patch beside the road', { patches: [{ ...dirt, from: 260, to: 300, lateral: 14 }] }, /patch wider than the road/],
    ['patches one over the other', { patches: [wash, { ...wash, from: wash.from + 5 }] }, /two patches/],
    ['a tide that never goes out', { patches: [{ ...wash, tide: { period: 4, phase: 0, wet: 4 } }] }, /never changes/],
    ['a surge without a tide, which would not be seen', { patches: [{ ...wash, tide: undefined }] }, /wash without a tide/],
    ['a dirt road with a tide, which would be drawn dry', { patches: [{ ...dirt, tide: wash.tide }] }, /dirt with a tide/],
    ['a race without laps', { laps: 0 }, /laps out of range/],
    ['half a lap', { laps: 2.5 }, /not whole/],
    ['a distance that is not a number', { oils: [{ ...oils[0], distance: NaN }] }, /not a number at oils.0.distance/],
    ['an endless period', { obstacles: [{ ...buoy, period: Infinity }] }, /not a number at obstacles.0.period/],
    ['a frantic obstacle', { obstacles: [{ ...buoy, period: 0.2 }] }, /period out of range/],
    ['a jump that needs more turbo than there is', cut({ minTurbo: 1.4 }), /minTurbo out of range/],
    ['something before the start of its road', { crates: [{ ...crates[0], distance: -4 }] }, /before the start/],
    ['a patch of a ground that does not exist', { patches: [{ ...dirt, kind: 'lava' as PatchKind }] }, /unknown kind/],
    ['no gates at all', { gates: [] }, /no gates/],
    ['a verge wider than the road', { verge: 20 }, /verge out of range/],
    ['a road up in the sky', { points: movedPoint(4, { y: 900 }) }, /y out of range in point 4/],
    ['a shortcut without width', cutPoint(1, { width: 0 }), /width out of range in shortcut point 1/],
    ['a ramp like a wall', { ramps: [{ ...jump, height: 9 }] }, /height out of range in ramp 0/],
    ['oil without size', { oils: [{ ...oils[0], radius: 0 }] }, /radius out of range in oil 0/],
    ['a puddle without size', { puddles: [{ ...puddles[0], radius: 0 }] }, /radius out of range in puddle 0/],
    ['a patch without width', { patches: [{ ...dirt, width: 0 }] }, /width out of range in patch 0/],
    ['a tide without period', { patches: [{ ...wash, tide: { period: 0, phase: 0, wet: 3 } }] }, /period out of range in tide 0/],
    ['an obstacle without height', { obstacles: [{ ...granite, height: 0 }] }, /height out of range in obstacle 0/],
    ['a track with hardly any points', { points: points.slice(0, 3) }, /too few points/],
  ];

  it.each(mistakes)('notices %s', (_, change, fault) => {
    expect(inspectTrack({ ...peiraoVello, ...change }).join('\n')).toMatch(fault);
  });
});

function paved(kind: PatchKind | null): ReturnType<typeof buildTrack> {
  const patches = kind ? [{ kind, road: 'main' as const, from: 0, to: 400, lateral: 0, width: 40 }] : [];
  return buildTrack({ ...bertoa, patches, obstacles: [], oils: [], crates: [], ramps: bertoa.ramps.filter(({ road }) => road === 'shortcut') });
}

function speedAfter(vehicle: VehicleId, kind: PatchKind | null): number {
  const track = paved(kind);
  const race = startedRace(1, 1, { vehicles: [vehicle] }, track);
  putCar(race.cars[0], 10, 0, 20, 0, track.main);
  run(race, 2.5, () => input({ throttle: 1 }), undefined, track);
  return speedOf(race.cars[0]);
}

describe('patches', () => {
  it('make the tractor lose less on dirt than the vehicles made for asphalt', () => {
    const loss = (vehicle: VehicleId): number => 1 - speedAfter(vehicle, 'dirt') / speedAfter(vehicle, null);
    expect(loss('lura')).toBeGreaterThan(0.02);
    expect(loss('centola')).toBeGreaterThan(loss('tractor') * 1.5);
  });

  it('take grip away on ice more than on any other ground', () => {
    const track = paved('ice');
    const place = { road: 'main' as const, index: 0, distance: 50, lateral: 0 };
    const dry = handlingOf('lura', 'clear');
    const icy = handlingOn(track, place, dry, 0);
    for (const kind of ['dirt', 'sand', 'wood', 'wash'] as const) {
      expect(icy.roadGrip).toBeLessThan(handlingOn(paved(kind), place, dry, 0).roadGrip);
    }
  });

  it('leave the road as it was outside them', () => {
    const track = buildTrack(bertoa);
    const dry = handlingOf('lura', 'clear');
    const [{ from, to }] = bertoa.patches;
    const at = (distance: number) => handlingOn(track, { road: 'main', index: 0, distance, lateral: 0 }, dry, 0);
    expect(at(from - 1)).toBe(dry);
    expect(at((from + to) / 2)).not.toBe(dry);
    expect(at(to + 1)).toBe(dry);
  });

  it('do nothing to a car in the air', () => {
    const flown = (kind: PatchKind | null): number => {
      const track = paved(kind);
      const race = startedRace(1, 1, {}, track);
      const [car] = race.cars;
      putCar(car, 60, 0, 40, 0, track.main);
      Object.assign(car, { y: car.y + 12, airborne: true });
      run(race, 0.4, () => input({ throttle: 1 }), undefined, track);
      expect(car.airborne).toBe(true);
      return speedOf(car);
    };
    expect(flown('sand')).toBe(flown(null));
  });

  it('are wet only while the surge lasts, and the surge gives warning', () => {
    const track = buildTrack(estradaDoCabo);
    for (const patch of estradaDoCabo.patches) {
      const { period, wet } = patch.tide!;
      const place = { road: 'main' as const, index: 0, distance: (patch.from + patch.to) / 2, lateral: patch.lateral };
      let ticksWet = 0;
      for (let tick = 0; tick < period * 60; tick++) {
        const time = tick / 60;
        const active = isPatchActive(patch, time);
        expect(patchUnder(track, place, time) !== null).toBe(active);
        if (active) ticksWet += 1;
        if (active && !isPatchActive(patch, time - 1 / 60)) expect(swellAt(patch.tide!, time - 1 / 60)).toBeGreaterThan(0.9);
      }
      expect(ticksWet / 60).toBeCloseTo(wet, 0);
    }
  });
});

describe('the truck of Bértoa', () => {
  const track = buildTrack(bertoa);
  const truck = bertoa.obstacles.find(({ kind }) => kind === 'truck')!;

  it('is hit along its whole trailer, not only at the end', () => {
    const race = startedRace(1, 1, {}, track);
    const [car] = race.cars;
    const body = obstacleBody(track, truck, race.tick / 60);
    car.x = body.x + body.tailX * 0.4;
    car.z = body.z + body.tailZ * 0.4;
    const before = { x: car.x, z: car.z };
    run(race, 1 / 60, () => input(), undefined, track);
    expect(Math.hypot(car.x - before.x, car.z - before.z)).toBeGreaterThan(0.5);
  });
});
