import { describe, expect, it } from 'vitest';
import { Landscape } from '../../src/render/world/landscape';
import { WORLD_PLANS } from '../../src/render/world/worlds';
import { buildTrack } from '../../src/sim/track/buildTrack';
import { TRACKS } from '../../src/sim/track/catalog';
import { pointAt } from '../../src/sim/track/locate';
import { TRACK_IDS } from '../../src/sim/track/types';
import { WATER_SURFACE } from '../../src/sim/tuning';

describe.each(TRACK_IDS)('Landscape of %s', (id) => {
  const track = buildTrack(TRACKS[id]);
  const landscape = new Landscape(track, WORLD_PLANS[id].relief);
  const { gap } = track.definition.shortcut;
  const heightAt = (distance: number, lateral: number): number => {
    const { x, z } = pointAt(track.shortcut, distance, lateral);
    return landscape.height(x, z);
  };

  it('shows water everywhere a car can fall in it', () => {
    for (let distance = gap.from + 4; distance <= gap.to - 3; distance += 2) {
      for (const lateral of [-4, 0, 4]) expect(heightAt(distance, lateral), `${distance}`).toBeLessThan(WATER_SURFACE);
    }
  });

  it('shows solid ground where the road starts again', () => {
    for (const distance of [gap.from - 2, gap.to + 2]) expect(heightAt(distance, 0)).toBeGreaterThan(1);
  });

  it('measures the way to the nearest road as if it had looked at every stretch', () => {
    const { main, shortcut } = track;
    const branch = shortcut.samples.filter((_, index) => {
      const distance = index * shortcut.spacing;
      return distance <= gap.from - 8 || distance >= gap.to + 8;
    });
    const roads = [main, { samples: branch, verge: shortcut.verge }];
    for (let i = 0; i < 400; i++) {
      const x = ((i * 97) % 640) - 320;
      const z = ((i * 61) % 560) - 280;
      const every = Math.min(
        ...roads.flatMap(({ samples, verge }) =>
          samples.map((sample) => Math.hypot(x - sample.x, z - sample.z) - sample.halfWidth - verge),
        ),
      );
      expect(landscape.proximity(x, z).clearance, `${x}, ${z}`).toBeCloseTo(every, 6);
    }
  });
});

it('raises the vineyards of Socalcos in steps as tall as a car around the road, and lowers them towards the canyon', () => {
  const { main } = buildTrack(TRACKS.socalcos);
  const landscape = new Landscape(buildTrack(TRACKS.socalcos), WORLD_PLANS.socalcos.relief);
  const climbAt = (distance: number, side: number): number[] => {
    const heights = [5.8, 13, 21, 29].map((out) => {
      const { halfWidth } = pointAt(main, distance, 0);
      const { x, z } = pointAt(main, distance, side * (halfWidth + main.verge + out));
      return landscape.height(x, z);
    });
    return heights.slice(1).map((height, index) => height - heights[index]);
  };
  for (const rise of climbAt(1150, 1)) expect(rise).toBeGreaterThan(2);
  for (const rise of climbAt(1150, -1)) expect(rise).toBeGreaterThan(2);
  for (const rise of climbAt(850, 1).slice(0, 2)) expect(rise).toBeLessThan(-1.5);
});
