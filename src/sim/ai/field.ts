import { createDriver, decideInput, type DriverState } from './driver';
import type { DrivingLines } from './drivingLine';
import { createSkills, skillFor, type Difficulty } from './skill';
import type { Track } from '../track/types';
import type { CarInput, RaceState } from '../types';

export const FIELD_SIZE = 8;
export const PLAYER_SLOT = 5;

export type DriverField = (DriverState | null)[];

export function createField(difficulty: Difficulty, seed: number, playerSlot: number | null): DriverField {
  const random = { seed: seed ^ 0x5f3759df };
  const rivals = playerSlot === null ? FIELD_SIZE : FIELD_SIZE - 1;
  const skills = createSkills(difficulty, rivals, random);
  let next = 0;
  return Array.from({ length: FIELD_SIZE }, (_, slot) =>
    slot === playerSlot ? null : createDriver(skills[next++], (seed + slot * 7919) | 0),
  );
}

export function createSubstitute(seed: number): DriverState {
  return createDriver(skillFor(0.5), seed);
}

export function fieldInputs(
  track: Track,
  lines: DrivingLines,
  state: RaceState,
  field: DriverField,
  playerInput: CarInput,
): CarInput[] {
  return field.map((driver, index) =>
    driver === null ? playerInput : decideInput(track, lines, state, driver, index),
  );
}
