import { BufferGeometry, InstancedMesh, type Material, Matrix4, Mesh, type Object3D, Points, type ShaderMaterial, Texture, Vector3 } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { HAS_DUNES } from '../../src/atmosphere/choices';
import { atmosphereOf } from '../../src/render/atmosphere/looks';
import { createSurfaceUniforms } from '../../src/render/atmosphere/surface';
import { createSolidMaterial, createSolidUniforms } from '../../src/render/core/solidMaterial';
import { type SharedLooks, World } from '../../src/render/world/World';
import { Landscape } from '../../src/render/world/landscape';
import { terraceWall } from '../../src/render/world/shapes/terraces';
import { createSurges } from '../../src/render/world/surges';
import { WORLD_PLANS } from '../../src/render/world/worlds';
import { wrap } from '../../src/sim/math';
import { createRace } from '../../src/sim/race';
import { buildTrack } from '../../src/sim/track/buildTrack';
import { TRACKS } from '../../src/sim/track/catalog';
import { placeOnRoad } from '../../src/sim/track/locate';
import { TRACK_IDS } from '../../src/sim/track/types';
import { WEATHERS } from '../../src/sim/weather';
import { invasionsOf } from '../support/roadside';

function createLooks(): SharedLooks {
  const solid = createSolidUniforms();
  return {
    noise: new Texture(),
    solid: createSolidMaterial(solid),
    marks: createSolidMaterial(createSolidUniforms()),
    lamp: createSolidMaterial(createSolidUniforms()),
    surface: createSurfaceUniforms(),
    hazeLimit: solid.hazeLimit,
  };
}

function resourcesOf(root: Object3D): { geometries: Set<BufferGeometry>; materials: Set<Material> } {
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  root.traverse((item) => {
    if (!(item instanceof Mesh || item instanceof Points)) return;
    geometries.add(item.geometry as BufferGeometry);
    for (const material of [item.material].flat()) materials.add(material as Material);
  });
  return { geometries, materials };
}

describe.each(TRACK_IDS)('the world of %s', (id) => {
  const looks = createLooks();
  const track = buildTrack(TRACKS[id]);
  let world: World;
  beforeAll(() => {
    world = World.build(track, looks);
  });

  it('keeps everything that is not an obstacle out of where cars can drive', () => {
    expect(invasionsOf(track, world.group, world.props.group, [looks.solid, looks.marks, looks.lamp])).toEqual([]);
  });

  it('frees everything of its own and nothing that it shares', () => {
    const { geometries, materials } = resourcesOf(world.group);
    const freed = new Set<unknown>();
    for (const resource of [...geometries, ...materials]) {
      (resource as Material).addEventListener('dispose', () => freed.add(resource));
    }
    const instances: InstancedMesh[] = [];
    world.group.traverse((item) => {
      if (item instanceof InstancedMesh) instances.push(item);
    });
    for (const mesh of instances) mesh.addEventListener('dispose', () => freed.add(mesh));
    world.dispose();
    const shared = [looks.solid, looks.marks, looks.lamp];
    expect([...geometries].filter((geometry) => !freed.has(geometry))).toEqual([]);
    expect([...materials].filter((material) => !freed.has(material) && !shared.includes(material))).toEqual([]);
    expect(shared.filter((material) => freed.has(material))).toEqual([]);
    expect(instances.length).toBeGreaterThan(5);
    expect(instances.filter((mesh) => !freed.has(mesh))).toEqual([]);
  });

  it('has sand in the wind only where there are dunes', () => {
    for (const weather of WEATHERS) {
      const { sand } = world.adapt(atmosphereOf('day', weather), 'day');
      expect(sand > 0).toBe(weather === 'wind' && HAS_DUNES[id]);
    }
  });
});

