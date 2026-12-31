import { describe, expect, it } from 'vitest';
import { handlingOf } from '../../src/sim/handling';
import { obstacleBody } from '../../src/sim/obstacles';
import { handlingOn, isPatchActive, patchUnder, swellAt } from '../../src/sim/patches';
import { bertoa } from '../../src/sim/track/bertoa';
import { buildTrack } from '../../src/sim/track/buildTrack';
import { TRACKS } from '../../src/sim/track/catalog';
import { estradaDoCabo } from '../../src/sim/track/estradaDoCabo';
import { inspectTrack, paceReport } from '../../src/sim/track/inspectTrack';
import { peiraoVello } from '../../src/sim/track/peiraoVello';
import { type PatchKind, TRACK_IDS, type TrackDefinition } from '../../src/sim/track/types';
import { speedOf } from '../../src/sim/vehicle';
import type { VehicleId } from '../../src/sim/vehicles';
import { input, putCar, run, startedRace } from './helpers';

describe.each(TRACK_IDS)('the track %s', (id) => {
  it('follows every rule of a track', () => {
    expect(TRACKS[id].id).toBe(id);
    expect(inspectTrack(TRACKS[id])).toEqual([]);
  });
});

it.each([bertoa, estradaDoCabo])('has corners slow enough for acceleration and handling to count on $id', (definition) => {
  const { belowTop, slowest } = paceReport(buildTrack(definition));
  expect(belowTop).toBeGreaterThan(0.18);
  expect(slowest).toBeLessThan(25);
});

describe('inspectTrack', () => {
  const { shortcut, obstacles, puddles } = peiraoVello;
  const wash = estradaDoCabo.patches[0];
  const mistakes: [string, Partial<TrackDefinition>, RegExp][] = [
    ['a tiny lap', { points: peiraoVello.points.map((point) => ({ ...point, x: point.x / 2, z: point.z / 2 })) }, /m long/],
    ['a gate that the shortcut skips', { gates: [0, shortcut.leavesAt + 20] }, /gate that the shortcut skips/],
    ['gates out of order', { gates: [0, 60, 40] }, /out of order/],
    ['a shortcut that joins elsewhere', { shortcut: { ...shortcut, joinsAt: shortcut.joinsAt + 40 } }, /meets the shortcut/],
    ['a gap that anyone can jump', { shortcut: { ...shortcut, gap: { from: 69, to: 90 } } }, /gap shorter/],
    ['no ramp before the gap', { ramps: [] }, /no ramp/],
    ['a blocked road', { obstacles: [{ ...obstacles[0], lateral: 0, radius: 5 } as (typeof obstacles)[0]] }, /no free lane/],
    ['a puddle on the grid', { puddles: [{ ...puddles[0], distance: buildTrack(peiraoVello).main.length - 30 }] }, /starting grid/],
    ['patches one over the other', { patches: [wash, { ...wash, from: wash.from + 5 }] }, /two patches/],
    ['a tide that never goes out', { patches: [{ ...wash, tide: { period: 4, phase: 0, wet: 4 } }] }, /never changes/],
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
