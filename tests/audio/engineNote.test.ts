import { describe, expect, it } from 'vitest';
import { engineNote } from '../../src/audio/engineSound';

describe('engineNote', () => {
  it('climbs within a gear and drops when the next one goes in', () => {
    let previous = engineNote(0, 1, false);
    let shifts = 0;
    for (let speed = 0.5; speed <= 63; speed += 0.5) {
      const note = engineNote(speed, 1, false);
      if (note.gear > previous.gear) {
        shifts += 1;
        expect(note.revs).toBeLessThan(previous.revs);
      } else {
        expect(note.revs).toBeGreaterThanOrEqual(previous.revs);
      }
      previous = note;
    }
    expect(shifts).toBe(5);
  });

  it('races while the wheels are off the ground', () => {
    expect(engineNote(38, 1, true).revs).toBeGreaterThan(engineNote(38, 1, false).revs);
    expect(engineNote(38, 0, true).revs).toBe(engineNote(38, 0, false).revs);
  });

  it('idles in reverse instead of failing', () => {
    expect(engineNote(-10, 0, false)).toEqual(engineNote(0, 0, false));
  });
});
