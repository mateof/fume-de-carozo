import { describe, expect, it } from 'vitest';
import { groundHeight, isOverWater } from '../../src/sim/track/ground';
import { placeOnRoad, poseAt, roadOf } from '../../src/sim/track/locate';
import { track } from './helpers';

const { definition, main, shortcut } = track;

describe('track', () => {
  it('has a closed main road with even samples and no corner tighter than the road', () => {
    main.samples.forEach((sample, index) => {
      const next = main.samples[(index + 1) % main.samples.length];
      expect(Math.hypot(next.x - sample.x, next.z - sample.z)).toBeCloseTo(main.spacing, 0);
      expect(Math.abs(sample.curvature)).toBeLessThan(1 / (sample.halfWidth + main.verge));
    });
  });

  it('never crosses or touches itself', () => {
    const count = main.samples.length;
    for (let i = 0; i < count; i += 3) {
      for (let j = i + 25; j < count; j += 3) {
        if (i + count - j < 25) continue;
        const a = main.samples[i];
        const b = main.samples[j];
        const needed = a.halfWidth + b.halfWidth + main.verge * 2;
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(needed);
      }
    }
  });

  it('climbs gently enough to never launch a car by itself', () => {
    main.samples.forEach((sample, index) => {
      const next = main.samples[(index + 1) % main.samples.length];
      expect(Math.abs(next.y - sample.y) / main.spacing).toBeLessThan(0.12);
    });
  });

  it('orders its gates and keeps them out of the stretch the shortcut skips', () => {
    const { gates, shortcut: branch } = definition;
    expect(gates[0]).toBe(0);
    gates.slice(1).forEach((gate, index) => expect(gate).toBeGreaterThan(gates[index]));
    expect(gates[gates.length - 1]).toBeLessThan(main.length);
    gates.forEach((gate) => expect(gate > branch.leavesAt && gate < branch.joinsAt).toBe(false));
  });

  it('joins both ends of the shortcut to the main road at the declared distances', () => {
    const { leavesAt, joinsAt } = definition.shortcut;
    const ends = [shortcut.samples[0], shortcut.samples[shortcut.samples.length - 1]];
    [leavesAt, joinsAt].forEach((distance, index) => {
      const place = placeOnRoad(main, ends[index].x, ends[index].z, null);
      expect(Math.abs(place.distance - distance)).toBeLessThan(6);
      expect(Math.abs(ends[index].y - poseAt(main, distance).y)).toBeLessThan(0.2);
    });
    expect(shortcut.length).toBeLessThan(joinsAt - leavesAt - 60);
  });

  it('puts every hazard, ramp and crate on the road', () => {
    const { ramps, oils, crates, obstacles } = definition;
    const fixed = [...ramps, ...oils, ...crates].map(({ road, distance, lateral }) => ({ road, distance, lateral }));
    const all = fixed.concat(
      obstacles.flatMap((item) =>
        'lateral' in item
          ? [{ road: item.road, distance: item.distance, lateral: item.lateral }]
          : [item.fromLateral, item.toLateral].map((lateral) => ({
              road: item.road,
              distance: item.distance,
              lateral,
            })),
      ),
    );
    all.forEach(({ road, distance, lateral }) => {
      const pose = poseAt(roadOf(track, road), distance);
      expect(distance).toBeLessThan(roadOf(track, road).length);
      expect(Math.abs(lateral)).toBeLessThan(pose.halfWidth);
    });
  });

  it('always leaves a free lane beside every obstacle', () => {
    definition.obstacles.forEach((item) => {
      const { halfWidth } = poseAt(roadOf(track, item.road), item.distance);
      const from = 'lateral' in item ? item.lateral : Math.min(item.fromLateral, item.toLateral);
      const to = 'lateral' in item ? item.lateral : Math.max(item.fromLateral, item.toLateral);
      const widest = Math.max(from - item.radius + halfWidth, halfWidth - to - item.radius);
      expect(widest).toBeGreaterThan(3.4);
    });
  });

  it('has a ramp right before the water of the shortcut', () => {
    const { gap } = definition.shortcut;
    const ramp = definition.ramps.find((item) => item.road === 'shortcut');
    expect(ramp).toBeDefined();
    expect((ramp?.distance ?? 0) + (ramp?.length ?? 0)).toBeCloseTo(gap.from, 5);
    const middle = { road: 'shortcut' as const, index: 40, distance: (gap.from + gap.to) / 2, lateral: 0 };
    expect(isOverWater(track, middle)).toBe(true);
    expect(groundHeight(track, middle)).toBeLessThan(0);
  });
});
