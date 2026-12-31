import { type BufferGeometry, InstancedBufferGeometry, MeshBasicMaterial, type Object3D, Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { atmosphereOf } from '../../src/render/atmosphere/looks';
import { WeatherStage } from '../../src/render/atmosphere/WeatherStage';
import { Landscape } from '../../src/render/world/landscape';
import type { WeatherId } from '../../src/sim/weather';
import { track } from '../sim/helpers';

function drawnIn(weather: WeatherId, calm: boolean): { rain: number; flakes: number; streaks: number } {
  const stage = new WeatherStage(track, new Landscape(track), new Texture(), new MeshBasicMaterial());
  stage.apply(atmosphereOf('day', weather), { track: 'peirao-vello', weather, windSeed: 7 }, calm);
  const geometries = (kind: string): BufferGeometry[] =>
    stage.group.children
      .filter((child: Object3D) => child.type === kind)
      .map((child) => (child as Object3D & { geometry: BufferGeometry }).geometry);
  return {
    rain: geometries('LineSegments')[0].drawRange.count,
    flakes: geometries('Points')[0].drawRange.count,
    streaks: geometries('Mesh').find((geometry) => geometry instanceof InstancedBufferGeometry)?.instanceCount ?? 0,
  };
}

describe('WeatherStage', () => {
  it.each([
    ['storm', 'rain'],
    ['snow', 'flakes'],
    ['wind', 'flakes'],
    ['wind', 'streaks'],
  ] as const)('in %s draws less than a third of the %s with reduced motion, but some', (weather, layer) => {
    const [full, calm] = [drawnIn(weather, false)[layer], drawnIn(weather, true)[layer]];
    expect(calm).toBeGreaterThan(0);
    expect(calm / full).toBeLessThan(0.34);
  });
});
