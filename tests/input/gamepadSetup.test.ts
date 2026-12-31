import { beforeEach, describe, expect, it } from 'vitest';
import { inputFromBindings, levelOf, PAD_ACTIONS } from '../../src/input/bindings';
import { GamepadSetup } from '../../src/input/GamepadSetup';
import { type FakePad, fakePad, rawDeck } from '../support/fakePads';

const FRAME = 1 / 60;
const AWAKE = new Set<number>();
let pad: FakePad;
let setup: GamepadSetup;
let everyFrame: (frame: number) => void;

function wait(seconds: number): void {
  for (let frame = 0; frame < Math.round(seconds * 60); frame++) {
    everyFrame(frame);
    setup.update(pad, FRAME);
  }
}

function start(connected: FakePad): void {
  pad = connected;
  setup = new GamepadSetup();
  wait(0.5);
}

function slide(axis: number, ...stops: number[]): void {
  for (const stop of stops) {
    const from = pad.axes[axis];
    for (let step = 1; step <= 8; step++) {
      pad.axes[axis] = from + ((stop - from) * step) / 8;
      wait(FRAME);
    }
    wait(0.3);
  }
}

function gentle(from: number, to: number): number[] {
  return Array.from({ length: 150 }, (_, step) => from + ((to - from) * (step + 1)) / 150);
}

function tap(button: number): void {
  pad.hold(button);
  wait(0.1);
  pad.hold(button, false);
  wait(0.1);
}

