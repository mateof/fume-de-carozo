import { beforeEach, describe, expect, it } from 'vitest';
import { InputHub } from '../../src/input/InputHub';
import { TouchPad } from '../../src/ui/TouchPad';
import { FakeElement, type FakePage, installFakePage, send } from '../support/fakeDom';

let page: FakePage;
let hub: InputHub;
let root: FakeElement;
let pad: TouchPad;

function part(name: string): FakeElement {
  const find = (node: FakeElement): FakeElement | undefined =>
    node.classes.has(name) ? node : node.children.map(find).find((found) => found !== undefined);
  const node = find(root);
  if (!node) throw new Error(`The pad has no ${name}`);
  return node;
}

function place(name: string, left: number, size = 80): void {
  const node = part(name);
  node.box = { left, top: 0, right: left + size, bottom: size, width: size, height: size };
}

const touch = (target: EventTarget, type: string, clientX: number, clientY = 40, pointerId = 1): void =>
  send(target, type, { clientX, clientY, pointerId, pointerType: 'touch' });

describe('TouchPad', () => {
  beforeEach(() => {
    page = installFakePage();
    hub = new InputHub();
    pad = new TouchPad(hub);
    root = pad.root as unknown as FakeElement;
    ['pad-left', 'pad-right', 'pad-brake', 'pad-rescue', 'pad-turbo', 'pad-drift'].forEach((name, index) =>
      place(name, index * 100),
    );
  });

  it('lets go when the finger slides off the buttons and takes hold again when it comes back', () => {
    touch(root, 'pointerdown', 540);
    expect(hub.drivingInput().drift).toBe(true);
    touch(page.window, 'pointermove', 540, 400);
    expect(hub.drivingInput().drift).toBe(false);
    touch(page.window, 'pointermove', 540);
    expect(hub.drivingInput().drift).toBe(true);
    touch(page.window, 'pointerup', 540);
    expect(hub.drivingInput().drift).toBe(false);
  });

  it('lets go when the system takes the finger away', () => {
    touch(root, 'pointerdown', 540);
    touch(page.window, 'pointercancel', 540);
    expect(hub.drivingInput().drift).toBe(false);
    touch(page.window, 'pointermove', 540);
    expect(hub.drivingInput().drift).toBe(false);
  });

  it('changes sides without lifting the finger, whatever the other hand holds', () => {
    touch(root, 'pointerdown', 40);
    touch(root, 'pointerdown', 440, 40, 2);
    touch(page.window, 'pointermove', 140);
    expect(hub.drivingInput()).toMatchObject({ steer: 1, turbo: true });
  });

  it('ignores a finger that did not start on a button', () => {
    touch(page.window, 'pointermove', 540);
    expect(hub.drivingInput().drift).toBe(false);
  });

  describe('with a stick', () => {
    beforeEach(() => {
      pad.arrange('stick', 'auto');
      place('stick-zone', 1000, 200);
    });

    it('starts wherever the thumb rests, ignores its trembling and follows its lean', () => {
      touch(root, 'pointerdown', 1100, 100);
      expect(hub.drivingInput().steer).toBe(0);
      touch(page.window, 'pointermove', 1106, 100);
      expect(hub.drivingInput().steer).toBe(0);
      touch(page.window, 'pointermove', 1126, 160);
      const gentle = hub.drivingInput().steer;
      expect(gentle).toBeGreaterThan(0.2);
      expect(gentle).toBeLessThan(0.7);
      touch(page.window, 'pointermove', 1152, 100);
      expect(hub.drivingInput().steer).toBe(1);
      touch(page.window, 'pointerup', 1152, 100);
      expect(hub.drivingInput().steer).toBe(0);
    });

    it('turns back at once after leaning far beyond its edge', () => {
      touch(root, 'pointerdown', 1100, 100);
      touch(page.window, 'pointermove', 1400, 100);
      touch(page.window, 'pointermove', 1300, 100);
      expect(hub.drivingInput().steer).toBeLessThan(-0.9);
    });

    it('steers with one thumb while the other drifts', () => {
      touch(root, 'pointerdown', 1100, 100);
      touch(page.window, 'pointermove', 1048, 100);
      touch(root, 'pointerdown', 540, 40, 2);
      expect(hub.drivingInput()).toMatchObject({ steer: -1, drift: true });
      touch(page.window, 'pointerup', 540, 40, 2);
      expect(hub.drivingInput()).toMatchObject({ steer: -1, drift: false });
    });

    it('reads the lean along the turned screen', () => {
      pad.fit(true, false);
      touch(root, 'pointerdown', 1100, 100);
      touch(page.window, 'pointermove', 1160, 100);
      expect(hub.drivingInput().steer).toBe(0);
      touch(page.window, 'pointermove', 1100, 152);
      expect(hub.drivingInput().steer).toBe(1);
      touch(page.window, 'pointermove', 1100, 48);
      expect(hub.drivingInput().steer).toBe(-1);
    });

    it.each(['pointerup', 'pointercancel'])('goes back upright to its place after %s', (end) => {
      const base = part('stick-base');
      touch(root, 'pointerdown', 1100, 100);
      touch(page.window, 'pointermove', 1140, 110);
      expect(base.styles.get('--lean')).toBe('40.0px');
      expect(part('stick-zone').classes.has('held')).toBe(true);
      touch(page.window, end, 1140, 110);
      expect([...base.styles.keys()]).toEqual([]);
      expect(part('stick-zone').classes.has('held')).toBe(false);
      expect(hub.drivingInput().steer).toBe(0);
    });

    it.each([
      ['the drawing turns', true, false],
      ['the phone turns', false, true],
    ])('lets go of everything when %s, until the fingers come back', (_, turned, upright) => {
      pad.fit(false, false);
      touch(root, 'pointerdown', 1100, 100);
      touch(root, 'pointerdown', 540, 40, 2);
      touch(page.window, 'pointermove', 1152, 100);
      pad.fit(false, false);
      expect(hub.drivingInput()).toMatchObject({ steer: 1, drift: true });
      pad.fit(turned, upright);
      expect(hub.drivingInput()).toMatchObject({ steer: 0, drift: false });
      touch(page.window, 'pointermove', 1100, 160);
      touch(page.window, 'pointermove', 540, 41, 2);
      expect(hub.drivingInput()).toMatchObject({ steer: 0, drift: false });
      touch(page.window, 'pointerup', 1100, 160);
      touch(root, 'pointerdown', 1100, 100);
      touch(page.window, 'pointermove', turned ? 1100 : 1152, turned ? 152 : 100);
      expect(hub.drivingInput().steer).toBe(1);
    });

    it('lets go when it is hidden', () => {
      touch(root, 'pointerdown', 1100, 100);
      touch(page.window, 'pointermove', 1152, 100);
      pad.show(false);
      expect(hub.drivingInput().steer).toBe(0);
    });

    it('has no arrows', () => {
      touch(root, 'pointerdown', 40);
      expect(hub.drivingInput().steer).toBe(0);
    });
  });

  describe('with pedals', () => {
    beforeEach(() => {
      pad.arrange('arrows', 'pedals');
      hub.selfDriven = false;
      place('pad-accelerate', 600);
    });

    it('accelerates only while the gas is pressed', () => {
      touch(root, 'pointerdown', 640);
      expect(hub.drivingInput().throttle).toBe(1);
      touch(page.window, 'pointerup', 640);
      expect(hub.drivingInput().throttle).toBe(0);
    });

    it('keeps the gas when the thumb slides from it to drift or turbo, and not to the brake', () => {
      touch(root, 'pointerdown', 640);
      touch(page.window, 'pointermove', 540);
      expect(hub.drivingInput()).toMatchObject({ throttle: 1, drift: true });
      touch(page.window, 'pointermove', 440);
      expect(hub.drivingInput()).toMatchObject({ throttle: 1, drift: false, turbo: true });
      touch(page.window, 'pointermove', 240);
      expect(hub.drivingInput()).toMatchObject({ throttle: 0, brake: 1 });
      touch(page.window, 'pointermove', 540);
      expect(hub.drivingInput()).toMatchObject({ throttle: 0, drift: true });
    });

    it('does not accelerate when drift is pressed on its own', () => {
      touch(root, 'pointerdown', 540);
      expect(hub.drivingInput()).toMatchObject({ throttle: 0, drift: true });
    });
  });

  it('has no gas pedal while the car accelerates alone', () => {
    place('pad-accelerate', 600);
    touch(root, 'pointerdown', 640);
    expect(hub.drivingInput().throttle).toBe(1);
    hub.selfDriven = false;
    expect(hub.drivingInput().throttle).toBe(0);
  });

  it('takes a mouse on the pad for a finger', () => {
    send(root, 'pointerdown', { clientX: 540, clientY: 40, pointerId: 1, pointerType: 'mouse' });
    expect(hub.touching).toBe(true);
  });
});
