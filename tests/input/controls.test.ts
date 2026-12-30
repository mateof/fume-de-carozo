import { describe, expect, it } from 'vitest';
import {
  type DriveAction,
  type GamepadSnapshot,
  inputFromActions,
  inputFromGamepad,
  mergeInputs,
  PAD,
} from '../../src/input/controls';
import { IDLE_INPUT } from '../../src/sim/race';

function pad(steer: number, held: Record<number, number> = {}): GamepadSnapshot {
  const buttons = Array.from({ length: 17 }, (_, index) => ({
    pressed: (held[index] ?? 0) > 0.5,
    value: held[index] ?? 0,
  }));
  return { axes: [steer, 0, 0, 0], buttons };
}

function actions(...held: DriveAction[]): Set<DriveAction> {
  return new Set(held);
}

describe('controls', () => {
  it('turns held keys into driving input', () => {
    expect(inputFromActions(actions('accelerate', 'left', 'drift', 'turbo'), false)).toEqual({
      ...IDLE_INPUT,
      throttle: 1,
      steer: -1,
      drift: true,
      turbo: true,
    });
  });

  it('cancels opposite directions', () => {
    expect(inputFromActions(actions('left', 'right'), false).steer).toBe(0);
  });

  it('accelerates alone on touch screens until the player brakes', () => {
    expect(inputFromActions(actions(), true).throttle).toBe(1);
    expect(inputFromActions(actions('brake'), true)).toMatchObject({ throttle: 0, brake: 1 });
    expect(inputFromActions(actions(), false).throttle).toBe(0);
  });

  it('ignores a resting gamepad stick and reaches full lock before its edge', () => {
    expect(inputFromGamepad(pad(0.12)).steer).toBe(0);
    expect(inputFromGamepad(pad(0.96)).steer).toBe(1);
    expect(inputFromGamepad(pad(-0.96)).steer).toBe(-1);
    const gentle = inputFromGamepad(pad(0.5)).steer;
    expect(gentle).toBeGreaterThan(0.2);
    expect(gentle).toBeLessThan(0.5);
  });

  it('reads triggers as analogue pedals and the d-pad as steering', () => {
    const driven = inputFromGamepad(pad(0, { [PAD.rightTrigger]: 0.6, [PAD.left]: 1, [PAD.a]: 1 }));
    expect(driven).toMatchObject({ throttle: 0.6, brake: 0, steer: -1, drift: true, turbo: false });
  });

  it('survives a gamepad with fewer buttons than the standard', () => {
    expect(inputFromGamepad({ axes: [], buttons: [] })).toEqual(IDLE_INPUT);
  });

  it('lets keyboard and gamepad drive together', () => {
    const merged = mergeInputs({ ...IDLE_INPUT, throttle: 1 }, { ...IDLE_INPUT, steer: -0.7, turbo: true });
    expect(merged).toEqual({ ...IDLE_INPUT, throttle: 1, steer: -0.7, turbo: true });
  });
});
