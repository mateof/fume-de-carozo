import { describe, expect, it } from 'vitest';
import { blendPoses, type CarPose } from '../../src/render/cars/pose';

const still: CarPose = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, heading: 0 };

describe('blendPoses', () => {
  it('places the car between two simulation steps', () => {
    const middle = blendPoses(still, { ...still, x: 0.8, y: 0.4, vx: 48 }, 0.25);
    expect(middle.x).toBeCloseTo(0.2);
    expect(middle.y).toBeCloseTo(0.1);
    expect(middle.vx).toBeCloseTo(12);
  });

  it('turns through the short side when the heading wraps around', () => {
    const middle = blendPoses({ ...still, heading: 3.1 }, { ...still, heading: -3.1 }, 0.5);
    expect(Math.abs(middle.heading)).toBeCloseTo(Math.PI, 5);
  });

  it('does not drag the car across the map after a rescue', () => {
    const rescued = { ...still, x: 60 };
    expect(blendPoses(still, rescued, 0.1)).toEqual(rescued);
  });
});
