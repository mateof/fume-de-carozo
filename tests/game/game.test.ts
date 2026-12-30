import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game } from '../../src/game/Game';
import { PAD } from '../../src/input/controls';
import type { RaceSession } from '../../src/game/RaceSession';
import { PLAYER_SLOT } from '../../src/sim/ai/field';
import { ProfileStore } from '../../src/storage/profile';
import { FakeAudioContext, installFakeAudio } from '../support/fakeAudio';
import { FakeElement, type FakePage, installFakePage, send } from '../support/fakeDom';

const graphics = vi.hoisted(() => ({ lost: false }));

vi.mock('../../src/render/RaceView', () => ({
  RaceView: class {
    rig = { settings: {}, cut() {}, jolt() {}, cruise() {}, followCar() {} };
    fleet = { visuals: [] };
    setQuality() {}
    resize() {}
    resetEffects() {}
    showCountdown() {}
    handleEvents() {}
    update() {}
    render() {}
    get contextLost() {
      return graphics.lost;
    }
  },
}));

let page: FakePage;
let overlay: FakeElement;
let canvas: FakeElement;
let game: Game;
let nextFrame: (now: number) => void;
let now: number;

function press(label: string): FakeElement {
  const found = overlay
    .querySelectorAll()
    .find((node) => node.tag === 'button' && node.offsetParent !== null && node.textContent === label);
  if (!found) throw new Error(`There is no visible button that says ${label}`);
  found.click();
  return found;
}

function play(seconds: number): void {
  for (let frame = 0; frame < seconds * 60; frame++) {
    now += 1000 / 60;
    nextFrame(now);
  }
}

describe('Game', () => {
  beforeEach(() => {
    graphics.lost = false;
    page = installFakePage();
    installFakeAudio();
    now = performance.now();
    Object.assign(page.window, { requestAnimationFrame: (callback: typeof nextFrame) => (nextFrame = callback) });
    overlay = new FakeElement('main');
    canvas = new FakeElement('canvas');
    const store = new ProfileStore('en', null);
    game = new Game(canvas as unknown as HTMLCanvasElement, overlay as unknown as HTMLElement, store);
    game.start();
  });

  it('pauses and goes silent when the page is hidden, and only the sound comes back with it', () => {
    send(page.window, 'keydown', { code: 'Enter', key: 'Enter' });
    press('Race');
    expect(overlay.dataset.mode).toBe('race');
    page.document.hidden = true;
    send(page.document, 'visibilitychange');
    expect(overlay.dataset.mode).toBe('paused');
    expect(FakeAudioContext.created[0].state).toBe('suspended');
    page.document.hidden = false;
    send(page.document, 'visibilitychange');
    expect(overlay.dataset.mode).toBe('paused');
    expect(FakeAudioContext.created[0].state).toBe('running');
  });

  it('pauses when the graphics context is lost', () => {
    press('Race');
    send(canvas, 'webglcontextlost');
    expect(overlay.dataset.mode).toBe('paused');
  });

  it('pauses when the gamepad in use is unplugged', () => {
    press('Race');
    const buttons = Array.from({ length: 17 }, (_, index) => ({ pressed: index === PAD.a, value: index === PAD.a ? 1 : 0 }));
    page.gamepads = [{ connected: true, mapping: 'standard', axes: [0, 0], buttons }];
    play(0.1);
    page.gamepads = [];
    send(page.window, 'gamepaddisconnected');
    expect(overlay.dataset.mode).toBe('paused');
  });

  it.each(['Settings', 'Controls'])('gives the focus back to the button that opened %s', (sheet) => {
    const fromMenu = press(sheet);
    press('Back');
    expect(page.document.activeElement).toBe(fromMenu);
    press('Race');
    send(page.window, 'keydown', { code: 'Escape', key: 'Escape' });
    const fromPause = press(sheet);
    send(page.window, 'keydown', { code: 'Escape', key: 'Escape' });
    expect(page.document.activeElement).toBe(fromPause);
  });

  it.each([
    ['going on with', 'Escape'],
    ['starting again', null],
  ])('does not run without a picture after %s a race whose graphics are lost', (_, key) => {
    press('Race');
    graphics.lost = true;
    send(canvas, 'webglcontextlost');
    if (key) send(page.window, 'keydown', { code: key, key });
    else press('Start again');
    expect(overlay.dataset.mode).toBe('paused');
    graphics.lost = false;
    press('Resume');
    expect(overlay.dataset.mode).toBe('race');
  });

  function finishRace(): void {
    press('Race');
    play(5);
    const { session } = game as unknown as { session: RaceSession };
    session.state.cars[PLAYER_SLOT].finishedAt = session.state.time;
    play(1.7);
    expect(overlay.dataset.mode).toBe('results');
  }

  function keyIsIgnored(type: 'keydown' | 'keyup', code: string, repeat = false): boolean {
    const event = Object.assign(new Event(type, { cancelable: true }), { code, key: code, repeat });
    page.window.dispatchEvent(event);
    return event.defaultPrevented;
  }

  it('does not take a key that was already held at the finish as an answer to the results', () => {
    finishRace();
    play(3);
    expect(keyIsIgnored('keydown', 'Space', true)).toBe(true);
    expect(keyIsIgnored('keyup', 'Space')).toBe(true);
    expect(keyIsIgnored('keydown', 'Space')).toBe(false);
    expect(keyIsIgnored('keyup', 'Space')).toBe(false);
  });

  it('does not take the first instants of the results as an answer, but keeps the focus in sight', () => {
    finishRace();
    expect(page.document.activeElement?.textContent).toBe('Race again');
    expect(keyIsIgnored('keydown', 'Enter')).toBe(true);
    expect(keyIsIgnored('keydown', 'Space')).toBe(true);
    play(1.1);
    expect(keyIsIgnored('keyup', 'Space')).toBe(true);
    expect(keyIsIgnored('keydown', 'Enter')).toBe(false);
  });

  it('keeps the focus still while the player holds the accelerator past the finish', () => {
    finishRace();
    play(2);
    const { activeElement } = page.document;
    keyIsIgnored('keydown', 'ArrowUp', true);
    expect(page.document.activeElement).toBe(activeElement);
  });

  it('wants a new gamepad press once the results have been seen', () => {
    const hold = (pressed: boolean): void => {
      const buttons = Array.from({ length: 17 }, (_, index) => ({ pressed: pressed && index === PAD.a, value: 0 }));
      page.gamepads = [{ connected: true, mapping: 'standard', axes: [0, 0], buttons }];
      play(0.1);
    };
    finishRace();
    hold(true);
    expect(overlay.dataset.mode).toBe('results');
    play(2);
    expect(overlay.dataset.mode).toBe('results');
    hold(false);
    hold(true);
    expect(overlay.dataset.mode).toBe('race');
  });

  it('starts again at once with a click', () => {
    finishRace();
    press('Race again');
    expect(overlay.dataset.mode).toBe('race');
  });

  it('forgets the finished race when it goes back to the menu', () => {
    const table = (): string => overlay.children.find((node) => node.classes.has('results'))?.textContent ?? '';
    finishRace();
    press('Menu');
    const shown = table();
    play(1);
    expect(table()).toBe(shown);
  });
});
