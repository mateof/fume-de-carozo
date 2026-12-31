import { bertoa } from './bertoa';
import { estradaDoCabo } from './estradaDoCabo';
import { peiraoVello } from './peiraoVello';
import type { TrackDefinition, TrackId } from './types';

export const TRACKS: Record<TrackId, TrackDefinition> = {
  'peirao-vello': peiraoVello,
  bertoa,
  'estrada-do-cabo': estradaDoCabo,
};
