import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Stage } from '../../src/ui/Stage';
import { needsTurning, placeInside } from '../../src/ui/turning';
import { FakeElement, type FakePage, installFakePage, send } from '../support/fakeDom';

let page: FakePage;
let root: FakeElement;

function openStage(coarse: boolean, width: number, height: number): Stage {
  page = installFakePage();
  const matchMedia = (): EventTarget => Object.assign(new EventTarget(), { matches: coarse });
  Object.assign(page.window, { innerWidth: width, innerHeight: height, matchMedia });
  root = new FakeElement('div');
  return new Stage(root as unknown as HTMLElement);
}

function rotatePhone(width: number, height: number): void {
  Object.assign(page.window, { innerWidth: width, innerHeight: height });
  send(page.window, 'resize');
}

describe('turning', () => {
  it.each([
    [true, true, 390, 844, true],
    [true, true, 844, 390, false],
    [true, false, 390, 844, false],
    [false, true, 390, 844, false],
  ])('turned: wants landscape %s, handheld %s, %dx%d gives %s', (wants, handheld, width, height, turned) => {
    expect(needsTurning(wants, handheld, width, height)).toBe(turned);
  });

  it('places a finger inside a box of the turned screen', () => {
    const box = { left: 100, top: 40, right: 300 };
    expect(placeInside(box, { x: 120, y: 50 }, false)).toEqual({ x: 20, y: 10 });
    expect(placeInside(box, { x: 290, y: 50 }, true)).toEqual({ x: 10, y: 10 });
    expect(placeInside(box, { x: 100, y: 240 }, true)).toEqual({ x: 200, y: 200 });
  });
});