it('draws each surge with the tide of the simulation and the clock of the race', () => {
  const track = buildTrack(TRACKS['estrada-do-cabo']);
  const world = World.build(track, createLooks());
  const race = createRace(track, { seed: 1, cars: 1 });
  world.update(race, 12.5, 90, 1 / 60, 1, false);
  const drawn: Mesh[] = [];
  world.group.traverse((item) => {
    if (item instanceof Mesh && item.geometry.hasAttribute('tide')) drawn.push(item);
  });
  expect(drawn).toHaveLength(2);
  const tides = track.definition.patches.flatMap(({ tide }) => (tide ? [[tide.period, tide.phase, tide.wet]] : []));
  for (const { geometry, material } of drawn) {
    expect((material as ShaderMaterial).uniforms.raceTime.value).toBe(12.5);
    const { array } = geometry.getAttribute('tide');
    const seen = new Set(Array.from({ length: array.length / 3 }, (_, i) => [...array.slice(i * 3, i * 3 + 3)].map((value) => value.toFixed(3)).join()));
    expect([...seen].sort()).toEqual([...new Set(tides.map((tide) => tide.map((value) => value.toFixed(3)).join()))].sort());
  }
});

it.each(['estrada-do-cabo', 'malecon'] as const)('warns of every surge of %s with a sign on each side, a second before it', (id) => {
  const { main, definition } = buildTrack(TRACKS[id]);
  const looks = createLooks();
  const { group } = createSurges(buildTrack(TRACKS[id]), looks.noise, looks.marks);
  const matrix = new Matrix4();
  const signs = group.children.flatMap((item) =>
    item instanceof InstancedMesh && item.count > 1
      ? Array.from({ length: item.count }, (_, index) => {
          item.getMatrixAt(index, matrix);
          return placeOnRoad(main, matrix.elements[12], matrix.elements[14], null);
        })
      : [],
  );
  for (const { from } of definition.patches) {
    const before = signs.filter(({ distance }) => Math.abs(wrap(from - distance, main.length) - 38) < 4);
    expect(before.map(({ lateral }) => Math.sign(lateral)).sort()).toEqual([-1, 1]);
  }
});

it('decorates a world in many short steps', () => {
  for (const id of TRACK_IDS) {
    const decorating = [...World.assemble(buildTrack(TRACKS[id]), createLooks())].filter((progress) => progress > 0.68 && progress < 0.84);
    expect(decorating.length).toBeGreaterThan(4);
  }
});

it('advances step by step and frees what it had built when it is abandoned', () => {
  const steps = World.assemble(buildTrack(TRACKS.bertoa), createLooks());
  const progress: number[] = [];
  while ((progress.at(-1) ?? 0) < 0.68) progress.push(steps.next().value as number);
  expect(progress.length).toBeGreaterThan(8);
  expect(progress).toEqual([...progress].sort((a, b) => a - b));
  const freed = vi.spyOn(BufferGeometry.prototype, 'dispose');
  steps.return(undefined as never);
  expect(freed.mock.calls.length).toBeGreaterThan(3);
  freed.mockRestore();
});

it('turns the stone of every wall of Socalcos towards the lower ground', () => {
  const track = buildTrack(TRACKS.socalcos);
  const { group } = World.build(track, createLooks());
  const landscape = new Landscape(track, WORLD_PLANS.socalcos.relief);
  const corners = terraceWall(2.5).getAttribute('position').count;
  const matrix = new Matrix4();
  const fronts: number[] = [];
  group.traverse((item) => {
    if (!(item instanceof InstancedMesh) || item.geometry.getAttribute('position').count !== corners) return;
    for (let index = 0; index < item.count; index++) {
      item.getMatrixAt(index, matrix);
      const heightAt = (out: number): number => {
        const { x, z } = new Vector3(0, 0, out).applyMatrix4(matrix);
        return landscape.height(x, z);
      };
      fronts.push(heightAt(-0.6) - heightAt(0.6));
    }
  });
  expect(fronts.length).toBeGreaterThan(1000);
  expect(Math.min(...fronts)).toBeGreaterThan(0);
});
