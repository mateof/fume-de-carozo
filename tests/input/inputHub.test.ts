import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PAD } from '../../src/input/controls';
import { InputHub } from '../../src/input/InputHub';
import { IDLE_INPUT } from '../../src/sim/race';
import { type FakePage, installFakePage, send } from '../support/fakeDom';

let page: FakePage;
let hub: InputHub;

const key = (type: 'keydown' | 'keyup', code: string, details: object = {}): void =>
  send(page.window, type, { code, key: code, ...details });

function plugGamepad(held: number[]): void {
  const buttons = Array.from({ length: 17 }, (_, index) => ({
    pressed: held.includes(index),
    value: held.includes(index) ? 1 : 0,
  }));
  page.gamepads = [{ connected: true, mapping: 'standard', axes: [0, 0], buttons }];
}

describe('InputHub', () => {
  beforeEach(() => {
    page = installFakePage();
    hub = new InputHub();
    hub.driving = true;
  });

  it.each(['ctrlKey', 'altKey', 'metaKey'])('lets go of a key released while %s is held', (modifier) => {
    key('keydown', 'KeyW');
    expect(hub.drivingInput().throttle).toBe(1);
    key('keyup', 'KeyW', { [modifier]: true });
    expect(hub.drivingInput()).toEqual(IDLE_INPUT);
  });

  it('ignores browser shortcuts', () => {
    key('keydown', 'KeyR', { ctrlKey: true });
    expect(hub.drivingInput().rescue).toBe(false);
  });

  it('lets go of everything with the command key, which hides later releases', () => {
    key('keydown', 'KeyW');
    key('keydown', 'MetaLeft', { key: 'Meta', metaKey: true });
    expect(hub.drivingInput()).toEqual(IDLE_INPUT);
  });

  it('keeps accelerating with the arrow when W is released', () => {
    key('keydown', 'ArrowUp');
    key('keydown', 'KeyW');
    key('keyup', 'KeyW');
    expect(hub.drivingInput().throttle).toBe(1);
    key('keyup', 'ArrowUp');
    expect(hub.drivingInput().throttle).toBe(0);
  });

  it('says that the gamepad in use is gone and leaves nothing pressed', () => {
    const lost = vi.fn();
    hub.onGamepadLost = lost;
    plugGamepad([PAD.rightTrigger, PAD.a]);
    expect(hub.drivingInput()).toMatchObject({ throttle: 1, drift: true });
    key('keydown', 'ArrowLeft');
    hub.use('gamepad');
    page.gamepads = [null];
    send(page.window, 'gamepaddisconnected');
    expect(lost).toHaveBeenCalledOnce();
    expect(hub.drivingInput()).toEqual(IDLE_INPUT);
  });

  it('does not mind losing a gamepad that nobody is using', () => {
    const lost = vi.fn();
    hub.onGamepadLost = lost;
    send(page.window, 'gamepaddisconnected');
    expect(lost).not.toHaveBeenCalled();
  });

  it('gives each gamepad menu press once, also after plugging it again', () => {
    plugGamepad([PAD.a]);
    expect(hub.menuCommands()).toEqual(['accept']);
    expect(hub.menuCommands()).toEqual([]);
    page.gamepads = [];
    expect(hub.menuCommands()).toEqual([]);
    plugGamepad([PAD.a]);
    expect(hub.menuCommands()).toEqual(['accept']);
  });
});
