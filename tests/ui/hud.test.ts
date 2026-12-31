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

  const findIn = (node: FakeElement, name: string): FakeElement | undefined =>
    node.classes.has(name) ? node : node.children.map((child) => findIn(child, name)).find(Boolean);
  const build = (): { hud: Hud; part: (name: string) => FakeElement } => {
    const hud = new Hud({ canvas: new FakeElement('canvas') } as unknown as Minimap);
    const part = (name: string): FakeElement => {
      const found = findIn(hud.root as unknown as FakeElement, name);
      if (!found) throw new Error(`The hud has no ${name}`);
      return found;
    };
    return { hud, part };
  };

  it('marks on the cob the turbo that the shortcut needs and says when there is enough', () => {
    const { hud, part } = build();
    hud.markShortcutTurbo(0.6);
    expect(part('cob-mark').styles.get('--at')).toBe('60%');
    hud.update({ ...reading, turbo: 0.55 }, 0.1);
    expect(part('cob-mark').classes.has('reached')).toBe(false);
    hud.update({ ...reading, turbo: 0.61 }, 0.1);
    expect(part('cob-mark').classes.has('reached')).toBe(true);
  });

  it('shows the gust only while there is one, and tells the notice from the blow', () => {
    const { hud, part } = build();
    expect(part('hud-gust').hidden).toBe(true);
    hud.showGust({ angle: 1, strength: 0.5, blowing: false });
    expect([part('hud-gust').hidden, part('hud-gust').dataset.state]).toEqual([false, 'coming']);
    hud.showGust({ angle: 1, strength: 1, blowing: true });
    expect(part('hud-gust').dataset.state).toBe('blowing');
    hud.showGust(null);
    expect(part('hud-gust').hidden).toBe(true);
  });
});
