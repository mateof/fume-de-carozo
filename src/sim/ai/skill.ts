import { clamp, lerp } from '../math';
import { nextRandom, type RandomSource } from '../random';

export type Difficulty = 'easy' | 'normal' | 'hard';

export const DIFFICULTIES: readonly Difficulty[] = ['easy', 'normal', 'hard'];

export interface DriverSkill {
  throttle: number;
  cornering: number;
  drift: number;
  turboReserve: number;
  shortcut: number;
  wander: number;
  awareness: number;
}

const RANGES: Record<Difficulty, { from: number; to: number }> = {
  easy: { from: 0, to: 0.26 },
  normal: { from: 0.26, to: 0.62 },
  hard: { from: 0.64, to: 1 },
};

export function skillFor(level: number): DriverSkill {
  const talent = clamp(level, 0, 1);
  return {
    throttle: lerp(0.74, 1, Math.min(talent * 1.25, 1)),
    cornering: lerp(0.72, 1, talent),
    drift: talent,
    turboReserve: lerp(0.75, 0.2, talent),
    shortcut: clamp((talent - 0.45) * 1.3, 0, 0.7),
    wander: lerp(1.3, 0.15, talent),
    awareness: lerp(0.55, 1, talent),
  };
}

export function createSkills(difficulty: Difficulty, count: number, random: RandomSource): DriverSkill[] {
  const { from, to } = RANGES[difficulty];
  const levels = Array.from({ length: count }, (_, i) => lerp(to, from, count > 1 ? i / (count - 1) : 0));
  for (let i = levels.length - 1; i > 0; i--) {
    const j = Math.max(0, i - Math.floor(nextRandom(random) * 3));
    [levels[i], levels[j]] = [levels[j], levels[i]];
  }
  return levels.map(skillFor);
}
