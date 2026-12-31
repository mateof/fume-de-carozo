import { chooseConditions, type Conditions, isUsual, USUAL_CONDITIONS } from '../atmosphere/choices';
import type { Entrant } from '../garage/appearance';
import { gridWith, vehiclesOf } from '../garage/grid';
import type { Difficulty } from '../sim/ai/skill';
import type { TrackId } from '../sim/track/types';
import type { Profile } from '../storage/profile';
import type { SessionOptions } from './RaceSession';

export interface RaceSetup extends Conditions {
  entrants: Entrant[];
  difficulty: Difficulty;
  countsForRecords: boolean;
}

export function setUpRace(track: TrackId, { settings, garage }: Profile, random = Math.random): RaceSetup {
  const { hour, sky, difficulty } = settings;
  return {
    ...chooseConditions(track, hour, sky, random),
    entrants: gridWith(garage),
    difficulty,
    countsForRecords: isUsual(USUAL_CONDITIONS[track], hour, sky),
  };
}

export function newSeed(): number {
  return Math.floor(Math.random() * 0x7fffffff);
}

export function sessionOptions({ entrants, weather, difficulty }: RaceSetup): SessionOptions {
  return { difficulty, seed: newSeed(), withPlayer: true, vehicles: vehiclesOf(entrants), weather, windSeed: newSeed() };
}
