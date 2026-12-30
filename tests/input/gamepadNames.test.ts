import { describe, expect, it } from 'vitest';
import { gamepadFamily, gamepadName, labelsInUse } from '../../src/input/gamepadNames';

describe('gamepadFamily', () => {
  it.each([
    ['Xbox 360 Controller (XInput STANDARD GAMEPAD)', 'xbox'],
    ['Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', 'xbox'],
    ['045e-028e-Microsoft X-Box 360 pad', 'xbox'],
    ['DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', 'playstation'],
    ['Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)', 'playstation'],
    ['54c-5c4-Wireless Controller', 'playstation'],
    ['054c-0ce6-Sony Interactive Entertainment DualSense Wireless Controller', 'playstation'],
    ['DUALSHOCK 4 Wireless Controller Extended Gamepad', 'playstation'],
    ['PLAYSTATION(R)3 Controller', 'playstation'],
    ['Valve Software Steam Deck Controller (STANDARD GAMEPAD Vendor: 28de Product: 1205)', 'deck'],
    ['Microsoft X-Box 360 pad 0 (STANDARD GAMEPAD Vendor: 28de Product: 11ff)', 'deck'],
    ['28de-1205-Steam Deck', 'deck'],
    ['28de-1102-Steam Controller', 'xbox'],
    ['Logitech Dual Action (Vendor: 046d Product: c216)', 'xbox'],
    ['oops5', 'xbox'],
    ['', 'xbox'],
    ['----(((Vendor: Product:', 'xbox'],
    ['\u0000\uffff\ud800', 'xbox'],
    [undefined, 'xbox'],
    [null, 'xbox'],
    [{}, 'xbox'],
    [Object.create(null), 'xbox'],
  ])('reads %j as %s', (id, family) => {
    expect(gamepadFamily(id)).toBe(family);
  });
});

describe('gamepad labels', () => {
  it('names the triggers as each maker does', () => {
    expect(labelsInUse('xbox', null, 'accelerate')).toEqual([{ text: 'RT' }]);
    expect(labelsInUse('playstation', null, 'drift')).toEqual([{ shape: 'cross' }, { text: 'R1' }]);
    expect(labelsInUse('deck', null, 'brake')).toEqual([{ text: 'L2' }]);
  });

  it('says nothing about controls that were skipped, nor about second buttons that were never set', () => {
    const bindings = { drift: { kind: 'button', index: 3 } } as const;
    expect(labelsInUse('deck', bindings, 'turbo')).toEqual([]);
    expect(labelsInUse('deck', bindings, 'drift')).toEqual([{ text: 'A' }]);
  });

  it('shortens the name to what a person would say', () => {
    expect(gamepadName('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)')).toBe(
      'DualSense Wireless Controller',
    );
    expect(gamepadName('28de-1205-Steam Deck')).toBe('Steam Deck');
    expect(gamepadName('x'.repeat(300))).toHaveLength(40);
    expect(gamepadName('(')).toBe('');
  });
});
