import { Color, FogExp2, HemisphereLight, type Scene, Texture } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HourId } from '../../src/atmosphere/hours';
import { strikeOf } from '../../src/atmosphere/lightning';
import { PLAYER_ENTRANT, RIVAL_ENTRANTS } from '../../src/garage/appearance';
import { gridWith, vehiclesOf } from '../../src/garage/grid';
import { atmosphereOf } from '../../src/render/atmosphere/looks';
import { CarFleet } from '../../src/render/cars/CarFleet';
import { poseOf } from '../../src/render/cars/pose';
import { RaceView } from '../../src/render/RaceView';
import { createRace, IDLE_INPUT } from '../../src/sim/race';
import { TICK_RATE } from '../../src/sim/tuning';
import type { RaceState } from '../../src/sim/types';
import type { WeatherId } from '../../src/sim/weather';
import { FakeRenderer } from '../support/fakeRenderer';
import { track } from '../sim/helpers';

vi.mock('three', async (original) => {
  const { FakeReflections, FakeRenderer: WebGLRenderer } = await import('../support/fakeRenderer');
  return { ...(await original<typeof import('three')>()), WebGLRenderer, PMREMGenerator: FakeReflections };
});
vi.mock('three/addons/postprocessing/EffectComposer.js', async () => ({
  EffectComposer: (await import('../support/fakeRenderer')).FakeComposer,
}));
vi.mock('three/addons/postprocessing/OutputPass.js', () => ({ OutputPass: class {} }));
vi.mock('three/addons/postprocessing/UnrealBloomPass.js', () => ({
  UnrealBloomPass: class {
    strength = 0;
    setSize() {}
  },
}));
vi.mock('../../src/render/core/textures', () => ({
  createNoiseTexture: () => new Texture(),
  createPuffTexture: () => new Texture(),
}));

const FRAME = { x: 0, y: 0, width: 300, height: 200 };
const SEED = 7;
const entrants = gridWith(PLAYER_ENTRANT);

let view: RaceView;

function raceIn(weather: WeatherId): RaceState {
  return createRace(track, { seed: 1, cars: entrants.length, vehicles: vehiclesOf(entrants), weather, windSeed: SEED });
}

function draw(state: RaceState): void {
  view.update(state.cars.map(poseOf), state, state.cars.map(() => IDLE_INPUT), 0, 1 / 60);
  view.render();
}

function scene(): Scene {
  let root = view.fleet.group.parent;
  while (root?.parent) root = root.parent;
  return root as Scene;
}

const canvas = (): HTMLCanvasElement =>
  ({
    addEventListener() {},
    getContext: () => ({
      createImageData: (width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4) }),
      putImageData() {},
    }),
  }) as unknown as HTMLCanvasElement;

describe('RaceView', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { devicePixelRatio: 1 });
    view = new RaceView(canvas(), track, entrants);
  });
  afterEach(() => vi.restoreAllMocks());

  it.each([
    ['day', 'snow'],
    ['dusk', 'fog'],
    ['night', 'storm'],
  ] as [HourId, WeatherId][])('draws the hour and the sky of the race: %s, %s', (hour, weather) => {
    view.rig.settings = { mode: 'follow', calm: true };
    view.setHour(hour);
    draw(raceIn(weather));
    const look = atmosphereOf(hour, weather);
    expect((scene().fog as FogExp2).density).toBe(look.hazeDensity);
    expect((scene().background as Color).getHex()).toBe(look.haze.getHex());
    expect(FakeRenderer.latest.toneMappingExposure).toBe(look.exposure);
  });

  it('lights the storm up with each strike, but never with reduced motion', () => {
    const state = raceIn('storm');
    state.tick = Math.round((strikeOf(SEED, 1).at + 0.16) * TICK_RATE);
    const skylight = (calm: boolean): number => {
      view.rig.settings = { mode: 'follow', calm };
      draw(state);
      return scene().children.find((child) => child instanceof HemisphereLight)?.intensity ?? 0;
    };
    const { fill } = atmosphereOf('night', 'storm');
    expect(skylight(true)).toBe(fill);
    expect(skylight(false)).toBeGreaterThan(fill * 1.2);
  });

  it('gets its own exposure back after showing the garage', () => {
    const state = raceIn('snow');
    view.setHour('dusk');
    draw(state);
    const outside = FakeRenderer.latest.exposures.at(-1);
    view.showroom.show(PLAYER_ENTRANT);
    view.renderShowroom(FRAME);
    expect(FakeRenderer.latest.exposures.at(-1)).not.toBe(outside);
    draw(state);
    expect(FakeRenderer.latest.exposures.at(-1)).toBe(outside);
  });

  it('frees each group of cars it stops drawing, and never the ones it draws', () => {
    const freed = vi.spyOn(CarFleet.prototype, 'dispose');
    const first = view.fleet;
    view.changeEntrants(gridWith(RIVAL_ENTRANTS[0]));
    expect(freed.mock.instances).toEqual([first]);
    expect(first.group.parent).toBeNull();
    view.showroom.show(PLAYER_ENTRANT);
    view.showroom.show(RIVAL_ENTRANTS[1]);
    expect(freed).toHaveBeenCalledTimes(2);
    view.drawPortrait(RIVAL_ENTRANTS[2], canvas());
    expect(freed).toHaveBeenCalledTimes(3);
    expect(freed.mock.instances).not.toContain(view.fleet);
    view.showroom.show(RIVAL_ENTRANTS[3]);
    expect(new Set(freed.mock.instances).size).toBe(4);
  });
});
