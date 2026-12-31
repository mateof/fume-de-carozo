import type { TrackId } from '../../../sim/track/types';
import type { WorldPlan } from '../worldPlan';
import { bertoaWorld } from './bertoa';
import { estradaDoCaboWorld } from './estradaDoCabo';
import { maleconWorld } from './malecon';
import { peiraoVelloWorld } from './peiraoVello';
import { riachueloWorld } from './riachuelo';
import { socalcosWorld } from './socalcos';

export const WORLD_PLANS: Record<TrackId, WorldPlan> = {
  'peirao-vello': peiraoVelloWorld,
  bertoa: bertoaWorld,
  'estrada-do-cabo': estradaDoCaboWorld,
  socalcos: socalcosWorld,
  riachuelo: riachueloWorld,
  malecon: maleconWorld,
};
