import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ceilingCurve, GameAudio } from '../../src/audio/GameAudio';
import { EngineVoice, noteOf } from '../../src/audio/engineSound';
import { createRace, IDLE_INPUT } from '../../src/sim/race';
import type { RaceState } from '../../src/sim/types';
import type { VehicleId } from '../../src/sim/vehicles';
import type { WeatherId } from '../../src/sim/weather';
import { forecastGust } from '../../src/atmosphere/gusts';
import { FakeAudioContext, type FakeParam, installFakeAudio } from '../support/fakeAudio';
import { track } from '../sim/helpers';

function unlockedAudio(): { audio: GameAudio; context: FakeAudioContext } {
  const audio = new GameAudio();
  audio.unlock();
  return { audio, context: FakeAudioContext.created[0] };
}

describe('GameAudio', () => {
  beforeEach(installFakeAudio);
  afterEach(() => vi.restoreAllMocks());

  it('stops the whole sound while the page is away and brings it back', () => {
    const { audio, context } = unlockedAudio();
    audio.setAway(true);
    expect(context.state).toBe('suspended');
    audio.setAway(false);
    expect(context.state).toBe('running');
  });

  it('does not start by itself when the player has not pressed anything yet', () => {
    const audio = new GameAudio();
    audio.setAway(true);
    audio.setAway(false);
    expect(FakeAudioContext.created).toHaveLength(0);
  });

  it('stays off after coming back when the player has muted it', () => {
    const { audio, context } = unlockedAudio();
    audio.setLevel(0.7, true);
    audio.setAway(true);
    audio.setAway(false);
    expect(context.state).toBe('suspended');
    audio.unlock();
    expect(context.state).toBe('suspended');
    audio.setLevel(0.7, false);
    expect(context.state).toBe('running');
  });

  it('does not wake up when the player changes the volume of a hidden page', () => {
    const { audio, context } = unlockedAudio();
    audio.setAway(true);
    audio.setLevel(0.4, false);
    expect(context.state).toBe('suspended');
  });

  it('keeps trying when the browser wants a key or a touch first, without piling up what was missed', () => {
    FakeAudioContext.startsAs = 'suspended';
    FakeAudioContext.refusesToStart = true;
    const { audio, context } = unlockedAudio();
    const before = context.notes;
    audio.click();
    audio.handle([{ type: 'go' }], 5);
    expect(context.notes).toBe(before);
    FakeAudioContext.refusesToStart = false;
    audio.unlock();
    expect(context.state).toBe('running');
    audio.click();
    expect(context.notes).toBe(before + 1);
  });

  it('does not pile up notes to play them all at once later', () => {
    const { audio, context } = unlockedAudio();
    audio.setLevel(0.7, true);
    const before = context.notes;
    audio.click();
    audio.handle([{ type: 'go' }, { type: 'splash', car: 5 }], 5);
    expect(context.notes).toBe(before);
    audio.setLevel(0.7, false);
    audio.click();
    expect(context.notes).toBe(before + 1);
  });

  it('never sends the speakers more than they can play, and leaves normal levels alone', () => {
    const curve = ceilingCurve();
    expect(Math.max(...curve.map(Math.abs))).toBeLessThan(0.95);
    expect(curve[512]).toBe(0);
    expect(curve[768]).toBeCloseTo(0.5, 6);
    curve.slice(1).forEach((level, index) => expect(level).toBeGreaterThan(curve[index]));
  });

  const racing = (vehicles: VehicleId[], weather: WeatherId = 'clear'): RaceState => {
    const state = createRace(track, { seed: 1, cars: vehicles.length, vehicles, weather, windSeed: 7 });
    state.phase = 'racing';
    for (const car of state.cars) car.holdTime = 0;
    return state;
  };

  const loudnessOf = (audio: GameAudio, loop: 'wind' | 'crunch'): number =>
    (audio as unknown as { graph: Record<string, { gain: { gain: FakeParam } }> }).graph[loop].gain.gain.wanted;

  it('gives the player and each rival nearby the engine of their own vehicle', () => {
    const become = vi.spyOn(EngineVoice.prototype, 'become');
    const set = vi.spyOn(EngineVoice.prototype, 'set');
    const { audio } = unlockedAudio();
    const state = racing(['tractor', 'pota', 'carretilla']);
    state.cars.forEach((car, index) => Object.assign(car, { x: index * 3, z: 0, vx: 20, vz: 0, heading: 0 }));
    audio.update(track, state, 1, { ...IDLE_INPUT, throttle: 1 }, true, 0);
    const heard = become.mock.instances.map((voice, call) => {
      const played = set.mock.instances.indexOf(voice);
      return { vehicle: become.mock.calls[call][0], note: set.mock.calls[played][0] };
    });
    expect(heard).toEqual([
      { vehicle: 'pota', note: noteOf('pota', 20, 1, false) },
      { vehicle: 'tractor', note: noteOf('tractor', 20, 0.8, false) },
      { vehicle: 'carretilla', note: noteOf('carretilla', 20, 0.8, false) },
    ]);
    expect(new Set(become.mock.instances).size).toBe(3);
  });

  it('lowers the wind in the pause without silencing it', () => {
    const { audio } = unlockedAudio();
    const state = racing(['lura'], 'wind');
    while (forecastGust(state.conditions, state.tick).blowing < 0.5) state.tick += 1;
    audio.update(track, state, 0, IDLE_INPUT, true, 0);
    const outside = loudnessOf(audio, 'wind');
    audio.update(track, state, 0, IDLE_INPUT, false, 0);
    expect(loudnessOf(audio, 'wind')).toBeCloseTo(outside * 0.4, 9);
    expect(outside).toBeGreaterThan(0);
  });

  it('crunches the snow only while a moving car touches it', () => {
    const { audio } = unlockedAudio();
    const state = racing(['lura'], 'snow');
    const [car] = state.cars;
    const crunch = (speed: number, airborne: boolean, active = true): number => {
      Object.assign(car, { vx: speed, vz: 0, airborne });
      audio.update(track, state, 0, IDLE_INPUT, active, 0);
      return loudnessOf(audio, 'crunch');
    };
    expect(crunch(22, false)).toBeGreaterThan(0);
    expect(crunch(0, false)).toBe(0);
    expect(crunch(22, true)).toBe(0);
    expect(crunch(22, false, false)).toBe(0);
  });
});
