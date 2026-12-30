import { beforeEach, describe, expect, it } from 'vitest';
import { ceilingCurve, GameAudio } from '../../src/audio/GameAudio';
import { FakeAudioContext, installFakeAudio } from '../support/fakeAudio';

function unlockedAudio(): { audio: GameAudio; context: FakeAudioContext } {
  const audio = new GameAudio();
  audio.unlock();
  return { audio, context: FakeAudioContext.created[0] };
}

describe('GameAudio', () => {
  beforeEach(installFakeAudio);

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
});
