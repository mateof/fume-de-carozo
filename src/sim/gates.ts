import { angleDelta, clamp, TAU } from './math';
import { mainDistanceOf, poseAt } from './track/locate';
import type { Track } from './track/types';
import type { CarState, RaceState } from './types';

export function gateCrossing(
  track: Track,
  gate: number,
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
): number | null {
  const pose = poseAt(track.main, track.definition.gates[gate]);
  const before = (fromX - pose.x) * pose.tx + (fromZ - pose.z) * pose.tz;
  const after = (toX - pose.x) * pose.tx + (toZ - pose.z) * pose.tz;
  if (before >= 0 || after < 0) return null;
  const share = before / (before - after);
  const x = fromX + (toX - fromX) * share;
  const z = fromZ + (toZ - fromZ) * share;
  const lateral = -(x - pose.x) * pose.tz + (z - pose.z) * pose.tx;
  return Math.abs(lateral) <= pose.halfWidth + track.main.verge + 1 ? share : null;
}

export function passedDistance(track: Track, car: CarState): number {
  const { gates } = track.definition;
  if (car.nextGate === 0) return (car.lap - 1) * track.main.length + gates[gates.length - 1];
  return (car.lap - 1) * track.main.length + gates[car.nextGate - 1];
}

export function upcomingDistance(track: Track, car: CarState): number {
  const { gates } = track.definition;
  if (car.nextGate === 0) return car.lap * track.main.length;
  return (car.lap - 1) * track.main.length + gates[car.nextGate];
}

function advanceAlong(track: Track, car: CarState): void {
  const perMetre = TAU / track.main.length;
  const local = mainDistanceOf(track, car.place);
  car.travelled += angleDelta(car.travelled * perMetre, local * perMetre) / perMetre;
}

export function updateProgress(track: Track, car: CarState): void {
  advanceAlong(track, car);
  car.progress = clamp(car.travelled, passedDistance(track, car), upcomingDistance(track, car));
}

function forgetLapsDrivenBackwards(track: Track, car: CarState): void {
  const { length } = track.main;
  car.travelled += Math.round((passedDistance(track, car) - car.travelled) / length) * length;
}

export function passGates(
  track: Track,
  state: RaceState,
  index: number,
  fromX: number,
  fromZ: number,
  tickDuration: number,
): void {
  const car = state.cars[index];
  const share = gateCrossing(track, car.nextGate, fromX, fromZ, car.x, car.z);
  if (share !== null) {
    const gate = car.nextGate;
    car.nextGate = (gate + 1) % track.definition.gates.length;
    if (gate === 0) crossFinishLine(state, index, state.time + share * tickDuration);
    forgetLapsDrivenBackwards(track, car);
  }
  updateProgress(track, car);
}

function crossFinishLine(state: RaceState, index: number, time: number): void {
  const car = state.cars[index];
  if (car.lap > 0 && car.finishedAt === null) {
    const lapTime = time - car.lapStartedAt;
    const best = car.bestLap === null || lapTime < car.bestLap;
    if (best) car.bestLap = lapTime;
    state.events.push({ type: 'lap', car: index, lap: car.lap, time: lapTime, best });
  }
  car.lapStartedAt = car.lap === 0 ? 0 : time;
  car.lap += 1;
  if (car.lap > state.laps && car.finishedAt === null) {
    car.finishedAt = time;
    state.events.push({ type: 'finish', car: index });
  }
}
