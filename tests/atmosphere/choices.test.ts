import { describe, expect, it } from 'vitest';
import { chooseConditions, isUsual } from '../../src/atmosphere/choices';
import { HOURS } from '../../src/atmosphere/hours';
import { setUpRace } from '../../src/game/RaceSetup';
import { MESSAGES } from '../../src/i18n/messages';
import { WEATHERS } from '../../src/sim/weather';
import { defaultProfile } from '../../src/storage/profile';
import { conditionsText } from '../../src/ui/conditionsText';

const usual = { hour: 'night', weather: 'drizzle' } as const;

describe('conditions of a quick race', () => {
  it('are the usual ones of the track unless others are chosen', () => {
    expect(chooseConditions('peirao-vello', 'usual', 'usual', () => 0.99)).toEqual(usual);
    expect(chooseConditions('peirao-vello', 'dusk', 'snow', () => 0)).toEqual({ hour: 'dusk', weather: 'snow' });
  });

  it('can be any of them at random', () => {
    const at = (share: number) => chooseConditions('peirao-vello', 'random', 'random', () => share);
    expect(new Set(HOURS.map((_, index) => at((index + 0.5) / HOURS.length).hour))).toEqual(new Set(HOURS));
    expect(new Set(WEATHERS.map((_, index) => at((index + 0.5) / WEATHERS.length).weather))).toEqual(new Set(WEATHERS));
  });

  it('count for the records when they are the usual ones, also if they were picked by hand', () => {
    expect(isUsual(usual, 'usual', 'usual')).toBe(true);
    expect(isUsual(usual, 'night', 'drizzle')).toBe(true);
    expect(isUsual(usual, 'usual', 'drizzle')).toBe(true);
    expect(isUsual(usual, 'day', 'usual')).toBe(false);
    expect(isUsual(usual, 'night', 'fog')).toBe(false);
  });

  it('never count for the records at random, not even when chance gives the usual ones', () => {
    const settings = { hour: 'random', sky: 'random', difficulty: 'easy' } as const;
    const profile = { ...defaultProfile('gl'), settings: { ...defaultProfile('gl').settings, ...settings } };
    const lucky = setUpRace('peirao-vello', profile, () => 0);
    expect(isUsual(usual, 'random', 'usual')).toBe(false);
    expect(isUsual(usual, 'night', 'random')).toBe(false);
    expect(HOURS[0]).toBe(lucky.hour);
    expect(lucky.countsForRecords).toBe(false);
  });

  it('are written with their names, also when chance decides', () => {
    const text = (hour: 'usual' | 'random' | 'day', sky: 'usual' | 'random' | 'wind') =>
      conditionsText(MESSAGES.gl, 'peirao-vello', usual, hour, sky);
    expect(text('usual', 'usual')).toBe('Noite, chuvia miúda');
    expect(text('day', 'wind')).toBe('Día, vento con area');
    expect(conditionsText(MESSAGES.gl, 'estrada-do-cabo', usual, 'day', 'wind')).toBe('Día, vento');
    expect(text('random', 'random')).toBe('Ao chou');
    expect(text('random', 'usual')).toBe('Hora: ao chou, chuvia miúda');
    expect(text('day', 'random')).toBe('Día, ceo: ao chou');
  });
});
