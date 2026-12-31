import { describe, expect, it } from 'vitest';
import { formatGap, formatTime } from '../../src/i18n/format';
import { LANGUAGES, MESSAGES, preferredLanguage } from '../../src/i18n/messages';
import { PAINT_NAMES } from '../../src/i18n/paints';
import { TRACK_NAMES, TRACK_PLACES } from '../../src/i18n/tracks';
import { VEHICLE_NAMES, VEHICLE_TEXTS } from '../../src/i18n/vehicles';
import { glyphFor } from '../../src/lettering/glyphs';

describe('messages', () => {
  it.each(LANGUAGES)('has every text written in %s', (language) => {
    expect(Object.keys(MESSAGES[language]).sort()).toEqual(Object.keys(MESSAGES.gl).sort());
    for (const [key, text] of Object.entries(MESSAGES[language])) {
      expect(text.trim(), key).not.toBe('');
      expect(text, key).not.toContain('\u2014');
    }
  });

  it.each(LANGUAGES)('can letter every text in %s with its own typeface', (language) => {
    const missing = [...new Set(Object.values(MESSAGES[language]).join('').toUpperCase())].filter(
      (character) => character !== ' ' && glyphFor(character) === undefined,
    );
    expect(missing).toEqual([]);
  });

  it('takes the first supported language of the browser', () => {
    expect(preferredLanguage(['fr-FR', 'gl-ES', 'en'])).toBe('gl');
    expect(preferredLanguage(['es-MX'])).toBe('es');
    expect(preferredLanguage(['en-GB'])).toBe('en');
    expect(LANGUAGES).toContain(preferredLanguage([]));
  });
});

describe('garage texts', () => {
  it.each(LANGUAGES)('describe every vehicle and paint in %s', (language) => {
    for (const { trait, line } of Object.values(VEHICLE_TEXTS[language])) {
      for (const text of [trait, line]) expect(text).toMatch(/^[^\u2014]+\.$/);
    }
    const paints = Object.values(PAINT_NAMES[language]);
    expect(new Set(paints).size).toBe(paints.length);
  });

  it('can letter the name of every vehicle with its own typeface', () => {
    const letters = [...Object.values(VEHICLE_NAMES).join('').replaceAll(' ', '')];
    expect(letters.filter((letter) => glyphFor(letter) === undefined)).toEqual([]);
  });
});

describe('track texts', () => {
  it('can letter the name of every track with its own typeface', () => {
    const letters = [...Object.values(TRACK_NAMES).join('').replaceAll(' ', '')];
    expect(letters.filter((letter) => glyphFor(letter) === undefined)).toEqual([]);
  });

  it.each(LANGUAGES)('say where every track is in %s', (language) => {
    expect(Object.keys(TRACK_PLACES[language])).toEqual(Object.keys(TRACK_NAMES));
    for (const place of Object.values(TRACK_PLACES[language])) expect(place).toMatch(/^[^\u2014]+[^.]$/);
  });
});

describe('formatTime', () => {
  it('writes minutes, seconds and hundredths', () => {
    expect(formatTime(0)).toBe('0:00.00');
    expect(formatTime(9.05)).toBe('0:09.05');
    expect(formatTime(97.333)).toBe('1:37.33');
    expect(formatTime(600)).toBe('10:00.00');
  });

  it('never rounds up to sixty seconds', () => {
    expect(formatTime(59.999)).toBe('0:59.99');
  });

  it('does not lose a hundredth to binary fractions', () => {
    expect(formatTime(1.15)).toBe('0:01.15');
    expect(formatTime(4.35)).toBe('0:04.35');
  });

  it('writes gaps with their sign', () => {
    expect(formatGap(1.5)).toBe('+1.50');
    expect(formatGap(-1)).toBe('+0.00');
  });
});
