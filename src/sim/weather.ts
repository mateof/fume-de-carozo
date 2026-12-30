export const WEATHERS = ['clear', 'drizzle', 'storm', 'fog', 'snow', 'wind'] as const;

export type WeatherId = (typeof WEATHERS)[number];

export interface WeatherSpec {
  turn: number;
  brake: number;
  traction: number;
  grip: number;
  sight: number;
  gust: number;
  hold: 'wetHold' | 'snowHold' | null;
  puddles: boolean;
}

const REFERENCE: WeatherSpec = {
  turn: 1,
  brake: 1,
  traction: 1,
  grip: 1,
  sight: 1,
  gust: 0,
  hold: null,
  puddles: false,
};

export const WEATHER_SPECS: Record<WeatherId, WeatherSpec> = {
  clear: { ...REFERENCE, turn: 1.04, brake: 1.1, grip: 1.1 },
  drizzle: REFERENCE,
  storm: { ...REFERENCE, turn: 0.9, brake: 0.8, traction: 0.95, grip: 0.7, hold: 'wetHold', puddles: true },
  fog: { ...REFERENCE, turn: 0.97, sight: 0.55 },
  snow: { ...REFERENCE, turn: 0.82, brake: 0.65, traction: 0.9, grip: 0.55, hold: 'snowHold' },
  wind: { ...REFERENCE, turn: 0.96, grip: 0.9, gust: 3.5 },
};
