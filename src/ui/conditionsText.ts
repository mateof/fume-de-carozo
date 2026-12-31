import { type Conditions, type HourChoice, isUsual, type SkyChoice } from '../atmosphere/choices';
import type { Messages } from '../i18n/messages';
import type { TrackId } from '../sim/track/types';
import type { WeatherId } from '../sim/weather';

const TRACKS_WITH_DUNES: readonly TrackId[] = ['peirao-vello'];

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

export function skyTexts(messages: Messages, track: TrackId): Record<WeatherId, string> {
  return { ...messages, wind: TRACKS_WITH_DUNES.includes(track) ? messages.sandyWind : messages.wind };
}

export function conditionsText(
  messages: Messages,
  track: TrackId,
  usual: Conditions,
  hour: HourChoice,
  sky: SkyChoice,
): string {
  if (hour === 'random' && sky === 'random') return messages.random;
  const hourText = messages[hour === 'usual' ? usual.hour : hour];
  const weather = sky === 'usual' ? usual.weather : sky;
  const skyText = weather === 'random' ? messages.random : skyTexts(messages, track)[weather];
  if (hour === 'random') return `${messages.hour}: ${lowerFirst(hourText)}, ${lowerFirst(skyText)}`;
  if (sky === 'random') return `${hourText}, ${lowerFirst(messages.sky)}: ${lowerFirst(skyText)}`;
  return `${hourText}, ${lowerFirst(skyText)}`;
}

export function recordsText(messages: Messages, hour: HourChoice, sky: SkyChoice): string {
  return isUsual(hour, sky) ? messages.onlyUsual : messages.notUsual;
}
