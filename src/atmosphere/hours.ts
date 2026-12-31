export const HOURS = ['night', 'dawn', 'day', 'dusk'] as const;

export type HourId = (typeof HOURS)[number];
