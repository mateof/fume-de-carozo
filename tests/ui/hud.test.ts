import { beforeEach, describe, expect, it } from 'vitest';
import { Hud, type HudReading } from '../../src/ui/Hud';
import type { Minimap } from '../../src/ui/Minimap';
import { FakeElement, installFakePage } from '../support/fakeDom';

const reading: HudReading = {
  position: 6,
  field: 8,
  lap: 1,
  laps: 3,
  time: 0,
  bestLap: null,
  speed: 0,
  turbo: 0.5,
  turboActive: false,
  turboReady: true,
  wrongWay: false,
};

describe('Hud', () => {
  beforeEach(() => void installFakePage());

  it('fills the place of the best lap with an empty time as wide as a real one', () => {
    const hud = new Hud({ canvas: new FakeElement('canvas') } as unknown as Minimap);
    const best = (): string =>
      (hud.root as unknown as FakeElement).children
        .flatMap((node) => node.children)
        .find((node) => node.classes.has('hud-best'))?.textContent ?? '';
    hud.update(reading, 0.1);
    expect(best()).toBe('-:--.--');
    hud.update({ ...reading, bestLap: 32.5 }, 0.1);
    expect(best()).toHaveLength('-:--.--'.length);
  });
});
