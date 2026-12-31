import type { TrackId } from '../../../sim/track/types';
import type { WorldPlan } from '../worldPlan';
import { bertoaWorld } from './bertoa';
import { estradaDoCaboWorld } from './estradaDoCabo';
import { peiraoVelloWorld } from './peiraoVello';

export const WORLD_PLANS: Record<TrackId, WorldPlan> = {
  'peirao-vello': peiraoVelloWorld,
  bertoa: bertoaWorld,
  'estrada-do-cabo': estradaDoCaboWorld,
};
