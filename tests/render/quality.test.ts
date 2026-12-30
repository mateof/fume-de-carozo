import { describe, expect, it } from 'vitest';
import { firstGuess, QualityGovernor, type QualityLevel } from '../../src/render/quality';

function changesDuring(governor: QualityGovernor, frames: number, seconds: number): QualityLevel[] {
  const changes: QualityLevel[] = [];
  for (let frame = 0; frame < frames; frame++) {
    const lower = governor.observe(seconds);
    if (lower) changes.push(lower);
  }
  return changes;
}

describe('automatic quality', () => {
  it('stays put at sixty frames per second', () => {
    expect(changesDuring(new QualityGovernor('high'), 1000, 1 / 60)).toEqual([]);
  });

  it('goes down one step at a time while frames are slow, and stops at the lowest', () => {
    const governor = new QualityGovernor('high');
    expect(changesDuring(governor, 1000, 1 / 30)).toEqual(['medium', 'low']);
    expect(governor.level).toBe('low');
  });

  it('forgives an isolated pause', () => {
    const governor = new QualityGovernor('high');
    changesDuring(governor, 80, 1 / 60);
    expect(governor.observe(4)).toBeNull();
    expect(changesDuring(governor, 200, 1 / 60)).toEqual([]);
  });

  it('starts modestly on phones and small processors', () => {
    expect(firstGuess(true, 8)).toBe('medium');
    expect(firstGuess(false, 4)).toBe('low');
    expect(firstGuess(false, 10)).toBe('high');
  });
});
