import { type Conditions, type HourChoice, isUsual, type SkyChoice } from '../atmosphere/choices';
import type { Messages } from '../i18n/messages';

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

export function conditionsText(messages: Messages, usual: Conditions, hour: HourChoice, sky: SkyChoice): string {
  if (hour === 'random' && sky === 'random') return messages.random;
  const hourText = messages[hour === 'usual' ? usual.hour : hour];
  const skyText = messages[sky === 'usual' ? usual.weather : sky];
  if (hour === 'random') return `${messages.hour}: ${lowerFirst(hourText)}, ${lowerFirst(skyText)}`;
  if (sky === 'random') return `${hourText}, ${lowerFirst(messages.sky)}: ${lowerFirst(skyText)}`;
  return `${hourText}, ${lowerFirst(skyText)}`;
}

export function recordsText(messages: Messages, usual: Conditions, hour: HourChoice, sky: SkyChoice): string {
  return isUsual(usual, hour, sky) ? messages.onlyUsual : messages.notUsual;
}
