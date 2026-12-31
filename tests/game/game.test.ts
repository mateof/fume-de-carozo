import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Entrant } from '../../src/garage/appearance';
import { cssPaint, PAINTS } from '../../src/garage/paints';
import { Game } from '../../src/game/Game';
import { PAD } from '../../src/input/controls';
import type { InputHub } from '../../src/input/InputHub';
import type { RaceSession } from '../../src/game/RaceSession';
import { PLAYER_SLOT } from '../../src/sim/ai/field';
import { handlingOf } from '../../src/sim/handling';
import { recommendedTurbo } from '../../src/sim/shortcut';
import { buildTrack } from '../../src/sim/track/buildTrack';
import { TRACKS } from '../../src/sim/track/catalog';
import { peiraoVello } from '../../src/sim/track/peiraoVello';
import type { Track } from '../../src/sim/track/types';
import { parseProfile, ProfileStore } from '../../src/storage/profile';
import { Hud } from '../../src/ui/Hud';
import type { Minimap } from '../../src/ui/Minimap';
import { Stage } from '../../src/ui/Stage';
import { createTrackMap } from '../../src/ui/trackMap';
import { FakeAudioContext, installFakeAudio } from '../support/fakeAudio';
import { DECK_ID, type FakePad, fakePad, rawDeck } from '../support/fakePads';
import { FakeElement, type FakePage, installFakePage, send } from '../support/fakeDom';

const graphics = vi.hoisted(() => ({
  lost: false,
  size: [0, 0],
  entrants: [] as Entrant[],
  hour: '',
  quality: '',
  portraits: [] as string[],
  broken: false,
  released: 0,
  slow: false,
  brokenLate: false,
}));

