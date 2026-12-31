import { describe, expect, it } from 'vitest';
import { PLAYER_ENTRANT } from '../../src/garage/appearance';
import { PAINTS } from '../../src/garage/paints';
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
    first.addResult('peirao-vello', 'hard', 95.5, 30.25);
    const second = new ProfileStore('gl', store);
    expect(second.profile).toEqual(first.profile);
    expect(second.profile.records['peirao-vello'].hard).toEqual({ race: 95.5, lap: 30.25 });
    expect(second.profile.records['peirao-vello'].easy).toEqual({ race: null, lap: null });
  });

  it('keeps only better times and says which ones are new', () => {
    const profile = new ProfileStore('es', memoryStore());
    expect(profile.addResult('peirao-vello', 'easy', 120, 38)).toEqual({ race: true, lap: true });
    expect(profile.addResult('peirao-vello', 'easy', 125, 37)).toEqual({ race: false, lap: true });
    expect(profile.addResult('peirao-vello', 'easy', 119, null)).toEqual({ race: true, lap: false });
    expect(profile.profile.records['peirao-vello'].easy).toEqual({ race: 119, lap: 37 });
  });

  it.each([
    ['blocked', blockedStore],
    ['missing', null],
  ])('works for the session when storage is %s', (_, store) => {
    const profile = new ProfileStore('gl', store);
    expect(profile.save()).toBe(false);
    expect(profile.addResult('peirao-vello', 'normal', 110, 35)).toEqual({ race: true, lap: true });
    expect(profile.profile.records['peirao-vello'].normal).toEqual({ race: 110, lap: 35 });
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
    expect(records['peirao-vello'].hard).toEqual({ race: null, lap: 31 });
  });

  it('opens a profile saved before there were touch layouts or gamepads', () => {
    const { settings } = defaultProfile('es');
    const { language, difficulty, volume, muted, quality, camera, motion } = settings;
    const old = { language, difficulty, volume, muted, quality, camera, motion };
    const text = JSON.stringify({ settings: { ...old, volume: 0.25 }, records: { easy: { race: 90, lap: 29 } } });
    const profile = parseProfile(text, 'gl');
    expect(profile.settings).toEqual({ ...settings, volume: 0.25 });
    expect(profile.records['peirao-vello'].easy).toEqual({ race: 90, lap: 29 });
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

  it('keeps the settings, records and gamepads of a profile saved before there was a garage', () => {
    const old = {
      settings: { ...defaultProfile('es').settings, hour: undefined, sky: undefined, difficulty: 'hard', volume: 0.3 },
      records: { easy: { race: 101, lap: 32 }, normal: { race: null, lap: null }, hard: { race: 97.5, lap: 30.1 } },
      gamepads: [{ id: 'pad', bindings: { brake: { kind: 'button', index: 2 } } }],
    };
    const profile = parseProfile(JSON.stringify(old), 'gl');
    expect(profile.settings).toEqual({ ...defaultProfile('es').settings, difficulty: 'hard', volume: 0.3 });
    expect(profile.records).toEqual({ ...defaultProfile('es').records, 'peirao-vello': old.records });
    expect(profile.gamepads).toEqual(old.gamepads);
    expect(profile.garage).toEqual(PLAYER_ENTRANT);
  });

  it('remembers the garage, the hour, the sky and the vehicle of each record', () => {
    const store = memoryStore();
    const first = new ProfileStore('gl', store);
    first.profile.garage = {
      car: { vehicle: 'pota', paint: PAINTS.blue, stripe: 'cob', stripePaint: PAINTS.pink, trim: PAINTS.foam, number: 42 },
      driver: { name: 'Noa', helmet: 'halves', helmetPaint: PAINTS.red, helmetAccent: PAINTS.maize, suit: PAINTS.green },
    };
    Object.assign(first.profile.settings, { hour: 'dawn', sky: 'random' });
    first.addResult('peirao-vello', 'easy', 100, 33, 'pota');
    first.addResult('peirao-vello', 'easy', 104, 32, 'carro');
    const { profile } = new ProfileStore('gl', store);
    expect(profile).toEqual(first.profile);
    expect(profile.records['peirao-vello'].easy).toEqual({ race: 100, lap: 32, raceVehicle: 'pota', lapVehicle: 'carro' });
  });

  it('loses only the broken block, not the rest', () => {
    const records = { easy: { race: 90, lap: 29 } };
    const profile = parseProfile(JSON.stringify({ garage: 'x', settings: { hour: 'noon', sky: 'snow' }, records }), 'gl');
    expect(profile.garage).toEqual(PLAYER_ENTRANT);
    expect(profile.settings).toMatchObject({ hour: 'usual', sky: 'snow' });
    expect(profile.records['peirao-vello'].easy).toEqual({ race: 90, lap: 29 });
    const broken = parseProfile(JSON.stringify({ garage: { car: { vehicle: 'dorna' } }, records: 5, gamepads: 3 }), 'gl');
    expect(broken.garage).toEqual({ ...PLAYER_ENTRANT, car: { ...PLAYER_ENTRANT.car, vehicle: 'dorna' } });
  });

  it('keeps the best times of each track apart, and which track was chosen', () => {
    const store = memoryStore();
    const first = new ProfileStore('gl', store);
    first.profile.settings.track = 'bertoa';
    expect(first.addResult('peirao-vello', 'easy', 100, 33)).toEqual({ race: true, lap: true });
    expect(first.addResult('bertoa', 'easy', 120, 38)).toEqual({ race: true, lap: true });
    const { profile } = new ProfileStore('gl', store);
    expect(profile.settings.track).toBe('bertoa');
    expect(profile.records['peirao-vello'].easy).toEqual({ race: 100, lap: 33 });
    expect(profile.records.bertoa.easy).toEqual({ race: 120, lap: 38 });
    expect(profile.records['estrada-do-cabo'].easy).toEqual({ race: null, lap: null });
  });

  it('loses only the records of the track that is broken, and does not race on tracks it does not know', () => {
    const records = { bertoa: 'x', 'estrada-do-cabo': { hard: { race: 88, lap: 28 } }, moon: { easy: { race: 1, lap: 1 } } };
    const profile = parseProfile(JSON.stringify({ settings: { track: 'moon' }, records }), 'gl');
    expect(profile.settings.track).toBe('peirao-vello');
    expect(profile.records.bertoa).toEqual(defaultProfile('gl').records.bertoa);
    expect(profile.records['estrada-do-cabo'].hard).toEqual({ race: 88, lap: 28 });
    expect(Object.keys(profile.records)).toEqual(Object.keys(defaultProfile('gl').records));
  });

  describe('saved by a later version', () => {
    const moon = { easy: { race: 90, lap: 29, ghost: [1, 2] } };
    const cups = { gold: ['moon'], seen: 3 };

    function reopened(saved: object): Record<string, Record<string, unknown>> {
      const store = memoryStore();
      store.setItem('fume-de-carozo:profile', JSON.stringify(saved));
      new ProfileStore('gl', store).addResult('bertoa', 'easy', 100, 33);
      return JSON.parse(store.getItem('fume-de-carozo:profile')!) as Record<string, Record<string, unknown>>;
    }

    it('keeps the tracks, the settings and the blocks that it does not understand when it saves', () => {
      const again = reopened({ settings: { volume: 0.3, haptics: 'strong' }, records: { moon }, cups });
      expect(again.records.moon).toEqual(moon);
      expect(again.records.bertoa).toMatchObject({ easy: { race: 100, lap: 33 } });
      expect(again.settings).toMatchObject({ volume: 0.3, haptics: 'strong' });
      expect(again.cups).toEqual(cups);
    });

    it('does not keep the old shape of the records twice', () => {
      expect(Object.keys(reopened({ records: { easy: { race: 90, lap: 29 } } }).records)).toEqual(Object.keys(defaultProfile('gl').records));
    });

    it('does not keep more than what fits, and never loses what it understands', () => {
      const again = reopened({ records: { moon }, diary: 'x'.repeat(50_000), cups });
      expect(again.diary).toBeUndefined();
      expect(again.cups).toEqual(cups);
      expect(again.records.moon).toEqual(moon);
    });
  });
});
