import type { RaceState } from './types';

export function standings(state: RaceState): number[] {
  return state.cars
    .map((_, index) => index)
    .sort((a, b) => {
      const first = state.cars[a];
      const second = state.cars[b];
      if (first.finishedAt !== null && second.finishedAt !== null) return first.finishedAt - second.finishedAt;
      if (first.finishedAt !== null) return -1;
      if (second.finishedAt !== null) return 1;
      return second.progress - first.progress || a - b;
    });
}

export function positionOf(state: RaceState, car: number): number {
  return standings(state).indexOf(car) + 1;
}
