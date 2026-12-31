import { describe, expect, it } from 'vitest';
import { CourseNoises, isOnLooseGround, isReversing, isRinging } from '../../src/audio/courseNoises';
import { createRace } from '../../src/sim/race';
import { bertoa } from '../../src/sim/track/bertoa';
import { buildTrack } from '../../src/sim/track/buildTrack';
import { estradaDoCabo } from '../../src/sim/track/estradaDoCabo';
import type { MovingObstacle, TrackDefinition } from '../../src/sim/track/types';
import { riachuelo } from '../../src/sim/track/riachuelo';
import { socalcos } from '../../src/sim/track/socalcos';
import { TICK_RATE } from '../../src/sim/tuning';

function heardAt(definition: TrackDefinition, distance: number, seconds: number): { tones: number[]; hisses: number[] } {
  const state = createRace(buildTrack(definition), { seed: 1, cars: 1 });
  const [car] = state.cars;
  car.place = { road: 'main', index: 0, distance, lateral: 0 };
  const heard = { tones: [] as number[], hisses: [] as number[] };
  const noises = new CourseNoises({
    tone: () => void heard.tones.push(state.tick / TICK_RATE),
    hiss: ({ delay }) => void (delay || heard.hisses.push(state.tick / TICK_RATE)),
  });
  for (state.tick = 1; state.tick < seconds * TICK_RATE; state.tick++) noises.update(state, car);
  return heard;
}

describe('the noises of a track', () => {
  const truck = bertoa.obstacles.find(({ kind }) => kind === 'truck') as MovingObstacle;
  const [wash] = estradaDoCabo.patches;

  it('beep while the truck backs into the road, and only near it', () => {
    const { tones } = heardAt(bertoa, truck.distance - 20, truck.period * 2);
    expect(tones.length).toBeGreaterThan(10);
    expect(tones.every((time) => isReversing(truck, time))).toBe(true);
    expect(heardAt(bertoa, 60, truck.period).tones).toEqual([]);
  });

  it.each([socalcos, riachuelo])('ring a bell on $id each time something sets off across the road, and only near it', (definition) => {
    const crossing = definition.obstacles.find(({ kind }) => kind === 'wagon' || kind === 'gondola') as MovingObstacle;
    const { tones } = heardAt(definition, crossing.distance - 40, crossing.period * 2);
    expect(tones.length).toBeGreaterThan(6);
    expect(tones.every((time) => isRinging(crossing, time))).toBe(true);
    const halves = new Set(tones.map((time) => Math.floor((time / crossing.period + crossing.phase) * 2)));
    expect(halves.size).toBeGreaterThanOrEqual(4);
    expect(heardAt(definition, crossing.distance - 90, crossing.period).tones).toEqual([]);
  });

  it('roar once with every surge', () => {
    const { period } = wash.tide!;
    expect(heardAt(estradaDoCabo, wash.from - 45, period * 3).hisses).toHaveLength(3);
  });

  it('rumble on dirt as on the verge', () => {
    const state = createRace(buildTrack(bertoa), { seed: 1, cars: 1 });
    const [car] = state.cars;
    expect(isOnLooseGround(state, car)).toBe(false);
    car.place = { road: 'main', index: 0, distance: bertoa.patches[0].from + 20, lateral: 0 };
    expect(isOnLooseGround(state, car)).toBe(true);
    car.airborne = true;
    expect(isOnLooseGround(state, car)).toBe(false);
  });
});