describe('GamepadSetup', () => {
  beforeEach(() => {
    everyFrame = () => {};
  });

  it.each([
    ['at -1', -1, 1],
    ['at 1', 1, -1],
    ['at 0', 0, 1],
  ])('takes a trigger that is an axis resting %s', (_, rest, pressed) => {
    start(fakePad({ mapping: '', axes: [0, 0, rest] }));
    slide(2, pressed);
    expect(setup.action).toBe('accelerate');
    slide(2, rest);
    expect(setup.action).toBe('brake');
    expect(setup.bindings.accelerate).toEqual({ kind: 'axis', index: 2, rest, far: pressed });
  });

  it.each([
    ['-1', -1, 1],
    ['1', 1, -1],
  ])('finds the true rest at %s of a trigger that reads 0 until its first touch', (_, rest, pressed) => {
    start(fakePad({ mapping: '', axes: [0, 0, 0] }));
    pad.axes[2] = rest * 0.97;
    wait(FRAME);
    slide(2, pressed);
    expect(setup.action).toBe('accelerate');
    slide(2, rest);
    expect(setup.bindings.accelerate).toEqual({ kind: 'axis', index: 2, rest, far: pressed });
  });

  it('does not take a trigger that only woke up for a pulled one', () => {
    start(fakePad({ mapping: '', axes: [0, 0, 0] }));
    pad.axes[2] = -1;
    wait(2);
    expect(setup.action).toBe('accelerate');
    expect(setup.holding).toBe(false);
    slide(2, 1, -1);
    expect(setup.bindings.accelerate).toEqual({ kind: 'axis', index: 2, rest: -1, far: 1 });
  });

  describe.each([2, 3])('with a control held for %d seconds', (held) => {
    const move = (...values: number[]): void => {
      for (const value of values) {
        pad.axes[2] = value;
        wait(FRAME);
      }
    };

    it.each([
      ['a d-pad made of an axis, to one side', [-1], [0], 0, -1],
      ['a d-pad made of an axis, to the other side', [1], [0], 0, 1],
      ['a trigger from 0 to 1', [0.2, 0.5, 0.8, 1], [0.8, 0.5, 0.2, 0], 0, 1],
      ['a stick that had not spoken', [-0.3, -0.7, -1], [-0.6, -0.2, 0.02], 0, -1],
      ['a stick flicked in one frame', [0.9, 1], [0.4, 0.03], 0, 1],
      ['a sleeping trigger that rests at -1', [-0.97, -0.4, 0.3, 1], [0.3, -0.4, -1], -1, 1],
      ['a sleeping trigger pulled fast', [-0.5, 0.4, 1], [0.2, -0.6, -1], -1, 1],
      ['a sleeping trigger pulled slowly', gentle(-0.97, 1), gentle(1, -1), -1, 1],
      ['a sleeping trigger that rests at 1', [0.97, 0.4, -0.3, -1], [-0.3, 0.4, 1], 1, -1],
    ])('learns the rest of %s', (_, going, back, rest, far) => {
      start(fakePad({ mapping: '', axes: [0, 0, 0] }));
      move(...going);
      wait(held);
      expect(setup.action).toBe('accelerate');
      move(...back);
      wait(1);
      expect(setup.action).toBe('brake');
      expect(setup.holding).toBe(false);
      expect(setup.bindings.accelerate).toEqual({ kind: 'axis', index: 2, rest, far });
      expect(levelOf(setup.bindings.accelerate, pad, AWAKE)).toBeLessThan(0.05);
    });

    it('does not count it for the next step when it was skipped meanwhile', () => {
      start(fakePad({ mapping: '', axes: [0, 0, 0] }));
      move(-1);
      wait(held);
      setup.skip();
      move(0);
      wait(1);
      expect(setup.action).toBe('brake');
      expect(setup.bindings).toEqual({});
      move(-1);
      wait(0.2);
      move(0);
      wait(0.5);
      expect(setup.bindings.brake).toEqual({ kind: 'axis', index: 2, rest: 0, far: -1 });
    });
  });

  it.each([
    ['trembled', [[1, 2], [0.3, 0.1], [1, 0.3]]],
    ['went to the other side', [[1, 0.1], [-1, 0.1], [1, 0.3]]],
  ])('mends the rest of an axis that %s when it comes back to 0 and stays there', (_, moves) => {
    start(fakePad({ mapping: '', axes: [0, 0, 0] }));
    for (const [value, seconds] of moves) {
      pad.axes[2] = value;
      wait(seconds);
    }
    expect(setup.action).toBe('brake');
    pad.axes[2] = 0;
    wait(2);
    expect(setup.action).toBe('brake');
    expect(setup.holding).toBe(false);
    expect(setup.bindings.accelerate).toEqual({ kind: 'axis', index: 2, rest: 0, far: 1 });
  });

  it.each([
    ['at -1, pulled at once', -1, [-0.97, -0.3, 0.4, 1, 0.4, -0.3, -1]],
    ['at -1, pulled after waking up', -1, [-1, -1, -0.3, 0.4, 1, 0.4, -0.3, -1]],
    ['at -1, pulled in one frame', -1, [-1, 1, -1]],
    ['at 1', 1, [0.97, 0.3, -0.4, -1, -0.4, 0.3, 1]],
  ])('keeps the learnt rest of a trigger %s when it is later left halfway', (_, rest, path) => {
    start(fakePad({ mapping: '', axes: [0, 0, 0] }));
    path.forEach((value, step) => {
      pad.axes[2] = value;
      wait(step === 0 && path[1] === value ? 2 : 0.05);
    });
    wait(0.5);
    const learnt = { kind: 'axis', index: 2, rest, far: -rest };
    expect(setup.action).toBe('brake');
    slide(2, rest * 0.5, 0.05);
    wait(2);
    slide(2, rest);
    expect(setup.bindings.accelerate).toEqual(learnt);
    expect(levelOf(setup.bindings.accelerate, pad, AWAKE)).toBe(0);
  });

  it('lets a trigger that only woke up cross 0 slowly without changing its rest', () => {
    start(fakePad({ mapping: '', axes: [0, 0, 0] }));
    pad.axes[2] = -1;
    wait(2);
    for (let level = -1; level <= 1; level += 0.02) {
      pad.axes[2] = level;
      wait(FRAME);
    }
    wait(3);
    expect(setup.action).toBe('accelerate');
    slide(2, -1);
    expect(setup.bindings.accelerate).toEqual({ kind: 'axis', index: 2, rest: -1, far: 1 });
  });

  it('prefers the analogue axis when a trigger also clicks a button', () => {
    start(rawDeck());
    slide(8, 1);
    pad.hold(10);
    wait(0.1);
    pad.hold(10, false);
    slide(8, 0);
    expect(setup.bindings.accelerate).toEqual({ kind: 'axis', index: 8, rest: 0, far: 1 });
  });

  it('prefers the button for everything that is not a pedal', () => {
    start(rawDeck());
    for (let step = 0; step < 4; step++) setup.skip();
    pad.hold(9);
    slide(9, 1);
    pad.hold(9, false);
    slide(9, 0);
    expect(setup.bindings.drift).toEqual({ kind: 'button', index: 9 });
  });

  it('takes a d-pad made of plain axes', () => {
    start(fakePad({ mapping: '', axes: [0, 0, 0, 0, 0, 0, 0, 0] }));
    setup.skip();
    setup.skip();
    for (const side of [-1, 1]) {
      pad.axes[6] = side;
      wait(0.2);
      pad.axes[6] = 0;
      wait(0.2);
    }
    expect(setup.action).toBe('drift');
    pad.axes[6] = -1;
    expect(inputFromBindings(setup.bindings, pad, AWAKE).steer).toBe(-1);
    pad.axes[6] = 1;
    expect(inputFromBindings(setup.bindings, pad, AWAKE).steer).toBe(1);
    pad.axes[6] = 0;
    expect(inputFromBindings(setup.bindings, pad, AWAKE).steer).toBe(0);
  });

  it.each([
    ['known', 9 / 7],
    ['unknown until the first press', 0],
  ])('takes a d-pad packed in one axis whose rest is %s', (_, rest) => {
    start(fakePad({ mapping: '', axes: [0, 0, 0, 0, 0, 0, 0, 0, 0, rest] }));
    setup.skip();
    setup.skip();
    for (const at of [5 / 7, -3 / 7]) {
      pad.axes[9] = at;
      wait(0.2);
      pad.axes[9] = 9 / 7;
      wait(0.2);
    }
    expect(setup.action).toBe('drift');
    const steerAt = (value: number): number => {
      pad.axes[9] = value;
      return inputFromBindings(setup.bindings, pad, AWAKE).steer;
    };
    expect([5 / 7, 3 / 7, 1].map(steerAt)).toEqual([-1, -1, -1]);
    expect([-3 / 7, -5 / 7, -1 / 7].map(steerAt)).toEqual([1, 1, 1]);
    expect([-1, 1 / 7, 9 / 7].map(steerAt)).toEqual([0, 0, 0]);
  });

  it('is not fooled by trembling axes nor by a button that never comes up', () => {
    const noisy = fakePad({ mapping: '', axes: [0.02, 0.4, 0] });
    noisy.hold(3);
    everyFrame = (frame) => {
      pad.axes[0] = Math.sin(frame) * 0.07;
      pad.axes[1] = 0.4 + Math.sin(frame * 1.7) * 0.2;
    };
    start(noisy);
    wait(4);
    expect(setup.ready).toBe(true);
    expect(setup.holding).toBe(false);
    expect(setup.action).toBe('accelerate');
    tap(7);
    expect(setup.bindings.accelerate).toEqual({ kind: 'button', index: 7 });
  });

  it('waits for the button that opened it to come up', () => {
    const held = fakePad({ mapping: '' });
    held.hold(5);
    start(held);
    pad.hold(5, false);
    wait(1);
    expect(setup.action).toBe('accelerate');
    tap(5);
    expect(setup.bindings.accelerate).toEqual({ kind: 'button', index: 5 });
  });

  it('waits for a trigger that was pulled when it opened to go back', () => {
    pad = fakePad({ mapping: '', axes: [0, 0, 1] });
    setup = new GamepadSetup();
    wait(0.3);
    slide(2, -1);
    wait(0.5);
    expect(setup.holding).toBe(false);
    slide(2, 1, -1);
    expect(setup.bindings.accelerate).toEqual({ kind: 'axis', index: 2, rest: -1, far: 1 });
  });

  it('leaves out the skipped steps', () => {
    start(fakePad({ mapping: '' }));
    tap(7);
    setup.skip();
    expect(setup.action).toBe('left');
    expect(setup.bindings).toEqual({ accelerate: { kind: 'button', index: 7 } });
    while (setup.action) setup.skip();
    expect(setup.progress).toBe(PAD_ACTIONS.length);
    expect(levelOf(setup.bindings.brake, pad, AWAKE)).toBe(0);
  });

  it('goes back one step and asks for it again', () => {
    start(fakePad({ mapping: '' }));
    tap(7);
    setup.repeat();
    expect(setup.action).toBe('accelerate');
    expect(setup.bindings.accelerate).toBeUndefined();
    wait(0.5);
    tap(6);
    expect(setup.bindings.accelerate).toEqual({ kind: 'button', index: 6 });
  });

  it('does not let one control do two driving jobs, but lets it also accept in the menus', () => {
    start(fakePad({ mapping: '' }));
    tap(7);
    tap(7);
    expect(setup.action).toBe('brake');
    expect(setup.conflict).toBe('accelerate');
    tap(6);
    expect(setup.conflict).toBeNull();
    while (setup.action !== 'accept') setup.skip();
    tap(7);
    expect(setup.bindings.accept).toEqual({ kind: 'button', index: 7 });
    tap(7);
    expect(setup.conflict).toBe('accept');
  });

  it('shows how hard the control is pressed', () => {
    start(fakePad({ mapping: '', axes: [0, 0, -1] }));
    expect(setup.strength).toBe(0);
    pad.axes[2] = 0;
    wait(FRAME);
    expect(setup.strength).toBeCloseTo(0.5);
  });
});
