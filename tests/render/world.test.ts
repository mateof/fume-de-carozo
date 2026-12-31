import { BufferGeometry, type Material, Mesh, type Object3D, Points, Texture } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createSurfaceUniforms } from '../../src/render/atmosphere/surface';
import { createSolidMaterial, createSolidUniforms } from '../../src/render/core/solidMaterial';
import { type SharedLooks, World } from '../../src/render/world/World';
import { buildTrack } from '../../src/sim/track/buildTrack';
import { TRACKS } from '../../src/sim/track/catalog';
import { TRACK_IDS } from '../../src/sim/track/types';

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
  it('frees everything of its own and nothing that it shares', () => {
    const looks = createLooks();
    const world = World.build(buildTrack(TRACKS[id]), looks);
    const { geometries, materials } = resourcesOf(world.group);
    const freed = new Set<unknown>();
    for (const resource of [...geometries, ...materials]) {
      (resource as Material).addEventListener('dispose', () => freed.add(resource));
    }
    world.dispose();
    const shared = [looks.solid, looks.marks, looks.lamp];
    expect([...geometries].filter((geometry) => !freed.has(geometry))).toEqual([]);
    expect([...materials].filter((material) => !freed.has(material) && !shared.includes(material))).toEqual([]);
    expect(shared.filter((material) => freed.has(material))).toEqual([]);
  });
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
