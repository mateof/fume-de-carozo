import { beforeEach, describe, expect, it } from 'vitest';
import { InputHub } from '../../src/input/InputHub';
import { TouchPad } from '../../src/ui/TouchPad';
import { FakeElement, type FakePage, installFakePage, send } from '../support/fakeDom';

let page: FakePage;
let hub: InputHub;
let root: FakeElement;

function place(name: string, left: number): void {
  const find = (node: FakeElement): FakeElement | undefined =>
    node.classes.has(name) ? node : node.children.map(find).find((found) => found !== undefined);
  const node = find(root);
  if (!node) throw new Error(`The pad has no ${name}`);
  node.box = { left, top: 0, right: left + 80, bottom: 80, width: 80, height: 80 };
}

const touch = (target: EventTarget, type: string, clientX: number, clientY = 40, pointerId = 1): void =>
  send(target, type, { clientX, clientY, pointerId, pointerType: 'touch' });

describe('TouchPad', () => {
  beforeEach(() => {
    page = installFakePage();
    hub = new InputHub();
    root = new TouchPad(hub).root as unknown as FakeElement;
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
});
