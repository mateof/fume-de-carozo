import { createDriver, decideInput, type DriverState } from './driver';
import { type DrivingLines, paceRoutes, type Routes } from './drivingLine';
import { createSkills, skillFor, type Difficulty } from './skill';
import { handlingOf } from '../handling';
import type { Track } from '../track/types';
import type { CarInput, RaceState } from '../types';
import type { VehicleId } from '../vehicles';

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

export function paceField(routes: Routes, state: RaceState): DrivingLines[] {
  const paced = new Map<VehicleId, DrivingLines>();
  return state.cars.map(({ vehicle }) => {
    const lines = paced.get(vehicle) ?? paceRoutes(routes, handlingOf(vehicle, state.conditions.weather));
    paced.set(vehicle, lines);
    return lines;
  });
}

export function fieldInputs(
  track: Track,
  lines: readonly DrivingLines[],
  state: RaceState,
  field: DriverField,
  playerInput: CarInput,
): CarInput[] {
  return field.map((driver, index) =>
    driver === null ? playerInput : decideInput(track, lines[index], state, driver, index),
  );
}
