import { type BufferGeometry, Mesh, type Object3D, type Scene, type ShaderMaterial } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PLAYER_ENTRANT, RIVAL_ENTRANTS } from '../../src/garage/appearance';
import { borrowFleetParts, returnFleetParts } from '../../src/render/cars/fleetParts';
import { poseOf } from '../../src/render/cars/pose';
import { RaceView } from '../../src/render/RaceView';
import { createRace, IDLE_INPUT } from '../../src/sim/race';
import { buildTrack } from '../../src/sim/track/buildTrack';
import { TRACKS } from '../../src/sim/track/catalog';
import { placeOnRoad, pointAt, poseAt } from '../../src/sim/track/locate';
import type { Track } from '../../src/sim/track/types';
import { DT } from '../../src/sim/tuning';
import { FakeElement, installFakePage } from '../support/fakeDom';

const graphics = vi.hoisted(() => ({ compile: vi.fn() }));

vi.mock('three', async (original) => {
  const { FakeReflections, FakeRenderer } = await import('../support/fakeRenderer');
  return {
    ...(await original<typeof import('three')>()),
    WebGLRenderer: class extends FakeRenderer {
      compile = graphics.compile;
    },
    PMREMGenerator: FakeReflections,
  };
});

vi.mock('three/addons/postprocessing/EffectComposer.js', async () => ({
  EffectComposer: (await import('../support/fakeRenderer')).FakeComposer,
}));

vi.mock('../../src/render/core/textures', async (original) => ({
  ...(await original<typeof import('../../src/render/core/textures')>()),
  createPuffTexture: () => null,
}));

const peirao = buildTrack(TRACKS['peirao-vello']);
const cabo = buildTrack(TRACKS['estrada-do-cabo']);

function prepare(view: RaceView, track: Track): void {
  for (const _ of view.prepareTrack(track)) continue;
}

function sceneOf(view: RaceView): Scene {
  return (view as unknown as { scene: Scene }).scene;
}

function geometriesOf(root: Object3D): BufferGeometry[] {
  const geometries: BufferGeometry[] = [];
  root.traverse((item) => {
    if (item instanceof Mesh) geometries.push(item.geometry);
  });
  return geometries;
}

function draw(view: RaceView, track: Track, distance = 0): void {
  const race = createRace(track, { seed: 1, cars: 1, weather: 'clear' });
  const { x, y, z } = pointAt(track.main, distance, 0);
  Object.assign(race.cars[0], { x, y, z, place: placeOnRoad(track.main, x, z, null) });
  view.update(race.cars.map(poseOf), race, [IDLE_INPUT], 0, DT);
}

describe('changing the track of the picture', () => {
  let view: RaceView;

  beforeEach(() => {
    const page = installFakePage();
    Object.assign(page.window, { devicePixelRatio: 1 });
    graphics.compile.mockReset();
    view = new RaceView(new FakeElement('canvas') as unknown as HTMLCanvasElement, peirao, [PLAYER_ENTRANT]);
  });

  it('frees the world that is left behind and draws only the new one', () => {
    const { world } = view as unknown as { world: { group: Object3D } };
    const old = new Set(geometriesOf(world.group));
    const freed = new Set<BufferGeometry>();
    for (const geometry of old) geometry.addEventListener('dispose', () => freed.add(geometry));
    prepare(view, cabo);
    expect(view.trackId).toBe('estrada-do-cabo');
    expect(freed.size).toBe(old.size);
    expect(geometriesOf(sceneOf(view)).filter((geometry) => old.has(geometry))).toEqual([]);
  });

  it('gives the new track the light of the hour and the weather, even when they are the same', () => {
    draw(view, peirao);
    prepare(view, cabo);
    draw(view, cabo);
    const surges: ShaderMaterial[] = [];
    sceneOf(view).traverse((item) => {
      if (item instanceof Mesh && item.material.uniforms?.raceTime) surges.push(item.material);
    });
    const { atmosphere } = view as unknown as { atmosphere: { airlight: number } };
    expect(surges).toHaveLength(2);
    for (const { uniforms } of surges) expect(uniforms.light.value).toBeCloseTo(0.45 + atmosphere.airlight * 0.5);
  });

  it('puts the cars on the ground of the new track', () => {
    prepare(view, cabo);
    const highest = 760;
    draw(view, cabo, highest);
    expect(view.fleet.visuals[0].ground).toBeCloseTo(poseAt(cabo.main, highest).y, 1);
  });

  it('keeps the parts that every group of cars shares, and still draws other cars on the new track', () => {
    const freed = vi.fn();
    const parts = borrowFleetParts();
    returnFleetParts();
    for (const part of Object.values(parts)) part.addEventListener('dispose', freed);
    prepare(view, cabo);
    view.changeEntrants([RIVAL_ENTRANTS[0]]);
    prepare(view, peirao);
    draw(view, peirao);
    expect(freed).not.toHaveBeenCalled();
    expect(borrowFleetParts()).toBe(parts);
    returnFleetParts();
  });

  it('races on the new track although its materials could not be compiled beforehand', () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
    graphics.compile.mockImplementation(() => {
      throw new Error('lost');
    });
    expect(() => prepare(view, cabo)).not.toThrow();
    expect(view.trackId).toBe('estrada-do-cabo');
    expect(warned).toHaveBeenCalledOnce();
    warned.mockRestore();
  });
});
