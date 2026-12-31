import { describe, expect, it } from 'vitest';
import { type Bindings, commandsFromBindings, inputFromBindings, parseBindings } from '../../src/input/bindings';
import { IDLE_INPUT } from '../../src/sim/race';
import { fakePad } from '../support/fakePads';

const AWAKE = new Set<number>();
const trigger: Bindings = { accelerate: { kind: 'axis', index: 2, rest: -1, far: 1 } };

describe('bindings', () => {
  it('drives with analogue pedals and a stick', () => {
    const bindings: Bindings = {
      ...trigger,
      left: { kind: 'axis', index: 0, rest: 0, far: -1 },
      right: { kind: 'axis', index: 0, rest: 0, far: 1 },
      turbo: { kind: 'button', index: 3 },
    };
    const pad = fakePad({ axes: [-0.5, 0, 0] });
    pad.hold(3);
    const input = inputFromBindings(bindings, pad, AWAKE);
    expect(input.throttle).toBeCloseTo(0.526, 2);
    expect(input.steer).toBeLessThan(-0.2);
    expect(input.steer).toBeGreaterThan(-0.6);
    expect(input).toMatchObject({ brake: 0, turbo: true, drift: false });
  });

  it('does not press a trigger that has not spoken yet, nor one that is not there', () => {
    const pad = fakePad({ axes: [0, 0, 0] });
    expect(inputFromBindings(trigger, pad, new Set([2]))).toEqual(IDLE_INPUT);
    expect(inputFromBindings(trigger, pad, AWAKE).throttle).toBeGreaterThan(0.4);
    expect(inputFromBindings(trigger, fakePad({ axes: [] }), AWAKE)).toEqual(IDLE_INPUT);
  });

  it.each<[string, Bindings, (pad: ReturnType<typeof fakePad>) => void]>([
    [
      'the stick',
      { left: { kind: 'axis', index: 0, rest: 0, far: -1 }, right: { kind: 'axis', index: 0, rest: 0, far: 1 } },
      (pad) => (pad.axes[1] = -1),
    ],
    [
      'the packed d-pad',
      { left: { kind: 'hat', index: 3, at: 5 / 7 }, right: { kind: 'hat', index: 3, at: -3 / 7 } },
      (pad) => (pad.axes[3] = -1),
    ],
    [
      'the d-pad buttons',
      { left: { kind: 'button', index: 14 }, right: { kind: 'button', index: 15 } },
      (pad) => pad.hold(12),
    ],
  ])('works out how to go up in the menus from %s', (_, bindings, pressUp) => {
    const pad = fakePad({ axes: [0, 0, 0, 9 / 7] });
    expect(commandsFromBindings(bindings, pad, AWAKE)).toEqual([]);
    pressUp(pad);
    expect(commandsFromBindings(bindings, pad, AWAKE)).toEqual(['up']);
  });

  it('goes both up and right with the corner of a packed d-pad', () => {
    const bindings: Bindings = { left: { kind: 'hat', index: 0, at: 5 / 7 }, right: { kind: 'hat', index: 0, at: -3 / 7 } };
    expect(commandsFromBindings(bindings, fakePad({ axes: [-5 / 7] }), AWAKE)).toEqual(['up', 'right']);
  });

  it('does not guess up from a button that already has a job', () => {
    const pad = fakePad();
    pad.hold(12);
    const bindings: Bindings = {
      left: { kind: 'button', index: 14 },
      right: { kind: 'button', index: 15 },
      turbo: { kind: 'button', index: 12 },
    };
    expect(commandsFromBindings(bindings, pad, AWAKE)).toEqual([]);
  });

  it.each([
    null,
    7,
    { accelerate: 'RT' },
    { accelerate: { kind: 'button', index: -1 } },
    { accelerate: { kind: 'button', index: 1.5 } },
    { accelerate: { kind: 'axis', index: 0, rest: 0, far: 0 } },
    { accelerate: { kind: 'axis', index: 0, rest: null, far: 1 } },
    { accelerate: { kind: 'hat', index: 0, at: 4 } },
    { accelerate: { kind: 'wheel', index: 0 } },
  ])('drops a broken saved control: %j', (saved) => {
    expect(parseBindings(saved)).toEqual({});
  });

  it('keeps the good ones as they were', () => {
    const good: Bindings = { ...trigger, left: { kind: 'hat', index: 9, at: 5 / 7 }, back: { kind: 'button', index: 1 } };
    expect(parseBindings(JSON.parse(JSON.stringify({ ...good, brake: 3, fly: good.back })))).toEqual(good);
  });
});
