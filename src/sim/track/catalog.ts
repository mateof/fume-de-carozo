import { bertoa } from './bertoa';
import { estradaDoCabo } from './estradaDoCabo';
import { malecon } from './malecon';
import { peiraoVello } from './peiraoVello';
import { riachuelo } from './riachuelo';
import { socalcos } from './socalcos';
import type { TrackDefinition, TrackId } from './types';

export const TRACKS: Record<TrackId, TrackDefinition> = {
  'peirao-vello': peiraoVello,
  bertoa,
  'estrada-do-cabo': estradaDoCabo,
  socalcos,
  riachuelo,
  malecon,
};