describe('Stage', () => {
  beforeEach(() => vi.unstubAllGlobals());

  it('draws the game lying down on an upright phone and stops as soon as the phone lies down', () => {
    const stage = openStage(true, 390, 844);
    const resized = vi.fn();
    stage.onResize = resized;
    expect([stage.turned, stage.width, stage.height]).toEqual([false, 390, 844]);
    stage.set('landscape');
    expect([stage.turned, stage.width, stage.height]).toEqual([true, 844, 390]);
    expect(root.classes.has('turned')).toBe(true);
    rotatePhone(844, 390);
    expect([stage.turned, stage.width, stage.height]).toEqual([false, 844, 390]);
    expect(root.classes.has('turned')).toBe(false);
    expect(resized).toHaveBeenCalledOnce();
  });

  it('does not turn a computer window', () => {
    const stage = openStage(false, 600, 900);
    stage.set('landscape');
    expect([stage.turned, stage.width, stage.height]).toEqual([false, 600, 900]);
  });

  function allowFullscreen(lock: () => Promise<void>): { exit: ReturnType<typeof vi.fn>; unlock: ReturnType<typeof vi.fn> } {
    const exit = vi.fn(async () => void Object.assign(page.document, { fullscreenElement: null }));
    const unlock = vi.fn();
    Object.assign(page.document, { fullscreenEnabled: true, fullscreenElement: null, exitFullscreen: exit });
    Object.assign(page.document.documentElement, {
      requestFullscreen: async () => void Object.assign(page.document, { fullscreenElement: page.document.documentElement }),
    });
    vi.stubGlobal('screen', { orientation: { lock, unlock } });
    return { exit, unlock };
  }

  it('holds the real screen in landscape and lets it go with the automatic choice', async () => {
    const stage = openStage(true, 390, 844);
    const { exit, unlock } = allowFullscreen(async () => rotatePhone(844, 390));
    stage.set('landscape');
    expect(await stage.holdLandscape()).toBe(true);
    expect(stage.turned).toBe(false);
    stage.set('auto');
    expect(unlock).toHaveBeenCalledOnce();
    expect(exit).toHaveBeenCalledOnce();
  });

  it('lets go of the landscape without leaving a full screen that the player had opened', async () => {
    const stage = openStage(true, 390, 844);
    const { exit, unlock } = allowFullscreen(async () => rotatePhone(844, 390));
    await stage.toggleFullscreen();
    stage.set('landscape');
    expect(await stage.holdLandscape()).toBe(true);
    stage.set('auto');
    expect(unlock).toHaveBeenCalledOnce();
    expect(exit).not.toHaveBeenCalled();
    expect(stage.fillsScreen).toBe(true);
  });

  it('does not close a full screen opened by the player after leaving its own', async () => {
    const stage = openStage(true, 390, 844);
    const { exit } = allowFullscreen(async () => rotatePhone(844, 390));
    stage.set('landscape');
    await stage.holdLandscape();
    Object.assign(page.document, { fullscreenElement: null });
    send(page.document, 'fullscreenchange');
    await stage.toggleFullscreen();
    stage.set('auto');
    expect(exit).not.toHaveBeenCalled();
  });

  it('goes on turned, and out of full screen, when the phone will not hold landscape', async () => {
    const stage = openStage(true, 390, 844);
    const { exit } = allowFullscreen(() => Promise.reject(new Error('denied')));
    stage.set('landscape');
    expect(await stage.holdLandscape()).toBe(false);
    expect(exit).toHaveBeenCalledOnce();
    expect(stage.turned).toBe(true);
  });

  it('does not try where there is no full screen', async () => {
    const stage = openStage(true, 390, 844);
    stage.set('landscape');
    expect(stage.canFillScreen).toBe(false);
    expect(await stage.holdLandscape()).toBe(false);
    expect(stage.turned).toBe(true);
  });

  const touch = (target: EventTarget, type: string, clientX: number, clientY: number, details: object = {}): void => {
    const event = Object.assign(new Event(type), { clientX, clientY, pointerId: 1, pointerType: 'touch' }, details);
    Object.defineProperty(event, 'target', { value: target });
    (type === 'pointerdown' ? root : page.window).dispatchEvent(event);
  };

  it('slides a strip of the turned screen sideways without moving the panel around it', () => {
    const stage = openStage(true, 390, 844);
    stage.set('landscape');
    const panel = new FakeElement('section');
    panel.className = 'screen';
    const strip = new FakeElement('div');
    strip.className = 'scrolls';
    panel.append(strip);
    touch(strip, 'pointerdown', 100, 300);
    touch(strip, 'pointermove', 100, 240);
    expect(strip.scrollLeft).toBe(60);
    expect([panel.scrollLeft, panel.scrollTop]).toEqual([0, 0]);
  });

  it('scrolls the panels along the turned screen, while the finger is down', () => {
    const stage = openStage(true, 390, 844);
    const panel = new FakeElement('section');
    panel.className = 'screen';
    const text = new FakeElement('p');
    panel.append(text);
    touch(text, 'pointerdown', 100, 300);
    touch(text, 'pointermove', 160, 300);
    expect(panel.scrollTop).toBe(0);
    stage.set('landscape');
    touch(text, 'pointerdown', 100, 300);
    touch(text, 'pointermove', 160, 340);
    expect(panel.scrollTop).toBe(60);
    touch(text, 'pointermove', 140, 340, { pointerId: 2 });
    expect(panel.scrollTop).toBe(60);
    touch(text, 'pointermove', 140, 340);
    expect(panel.scrollTop).toBe(40);
    touch(text, 'pointercancel', 140, 340);
    touch(text, 'pointermove', 200, 340);
    expect(panel.scrollTop).toBe(40);
  });

  it('drags the volume along the turned screen', () => {
    const stage = openStage(true, 390, 844);
    const slider = page.document.createElement('input');
    Object.assign(slider, { min: '0', max: '100', box: { left: 100, top: 200, right: 120, bottom: 400, width: 20, height: 200 } });
    const values: string[] = [];
    slider.addEventListener('input', () => values.push(slider.value));
    stage.set('landscape');
    touch(slider, 'pointerdown', 110, 250);
    touch(slider, 'pointermove', 110, 350);
    touch(slider, 'pointerup', 110, 350);
    touch(slider, 'pointermove', 110, 390);
    expect(values).toEqual(['25', '75']);
  });
});
