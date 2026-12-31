import type { TrackId } from '../sim/track/types';
import { type WeatherId, WEATHERS } from '../sim/weather';
import { type HourId, HOURS } from './hours';

const OPEN_CHOICES = ['usual', 'random'] as const;

export const HOUR_CHOICES = [...OPEN_CHOICES, ...HOURS] as const;
export const SKY_CHOICES = [...OPEN_CHOICES, ...WEATHERS] as const;

export type HourChoice = (typeof HOUR_CHOICES)[number];
export type SkyChoice = (typeof SKY_CHOICES)[number];

export interface Conditions {
  hour: HourId;
  weather: WeatherId;
}

export const USUAL_CONDITIONS: Record<TrackId, Conditions> = {
  'peirao-vello': { hour: 'night', weather: 'drizzle' },
  bertoa: { hour: 'night', weather: 'clear' },
  'estrada-do-cabo': { hour: 'dusk', weather: 'wind' },
  socalcos: { hour: 'dawn', weather: 'fog' },
  riachuelo: { hour: 'dusk', weather: 'clear' },
  malecon: { hour: 'day', weather: 'clear' },
};

export const HAS_DUNES: Record<TrackId, boolean> = {
  'peirao-vello': true,
  bertoa: false,
  'estrada-do-cabo': false,
  socalcos: false,
  riachuelo: false,
  malecon: false,
};

export function isUsual(usual: Conditions, hour: HourChoice, sky: SkyChoice): boolean {
  return (hour === 'usual' || hour === usual.hour) && (sky === 'usual' || sky === usual.weather);
}

function settle<T extends string>(choice: T | 'usual' | 'random', usual: T, options: readonly T[], random: () => number): T {
  if (choice === 'usual') return usual;
  return choice === 'random' ? options[Math.floor(random() * options.length)] : (choice as T);
}

export function chooseConditions(track: TrackId, hour: HourChoice, sky: SkyChoice, random: () => number): Conditions {
  const usual = USUAL_CONDITIONS[track];
  return {
    hour: settle(hour, usual.hour, HOURS, random),
    weather: settle(sky, usual.weather, WEATHERS, random),
  };
}
