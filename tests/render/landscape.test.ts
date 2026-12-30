import { describe, expect, it } from 'vitest';
import { Landscape } from '../../src/render/world/landscape';
import { pointAt } from '../../src/sim/track/locate';
import { WATER_SURFACE } from '../../src/sim/tuning';
import { track } from '../sim/helpers';

describe('Landscape', () => {
  const landscape = new Landscape(track);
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
});
