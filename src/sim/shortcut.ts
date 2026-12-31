import type { Handling } from './handling';
import type { Track } from './track/types';
import { TURBO } from './tuning';

export function recommendedTurbo(track: Track, handling: Handling): number {
  return track.definition.shortcut.minTurbo * (handling.turboDrain / TURBO.drain);
}
