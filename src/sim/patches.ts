import type { Handling } from './handling';
import { clamp, wrap } from './math';
import type { PatchDefinition, Tide, Track } from './track/types';
import { SWELL } from './tuning';
import type { Placement } from './types';

export function sinceStrike({ period, phase }: Tide, time: number): number {
  return wrap(time + phase * period, period);
}

export function swellAt({ period, phase }: Tide, time: number): number {
  const left = period - sinceStrike({ period, phase, wet: 0 }, time);
  return clamp(1 - left / SWELL.notice, 0, 1);
}

export function isPatchActive({ tide }: PatchDefinition, time: number): boolean {
  return !tide || sinceStrike(tide, time) < tide.wet;
}

export function covers(patch: PatchDefinition, { road, distance, lateral }: Omit<Placement, 'index'>): boolean {
  return (
    patch.road === road &&
    distance >= patch.from &&
    distance <= patch.to &&
    Math.abs(lateral - patch.lateral) <= patch.width / 2
  );
}

export function patchUnder(track: Pick<Track, 'definition'>, place: Placement, time: number): PatchDefinition | null {
  return track.definition.patches.find((patch) => covers(patch, place) && isPatchActive(patch, time)) ?? null;
}

export function handlingOn(track: Track, place: Placement, handling: Handling, time: number): Handling {
  const patch = patchUnder(track, place, time);
  return patch && handling.patches ? handling.patches[patch.kind] : handling;
}