vi.mock('../../src/render/RaceView', () => ({
  RaceView: class {
    rig = { settings: {}, viewBearing: 0, cut() {}, jolt() {}, cruise() {}, followCar() {} };
    fleet = { visuals: [] };
    showroom = { show() {}, update() {} };
    trackId: string;
    constructor(_: unknown, track: Track, entrants: Entrant[]) {
      this.trackId = track.definition.id;
      this.changeEntrants(entrants);
    }
    changeEntrants(entrants: Entrant[]) {
      graphics.entrants = entrants;
    }
    *prepareTrack(track: Track) {
      let finished = false;
      try {
        yield 0.5;
        if (graphics.broken) throw new Error('no memory');
        while (graphics.slow) yield 0.5;
        this.trackId = track.definition.id;
        if (graphics.brokenLate) throw new Error('no memory at the last moment');
        finished = true;
      } finally {
        if (!finished) graphics.released += 1;
      }
    }
    setHour(hour: string) {
      graphics.hour = hour;
    }
    drawPortrait({ car }: Entrant) {
      graphics.portraits.push(car.vehicle);
    }
    spotAbove() {
      return { x: 100, y: 50 };
    }
    renderShowroom() {}
    setQuality(level: string) {
      graphics.quality = level;
    }
    resize(width: number, height: number) {
      graphics.size = [width, height];
    }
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

const kept = new Map<string, string>();

let page: FakePage;
let overlay: FakeElement;
let canvas: FakeElement;
let game: Game;
let stage: Stage;
let store: ProfileStore;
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
    Object.assign(graphics, { lost: false, broken: false, released: 0, slow: false, brokenLate: false });
    page = installFakePage();
    installFakeAudio();
    Object.assign(page.window, { requestAnimationFrame: (callback: typeof nextFrame) => (nextFrame = callback) });
    overlay = new FakeElement('main');
    canvas = new FakeElement('canvas');
    kept.clear();
    store = new ProfileStore('en', {
      getItem: (key) => kept.get(key) ?? null,
      setItem: (key, value) => void kept.set(key, value),
    });
    stage = new Stage(new FakeElement('div') as unknown as HTMLElement);
    game = new Game(canvas as unknown as HTMLCanvasElement, overlay as unknown as HTMLElement, store, stage);
    game.start();
    now = performance.now();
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

  function pressStarting(label: string): FakeElement {
    const found = overlay
      .querySelectorAll()
      .find((node) => node.tag === 'button' && node.offsetParent !== null && node.textContent.trim().startsWith(label));
    if (!found) throw new Error(`There is no visible button that starts with ${label}`);
    found.click();
    return found;
  }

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

  const buttonSaying = (label: string): FakeElement | undefined =>
    overlay
      .querySelectorAll()
      .find((node) => node.tag === 'button' && node.offsetParent !== null && node.textContent === label);
  const shownScreen = (name: string): FakeElement | undefined =>
    overlay.children.find((node) => node.classes.has(name) && node.offsetParent !== null);

  function pressPad(pad: FakePad, ...buttons: number[]): void {
    for (const button of buttons) {
      pad.hold(button);
      play(0.1);
      pad.hold(button, false);
      play(0.1);
    }
  }

  function pullTrigger(pad: FakePad, axis: number): void {
    for (const value of [0.4, 1, 0.4, 0]) {
      pad.axes[axis] = value;
      play(0.2);
    }
  }

  it('offers to set up an unknown gamepad, asks for each control and then drives with it', () => {
    const deck = rawDeck();
    page.gamepads = [deck];
    play(0.1);
    expect(buttonSaying('New gamepad: set it up')).toBeDefined();
    pressPad(deck, 3);
    expect(shownScreen('setup')?.textContent).toContain('1/10');
    play(0.5);
    pullTrigger(deck, 8);
    pullTrigger(deck, 9);
    pressPad(deck, 18, 19, 3, 5, 6, 12, 3, 4);
    expect(shownScreen('setup')?.textContent).toContain('Gamepad ready');
    expect(store.bindingsFor(DECK_ID)).toMatchObject({
      accelerate: { kind: 'axis', index: 8 },
      brake: { kind: 'axis', index: 9 },
      left: { kind: 'button', index: 18 },
      back: { kind: 'button', index: 4 },
    });
    deck.hold(3);
    play(1);
    deck.hold(3, false);
    play(0.1);
    expect(shownScreen('setup')).toBeUndefined();
    expect(overlay.dataset.mode).toBe('menu');
    expect(buttonSaying('New gamepad: set it up')).toBeUndefined();
    pressPad(deck, 3);
    expect(overlay.dataset.mode).toBe('race');
    pressPad(deck, 12);
    expect(overlay.dataset.mode).toBe('paused');
  });

  it('does not insist with a gamepad whose set up was cancelled, but keeps the offer', () => {
    const deck = rawDeck();
    page.gamepads = [deck];
    play(0.1);
    press('New gamepad: set it up');
    press('Cancel');
    pressPad(deck, 3);
    expect(shownScreen('setup')).toBeUndefined();
    expect(store.bindingsFor(DECK_ID)).toBeNull();
    press('New gamepad: set it up');
    expect(shownScreen('setup')).toBeDefined();
  });

  const settingUp = (): number | null =>
    shownScreen('setup') ? (game as unknown as { hub: InputHub }).hub.gamepads.settingUp : null;

  it('sets up whichever unknown gamepad is pressed', () => {
    const [first, second] = [rawDeck(0), fakePad({ id: 'Odd pad', index: 1, mapping: '' })];
    page.gamepads = [first, second];
    play(0.1);
    pressPad(second, 3);
    expect(settingUp()).toBe(1);
    press('Cancel');
    pressPad(first, 3);
    expect(settingUp()).toBe(0);
  });

  it('gives the settings to the gamepad in use and leaves the unknown one at hand', () => {
    store.saveBindings(DECK_ID, { accept: { kind: 'button', index: 3 } });
    page.gamepads = [fakePad({ id: 'Odd pad', index: 0, mapping: '' }), rawDeck(1)];
    play(0.1);
    press('Settings');
    press('Set up the gamepad');
    expect(settingUp()).toBe(1);
    press('Cancel');
    const other = press('Set up the gamepad: Odd pad');
    expect(settingUp()).toBe(0);
    press('Cancel');
    expect(page.document.activeElement).toBe(other);
    page.gamepads = [null, rawDeck(1)];
    play(0.1);
    expect(buttonSaying('Set up the gamepad: Odd pad')).toBeUndefined();
  });

  it('suggests to redo the step when the control does not seem to come up', () => {
    const odd = fakePad({ id: 'Odd pad', mapping: '', axes: [0, 0, 0] });
    page.gamepads = [odd];
    play(0.1);
    press('New gamepad: set it up');
    play(0.5);
    const asked = (): string => {
      const find = (node: FakeElement): FakeElement | undefined =>
        node.classes.has('setup-ask') ? node : node.children.map(find).find((found) => found !== undefined);
      const line = find(overlay);
      expect(line?.attributes.get('role')).toBe('status');
      return line?.textContent ?? '';
    };
    odd.axes[2] = 1;
    play(1);
    odd.axes[2] = -1;
    play(2.5);
    expect(asked()).toContain('Now let go');
    play(1);
    expect(asked()).toContain('Already let go? Press Redo');
    press('Redo');
    play(0.5);
    expect(asked()).toContain('Press on the gamepad');
    odd.axes[2] = 1;
    play(0.5);
    expect(asked()).toContain('Now let go');
    odd.axes[2] = -1;
    play(0.2);
    expect(shownScreen('setup')?.textContent).toContain('2/10');
  });

  it('counts the wait again after skipping with the control held', () => {
    const odd = fakePad({ id: 'Odd pad', mapping: '' });
    page.gamepads = [odd];
    play(0.1);
    press('New gamepad: set it up');
    play(0.5);
    odd.hold(3);
    play(3);
    press('Skip');
    play(3);
    expect(shownScreen('setup')?.textContent).not.toContain('Already let go?');
    play(1.5);
    expect(shownScreen('setup')?.textContent).toContain('Already let go?');
  });

  it('does not move the menus with the gamepad being set up', () => {
    const accept = { kind: 'button', index: 3 } as const;
    store.saveBindings(DECK_ID, { accept });
    const deck = rawDeck();
    page.gamepads = [deck];
    play(0.1);
    press('Settings');
    press('Set up the gamepad');
    play(0.5);
    pressPad(deck, 3);
    expect(shownScreen('setup')?.textContent).toContain('2/10');
  });

  it('keeps the old set up when a new one is cancelled, and goes back to the settings', () => {
    const before = { brake: { kind: 'button', index: 9 } } as const;
    store.saveBindings(DECK_ID, before);
    page.gamepads = [rawDeck()];
    play(0.1);
    press('Settings');
    const opener = press('Set up the gamepad');
    press('Skip');
    send(page.window, 'keydown', { code: 'Escape', key: 'Escape' });
    expect(page.document.activeElement).toBe(opener);
    expect(store.bindingsFor(DECK_ID)).toEqual(before);
  });

  it('closes the set up when its gamepad goes away', () => {
    page.gamepads = [rawDeck()];
    play(0.1);
    press('New gamepad: set it up');
    page.gamepads = [];
    play(0.1);
    expect(shownScreen('setup')).toBeUndefined();
    expect(shownScreen('menu')).toBeDefined();
  });

  it('writes the controls with the names of the gamepad in use', () => {
    const table = (): string => shownScreen('sheet')?.textContent ?? '';
    press('Controls');
    expect(table()).toContain('RT');
    const dual = fakePad({ id: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)' });
    page.gamepads = [dual];
    play(0.1);
    expect(table()).toContain('R2');
    expect(table()).toContain('square');
    expect(table()).not.toContain('RT');
  });

  const chooseOption = (name: string, value: string): void => {
    const option = overlay
      .querySelectorAll()
      .find((node) => node.name === name && node.attributes.get('value') === value);
    if (!option) throw new Error(`There is no ${name} ${value}`);
    option.checked = true;
    send(option, 'change');
  };
  const padShown = (): boolean => shownScreen('pad') !== undefined;
  const touchScreen = (): void => {
    send(page.window, 'pointerdown', { pointerType: 'touch', pointerId: 1 });
    send(page.window, 'pointerup', { pointerType: 'touch', pointerId: 1 });
  };

  it('shows the touch controls to fingers and hides them for any use of the gamepad', () => {
    press('Race');
    expect(padShown()).toBe(false);
    touchScreen();
    expect(padShown()).toBe(true);
    const pad = fakePad();
    page.gamepads = [pad];
    pressPad(pad, PAD.leftTrigger);
    expect(padShown()).toBe(false);
  });

  it('always shows the touch controls when asked', () => {
    chooseOption('touch-pad', 'always');
    press('Race');
    expect(padShown()).toBe(true);
    expect(overlay.dataset.pads).toBe('auto');
    chooseOption('accelerator', 'pedals');
    expect(overlay.dataset.pads).toBe('pedals');
  });

  it('never shows them when asked, does not run alone and can still be paused with a finger', () => {
    chooseOption('touch-pad', 'never');
    touchScreen();
    press('Race');
    play(5);
    expect(padShown()).toBe(false);
    const { session } = game as unknown as { session: RaceSession };
    expect(session.inputs[PLAYER_SLOT].throttle).toBe(0);
    const pause = overlay.children.find((node) => node.classes.has('pause-button'));
    expect(pause?.offsetParent).not.toBeNull();
    pause?.click();
    press('Settings');
    chooseOption('touch-pad', 'auto');
    press('Back');
    press('Resume');
    expect(padShown()).toBe(true);
  });

  describe('on an upright phone', () => {
    beforeEach(() => {
      Object.assign((stage as unknown as { handheld: object }).handheld, { matches: true });
      Object.assign(page.window, { innerWidth: 390, innerHeight: 844 });
      send(page.window, 'resize');
    });

    it('draws at the size of the turned stage', () => {
      expect(graphics.size).toEqual([390, 844]);
      chooseOption('screen', 'landscape');
      expect(graphics.size).toEqual([844, 390]);
    });

    it('asks to hold the landscape as soon as it is chosen, and not for any other choice', () => {
      const hold = vi.spyOn(stage, 'holdLandscape');
      chooseOption('screen', 'auto');
      chooseOption('steering', 'stick');
      expect(hold).not.toHaveBeenCalled();
      chooseOption('screen', 'landscape');
      expect(hold).toHaveBeenCalledOnce();
    });

    it('steers along the turned stage and lets go when the phone lies down', () => {
      chooseOption('steering', 'stick');
      chooseOption('screen', 'landscape');
      touchScreen();
      press('Race');
      play(4);
      const pad = shownScreen('pad');
      const zone = pad?.children.find((node) => node.classes.has('stick-zone'));
      if (!pad || !zone) throw new Error('There is no stick');
      zone.box = { left: 0, top: 0, right: 200, bottom: 400, width: 200, height: 400 };
      const { session } = game as unknown as { session: RaceSession };
      const steer = (): number => session.inputs[PLAYER_SLOT].steer;
      send(pad, 'pointerdown', { pointerType: 'touch', pointerId: 1, clientX: 100, clientY: 100 });
      send(page.window, 'pointermove', { pointerType: 'touch', pointerId: 1, clientX: 100, clientY: 160 });
      play(0.1);
      expect(steer()).toBe(1);
      Object.assign(page.window, { innerWidth: 844, innerHeight: 390 });
      send(page.window, 'resize');
      play(0.1);
      expect(steer()).toBe(0);
    });
  });

  it('writes a missing lap time as an empty clock before the race and in the results', () => {
    pressStarting('Peirao Vello');
    expect(shownScreen('course')?.textContent).toContain('-:--.--');
    press('Back');
    finishRace();
    expect(shownScreen('results')?.textContent).toContain('-:--.--');
  });

  const sessionOf = (): RaceSession => (game as unknown as { session: RaceSession }).session;
  const vehiclesDrawn = (): string[] => graphics.entrants.map(({ car }) => car.vehicle);
  const vehiclesDriven = (): string[] => sessionOf().state.cars.map(({ vehicle }) => vehicle);
  const field = (name: string): FakeElement => {
    const found = overlay.querySelectorAll().find((node) => node.attributes.get('id') === name);
    if (!found) throw new Error(`There is no field ${name}`);
    return found;
  };

  it('draws and drives the vehicle chosen in the garage, in the race, after restarting and in the menu', () => {
    expect(vehiclesDrawn()).toEqual(vehiclesDriven());
    for (const vehicle of ['horreo', 'tractor'] as const) {
      pressStarting(vehicle === 'horreo' ? 'Lura' : 'Hórreo');
      chooseOption('vehicle', vehicle);
      press('Done');
      expect(vehiclesDrawn()[PLAYER_SLOT]).toBe(vehicle);
      expect(vehiclesDriven()).toEqual(vehiclesDrawn());
      press('Race');
      expect(vehiclesDrawn()[PLAYER_SLOT]).toBe(vehicle);
      expect(vehiclesDriven()).toEqual(vehiclesDrawn());
      send(page.window, 'keydown', { code: 'Escape', key: 'Escape' });
      press('Start again');
      expect(vehiclesDriven()).toEqual(vehiclesDrawn());
      send(page.window, 'keydown', { code: 'Escape', key: 'Escape' });
      press('Quit to menu');
      expect(vehiclesDriven()).toEqual(vehiclesDrawn());
    }
  });

  it('draws the new paint although the vehicle is the same', () => {
    pressStarting('Lura');
    press('Paint');
    chooseOption('paint', 'red');
    press('Done');
    expect(graphics.entrants[PLAYER_SLOT].car.paint).toBe(PAINTS.red);
    expect(store.profile.garage.car.paint).toBe(PAINTS.red);
  });

  it('takes the sky and the hour to the race, and keeps them when it starts again', () => {
    pressStarting('Peirao Vello');
    chooseOption('hour', 'dusk');
    chooseOption('sky', 'random');
    vi.spyOn(Math, 'random').mockReturnValueOnce(0.7);
    press('Race');
    expect(sessionOf().state.conditions.weather).toBe('snow');
    expect(graphics.hour).toBe('dusk');
    expect(overlay.dataset.backdrop).toBe('bright');
    send(page.window, 'keydown', { code: 'Escape', key: 'Escape' });
    press('Start again');
    expect(sessionOf().state.conditions.weather).toBe('snow');
  });

  it('shows behind the choices the sky that was chosen, once the player stops changing it', () => {
    pressStarting('Peirao Vello');
    chooseOption('sky', 'fog');
    play(0.2);
    expect(sessionOf().state.conditions.weather).toBe('drizzle');
    play(0.4);
    expect(sessionOf().state.conditions.weather).toBe('fog');
  });

  it('remembers the garage the next time the game is opened', () => {
    pressStarting('Lura');
    chooseOption('vehicle', 'pota');
    press('Paint');
    chooseOption('paint', 'violet');
    const { car } = parseProfile([...kept.values()][0] ?? null, 'en').garage;
    expect(car).toMatchObject({ vehicle: 'pota', paint: PAINTS.violet });
  });

  it('does not lower the quality of the race because of the garage', () => {
    const crawl = (): void => {
      for (let frame = 0; frame < 200; frame++) nextFrame((now += 1000 / 20));
    };
    const before = graphics.quality;
    pressStarting('Lura');
    crawl();
    expect(graphics.quality).toBe(before);
    press('Done');
    crawl();
    expect(graphics.quality).not.toBe(before);
  });

  it('shows in the map and in the results the colours, numbers and names of those who race', () => {
    const { car, driver } = store.profile.garage;
    Object.assign(car, { vehicle: 'centola', paint: PAINTS.blue, number: 23 });
    Object.assign(driver, { name: 'Iria' });
    finishRace();
    const { minimap } = game as unknown as { minimap: Minimap };
    expect(minimap.entrants).toEqual(graphics.entrants);
    const rows = shownScreen('results')?.children[0].children.find((node) => node.tag === 'table')?.children[1].children;
    const shown = (rows ?? []).map(({ children }) => {
      const [plate] = children[1].children;
      return [plate.textContent, children[1].text, plate.styles.get('--paint')].join();
    });
    const racing = graphics.entrants.map(({ car, driver }) => [car.number, driver.name, cssPaint(car.paint)].join());
    expect(shown.sort()).toEqual(racing.sort());
    expect(shown).toContain(['23', 'Iria', cssPaint(PAINTS.blue)].join());
  });

  it('marks on the cob the turbo that the shortcut needs with the chosen vehicle', () => {
    const mark = vi.spyOn(Hud.prototype, 'markShortcutTurbo');
    const track = buildTrack(peiraoVello);
    Object.assign(store.profile.garage.car, { vehicle: 'carro' });
    Object.assign(store.profile.settings, { sky: 'snow' });
    press('Race');
    const needed = recommendedTurbo(track, handlingOf('carro', 'snow'));
    expect(mark.mock.lastCall).toEqual([needed]);
    expect(needed).not.toBe(recommendedTurbo(track, handlingOf('lura', 'snow')));
  });

  function crossTheLine(): void {
    press('Race');
    play(5);
    const session = sessionOf();
    session.state.cars[PLAYER_SLOT].finishedAt = session.state.time;
    vi.spyOn(session, 'advance').mockReturnValueOnce([{ type: 'finish', car: PLAYER_SLOT }]);
    play(1.7);
  }

  it('writes down the best times only with the usual hour and sky, and says so', () => {
    pressStarting('Peirao Vello');
    chooseOption('sky', 'clear');
    expect(shownScreen('course')?.textContent).toContain('This race does not count for best times.');
    press('Back');
    crossTheLine();
    expect(store.profile.records['peirao-vello'].easy.race).toBeNull();
    expect(shownScreen('results')?.textContent).toContain('No best times');
    play(2);
    press('Menu');
    pressStarting('Peirao Vello');
    chooseOption('hour', 'night');
    chooseOption('sky', 'drizzle');
    press('Back');
    crossTheLine();
    expect(store.profile.records['peirao-vello'].easy).toMatchObject({ race: expect.any(Number), raceVehicle: 'lura' });
  });

  it('gives the focus to the chosen vehicle or track and gives it back to the button that opened them', () => {
    const opener = pressStarting('Lura');
    expect(page.document.activeElement?.attributes.get('value')).toBe('lura');
    send(page.window, 'keydown', { code: 'Escape', key: 'Escape' });
    expect(page.document.activeElement).toBe(opener);
    const course = pressStarting('Peirao Vello');
    expect(page.document.activeElement?.attributes.get('value')).toBe('peirao-vello');
    press('Back');
    expect(page.document.activeElement).toBe(course);
  });

  it('goes through the tabs with the gamepad', () => {
    const pad = fakePad();
    page.gamepads = [pad];
    pressStarting('Lura');
    pressPad(pad, PAD.up);
    expect(page.document.activeElement?.textContent).toBe('Vehicle');
    pressPad(pad, PAD.right);
    expect(page.document.activeElement?.textContent).toBe('Paint');
    expect(page.document.activeElement?.attributes.get('aria-selected')).toBe('true');
    pressPad(pad, PAD.right, PAD.down);
    expect(page.document.activeElement?.name).toBe('helmet');
    pressPad(pad, PAD.b);
    expect(shownScreen('menu')).toBeDefined();
  });

  it('keeps the name as it is written, without illegal characters, and offers others', () => {
    pressStarting('Lura');
    press('Driver');
    const name = field('driver-name');
    name.value = 'X4oel';
    send(name, 'input');
    expect([name.value, store.profile.garage.driver.name]).toEqual(['Xoel', 'Xoel']);
    press('Another name');
    expect(store.profile.garage.driver.name).toBe(name.value);
    expect(name.value).not.toBe('Xoel');
  });

  const trackRaced = (): string => sessionOf().state.conditions.track;

  function chooseBertoa(): void {
    pressStarting('Peirao Vello');
    chooseOption('track', 'bertoa');
  }

  it('shows the chosen track at once, with its own conditions and best times', () => {
    store.addResult('bertoa', 'easy', 101.5, 33, 'tractor');
    chooseBertoa();
    const shown = shownScreen('course')?.textContent;
    expect(shown).toContain('Polígono de Bértoa');
    expect(shown).toContain('Night, clear');
    expect(shown).toContain('1:41.50');
    expect(store.profile.settings.track).toBe('bertoa');
    expect(trackRaced()).toBe('peirao-vello');
  });

  it('prepares only the track that is going to be raced, and races on it', () => {
    chooseBertoa();
    press('Race');
    expect(overlay.dataset.mode).toBe('loading');
    play(0.2);
    expect(overlay.dataset.mode).toBe('race');
    expect(trackRaced()).toBe('bertoa');
    send(page.window, 'keydown', { code: 'Escape', key: 'Escape' });
    press('Start again');
    expect(overlay.dataset.mode).toBe('race');
    expect(trackRaced()).toBe('bertoa');
  });

  it('says that it is preparing the track only when it takes a while', () => {
    const bar = () => shownScreen('loading')?.textContent ?? '';
    graphics.slow = true;
    chooseBertoa();
    press('Race');
    play(0.05);
    expect(bar()).not.toContain('Getting the track ready');
    play(0.4);
    expect(bar()).toContain('Getting the track ready');
    send(page.window, 'keydown', { code: 'Escape', key: 'Escape' });
    expect(overlay.dataset.mode).toBe('menu');
    expect(graphics.released).toBe(1);
    expect(trackRaced()).toBe('peirao-vello');
  });

  it('offers to try again or go to the menu when a track cannot be prepared', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    graphics.broken = true;
    chooseBertoa();
    press('Race');
    play(0.1);
    expect(shownScreen('loading')?.textContent).toContain('The track could not be loaded');
    expect(page.document.activeElement?.textContent).toBe('Try again');
    press('Menu');
    expect(overlay.dataset.mode).toBe('menu');
    expect(trackRaced()).toBe('peirao-vello');
    press('Race');
    play(0.1);
    graphics.broken = false;
    press('Try again');
    play(0.1);
    expect(overlay.dataset.mode).toBe('race');
    expect(trackRaced()).toBe('bertoa');
  });

  it('races when it is asked to try again after failing with the new track already in place', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    graphics.brokenLate = true;
    chooseBertoa();
    press('Race');
    play(0.1);
    expect(shownScreen('loading')?.textContent).toContain('The track could not be loaded');
    press('Try again');
    expect(overlay.dataset.mode).toBe('race');
    play(1);
    expect(trackRaced()).toBe('bertoa');
    expect(sessionOf().state.tick).toBeGreaterThan(50);
  });

  it('draws the map of the track that is raced', () => {
    const { minimap } = game as unknown as { minimap: Minimap };
    const at = (): string => `${minimap.canvas.width}x${minimap.canvas.height}`;
    const before = at();
    chooseBertoa();
    press('Race');
    play(0.2);
    const expected = createTrackMap(buildTrack(TRACKS.bertoa), 168).canvas;
    expect(at()).not.toBe(before);
    expect(at()).toBe(`${expected.width}x${expected.height}`);
  });

  it('waits in the pause when the player leaves while the track is being prepared', () => {
    chooseBertoa();
    press('Race');
    send(page.window, 'blur');
    play(0.2);
    expect(overlay.dataset.mode).toBe('paused');
  });

  it('writes the best times of the track that was raced', () => {
    chooseBertoa();
    press('Back');
    crossTheLine();
    expect(store.profile.records.bertoa.easy.race).not.toBeNull();
    expect(store.profile.records['peirao-vello'].easy.race).toBeNull();
    play(1);
    press('Change track');
    expect(shownScreen('course')).toBeDefined();
    expect(page.document.activeElement?.attributes.get('value')).toBe('bertoa');
  });
});
