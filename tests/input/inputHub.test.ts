import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PAD } from '../../src/input/controls';
import { InputHub } from '../../src/input/InputHub';
import { IDLE_INPUT } from '../../src/sim/race';
import { DECK_ID, type FakePad, fakePad, rawDeck } from '../support/fakePads';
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

  it.each(['KeyW', 'KeyA', 'KeyR', 'Space'])('leaves %s to the text being written', (code) => {
    const name = page.document.createElement('input');
    name.setAttribute('type', 'text');
    const press = Object.assign(new Event('keydown', { cancelable: true }), { code, key: code });
    Object.defineProperty(press, 'target', { value: name });
    page.window.dispatchEvent(press);
    expect(hub.drivingInput()).toEqual(IDLE_INPUT);
    expect(press.defaultPrevented).toBe(false);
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

  function plug(...pads: FakePad[]): void {
    page.gamepads = pads;
  }

  const finger = (type: 'pointerdown' | 'pointerup', pointerId = 1): void =>
    send(page.window, type, { pointerType: 'touch', pointerId });

  it('listens to the last gamepad used and not to the one that is only held', () => {
    const [first, second] = [fakePad(), fakePad({ index: 1 })];
    plug(first, second);
    first.hold(PAD.rightTrigger);
    expect(hub.drivingInput()).toMatchObject({ throttle: 1, brake: 0 });
    second.hold(PAD.leftTrigger);
    expect(hub.drivingInput()).toMatchObject({ throttle: 0, brake: 1 });
    expect(hub.drivingInput()).toMatchObject({ throttle: 0, brake: 1 });
    first.hold(PAD.x);
    expect(hub.drivingInput()).toMatchObject({ throttle: 1, brake: 0, turbo: true });
  });

  it('stops when the gamepad in use goes, even with another at hand, and not when the other one goes', () => {
    const lost = vi.fn();
    hub.onGamepadLost = lost;
    const [used, spare] = [fakePad(), fakePad({ index: 1 })];
    plug(used, spare);
    used.hold(PAD.a);
    hub.drivingInput();
    plug(used);
    send(page.window, 'gamepaddisconnected', { gamepad: spare });
    expect(lost).not.toHaveBeenCalled();
    plug(used, spare);
    send(page.window, 'gamepaddisconnected', { gamepad: used });
    expect(lost).toHaveBeenCalledOnce();
  });

  it.each([
    ['the brake alone', PAD.leftTrigger],
    ['the turbo alone', PAD.x],
    ['the way back alone', PAD.y],
    ['a menu button', PAD.up],
  ])('changes to the gamepad with %s', (_, button) => {
    const devices = vi.fn();
    hub.onDevice = devices;
    finger('pointerdown');
    finger('pointerup');
    const pad = fakePad();
    plug(pad);
    pad.hold(button);
    hub.menuCommands();
    expect(devices.mock.calls).toEqual([['touch'], ['gamepad']]);
  });

  it('stops accelerating alone after a touch when the hands go back to the gamepad they never let go', () => {
    const pad = fakePad();
    plug(pad);
    pad.hold(PAD.leftShoulder);
    hub.drivingInput();
    finger('pointerdown');
    expect(hub.drivingInput().throttle).toBe(1);
    finger('pointerup');
    expect(hub.drivingInput()).toMatchObject({ throttle: 0, turbo: true });
    expect(hub.touching).toBe(false);
  });

  it('does not accelerate alone when the player has pedals', () => {
    hub.use('touch');
    expect(hub.drivingInput().throttle).toBe(1);
    hub.selfDriven = false;
    expect(hub.drivingInput().throttle).toBe(0);
  });

  it('never moves the car with a gamepad that nobody has set up', () => {
    const deck = rawDeck();
    plug(deck);
    for (let button = 0; button < deck.buttons.length; button++) deck.hold(button);
    deck.axes.fill(1);
    expect(hub.drivingInput()).toEqual(IDLE_INPUT);
    expect(hub.menuCommands()).toEqual([]);
    expect(hub.gamepads.stranger?.id).toBe(DECK_ID);
  });

  it('drives with a gamepad that has been set up, and not before its triggers speak', () => {
    hub.gamepads.bindingsFor = (id) => (id === DECK_ID ? { accelerate: { kind: 'axis', index: 8, rest: -1, far: 1 } } : null);
    const deck = rawDeck();
    plug(deck);
    expect(hub.drivingInput()).toEqual(IDLE_INPUT);
    deck.axes[8] = 1;
    expect(hub.drivingInput().throttle).toBe(1);
    deck.axes[8] = 0;
    expect(hub.drivingInput().throttle).toBeCloseTo(0.526, 2);
    expect(hub.gamepads.stranger).toBeNull();
  });

  it('greets a new gamepad with its first fresh press only', () => {
    const greet = vi.fn();
    hub.gamepads.onStrangerPress = greet;
    const deck = rawDeck();
    deck.hold(3);
    plug(deck);
    hub.menuCommands();
    expect(greet).not.toHaveBeenCalled();
    deck.hold(4);
    hub.menuCommands();
    hub.menuCommands();
    expect(greet).toHaveBeenCalledOnce();
  });

  it('offers the last unknown gamepad that was pressed', () => {
    const pads = [rawDeck(0), rawDeck(1)];
    const greeted = vi.fn(() => hub.gamepads.stranger?.index);
    hub.gamepads.onStrangerPress = greeted;
    page.gamepads = pads;
    hub.menuCommands();
    expect(hub.gamepads.stranger?.index).toBe(0);
    for (const index of [1, 0]) {
      pads[index].hold(3);
      hub.menuCommands();
      pads[index].hold(3, false);
      hub.menuCommands();
      expect(hub.gamepads.stranger?.index).toBe(index);
    }
    expect(greeted.mock.results.map(({ value }) => value)).toEqual([1, 0]);
    page.gamepads = [null, pads[1]];
    hub.menuCommands();
    expect(hub.gamepads.stranger?.index).toBe(1);
  });

  it('goes on offering the gamepad whose set up was left halfway', () => {
    const pads = [rawDeck(0), rawDeck(1)];
    page.gamepads = pads;
    hub.menuCommands();
    pads[1].hold(3);
    hub.menuCommands();
    hub.gamepads.settingUp = 1;
    hub.menuCommands();
    hub.gamepads.settingUp = null;
    hub.menuCommands();
    expect(hub.gamepads.stranger?.index).toBe(1);
  });

  it('gives no menu order from the gamepad being set up', () => {
    const pads = [fakePad({ index: 0 }), fakePad({ index: 1 })];
    page.gamepads = pads;
    hub.menuCommands();
    hub.gamepads.settingUp = 1;
    pads[1].hold(PAD.a);
    expect(hub.menuCommands()).toEqual([]);
    pads[0].hold(PAD.a);
    expect(hub.menuCommands()).toEqual(['accept']);
  });

  it.each(['pointerup', 'pointercancel'])('goes back to a held gamepad once the finger ends with %s', (end) => {
    plugGamepad([PAD.rightTrigger]);
    hub.drivingInput();
    send(page.window, 'pointerdown', { pointerId: 4, pointerType: 'touch' });
    hub.drivingInput();
    expect(hub.touching).toBe(true);
    send(page.window, end, { pointerId: 4, pointerType: 'touch' });
    hub.drivingInput();
    expect(hub.touching).toBe(false);
  });

  it('survives a browser that keeps its gamepads to itself', () => {
    vi.stubGlobal('navigator', {
      getGamepads: () => {
        throw new Error('denied');
      },
    });
    expect(hub.drivingInput()).toEqual(IDLE_INPUT);
  });
});
