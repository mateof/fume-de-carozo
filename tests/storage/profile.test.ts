import { describe, expect, it } from 'vitest';
import { defaultProfile, type KeyValueStore, parseProfile, ProfileStore } from '../../src/storage/profile';

function memoryStore(): KeyValueStore {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
  };
}

const blockedStore: KeyValueStore = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
};

describe('profile', () => {
  it('remembers settings and records between visits', () => {
    const store = memoryStore();
    const first = new ProfileStore('gl', store);
    first.profile.settings.camera = 'north';
    first.profile.settings.language = 'en';
    expect(first.save()).toBe(true);
    first.addResult('hard', 95.5, 30.25);
    const second = new ProfileStore('gl', store);
    expect(second.profile).toEqual(first.profile);
    expect(second.profile.records.hard).toEqual({ race: 95.5, lap: 30.25 });
    expect(second.profile.records.easy).toEqual({ race: null, lap: null });
  });

  it('keeps only better times and says which ones are new', () => {
    const profile = new ProfileStore('es', memoryStore());
    expect(profile.addResult('easy', 120, 38)).toEqual({ race: true, lap: true });
    expect(profile.addResult('easy', 125, 37)).toEqual({ race: false, lap: true });
    expect(profile.addResult('easy', 119, null)).toEqual({ race: true, lap: false });
    expect(profile.profile.records.easy).toEqual({ race: 119, lap: 37 });
  });

  it.each([
    ['blocked', blockedStore],
    ['missing', null],
  ])('works for the session when storage is %s', (_, store) => {
    const profile = new ProfileStore('gl', store);
    expect(profile.save()).toBe(false);
    expect(profile.addResult('normal', 110, 35)).toEqual({ race: true, lap: true });
    expect(profile.profile.records.normal).toEqual({ race: 110, lap: 35 });
  });

  it.each(['', '{', 'null', '[]', '7', '{"settings":3,"records":"x"}'])('falls back to defaults on %j', (text) => {
    expect(parseProfile(text, 'es')).toEqual(defaultProfile('es'));
  });

  it('drops only the values it does not understand', () => {
    const text = JSON.stringify({
      settings: { language: 'xx', difficulty: 'hard', volume: 9, quality: 'low' },
      records: { hard: { race: -4, lap: 31 } },
    });
    const { settings, records } = parseProfile(text, 'gl');
    expect(settings).toEqual({ ...defaultProfile('gl').settings, difficulty: 'hard', quality: 'low' });
    expect(records.hard).toEqual({ race: null, lap: 31 });
  });

  it('opens a profile saved before there were touch layouts or gamepads', () => {
    const { settings } = defaultProfile('es');
    const { language, difficulty, volume, muted, quality, camera, motion } = settings;
    const old = { language, difficulty, volume, muted, quality, camera, motion };
    const text = JSON.stringify({ settings: { ...old, volume: 0.25 }, records: { easy: { race: 90, lap: 29 } } });
    const profile = parseProfile(text, 'gl');
    expect(profile.settings).toEqual({ ...settings, volume: 0.25 });
    expect(profile.records.easy).toEqual({ race: 90, lap: 29 });
    expect(profile.gamepads).toEqual([]);
  });

  it('checks the touch layout and the screen one by one', () => {
    const chosen = { steering: 'stick', accelerator: 'pedals', touchPad: 'never', screen: 'landscape' };
    expect(parseProfile(JSON.stringify({ settings: chosen }), 'gl').settings).toMatchObject(chosen);
    const broken = { steering: 'wheel', accelerator: 1, touchPad: null, screen: ['landscape'] };
    expect(parseProfile(JSON.stringify({ settings: broken }), 'gl')).toEqual(defaultProfile('gl'));
  });

  it('remembers how each gamepad was set up, whatever its name', () => {
    const store = memoryStore();
    const first = new ProfileStore('gl', store);
    first.saveBindings('__proto__', { brake: { kind: 'button', index: 1 } });
    first.saveBindings('pad', { brake: { kind: 'button', index: 1 } });
    first.saveBindings('pad', { brake: { kind: 'button', index: 2 } });
    const second = new ProfileStore('gl', store);
    expect(second.bindingsFor('__proto__')).toEqual({ brake: { kind: 'button', index: 1 } });
    expect(second.bindingsFor('pad')).toEqual({ brake: { kind: 'button', index: 2 } });
    expect(second.bindingsFor('toString')).toBeNull();
    expect(second.profile.gamepads).toHaveLength(2);
  });

  it.each([7, {}, [null, 3, { id: 4 }, { id: 'x' }, { id: 'x', bindings: { brake: 'LT' } }]])(
    'forgets broken gamepads: %j',
    (gamepads) => {
      expect(parseProfile(JSON.stringify({ gamepads }), 'gl').gamepads).toEqual([]);
    },
  );
});
