import type { VehicleId } from '../sim/vehicles';

export type EngineFamily = 'racer' | 'diesel' | 'twoStroke' | 'electric' | 'oxen' | 'sail' | 'boil';

export interface EngineSound {
  low: OscillatorType;
  high: OscillatorType;
  interval: number;
  highShare: number;
  idle: number;
  top: number;
  darkest: number;
  brightest: number;
  resonance: number;
  pulse: number;
  pulseRate: number;
  geared: boolean;
  loudness: number;
}

export const ENGINE_SOUNDS: Record<EngineFamily, EngineSound> = {
  racer: { low: 'sawtooth', high: 'square', interval: 1.5, highShare: 0.32, idle: 46, top: 172, darkest: 320, brightest: 1500, resonance: 2.2, pulse: 0, pulseRate: 0, geared: true, loudness: 1 },
  diesel: { low: 'square', high: 'sawtooth', interval: 2.02, highShare: 0.4, idle: 30, top: 88, darkest: 240, brightest: 860, resonance: 3, pulse: 0.75, pulseRate: 0.25, geared: true, loudness: 1.05 },
  twoStroke: { low: 'sawtooth', high: 'square', interval: 2, highShare: 0.5, idle: 78, top: 305, darkest: 700, brightest: 3000, resonance: 1.6, pulse: 0.6, pulseRate: 0.25, geared: true, loudness: 0.7 },
  electric: { low: 'sine', high: 'triangle', interval: 3.01, highShare: 0.26, idle: 120, top: 640, darkest: 1500, brightest: 3400, resonance: 0.7, pulse: 0, pulseRate: 0, geared: false, loudness: 0.55 },
  oxen: { low: 'sine', high: 'sine', interval: 1, highShare: 0, idle: 40, top: 40, darkest: 200, brightest: 200, resonance: 0.7, pulse: 0, pulseRate: 0, geared: false, loudness: 0 },
  sail: { low: 'triangle', high: 'sawtooth', interval: 2, highShare: 0.2, idle: 38, top: 104, darkest: 260, brightest: 760, resonance: 1.2, pulse: 0.5, pulseRate: 0.25, geared: false, loudness: 0.85 },
  boil: { low: 'triangle', high: 'sine', interval: 2.5, highShare: 0.35, idle: 52, top: 118, darkest: 300, brightest: 980, resonance: 4, pulse: 0.35, pulseRate: 0.125, geared: false, loudness: 0.8 },
};

export const ENGINES: Record<VehicleId, { family: EngineFamily; pitch: number }> = {
  lura: { family: 'racer', pitch: 1 },
  centola: { family: 'racer', pitch: 0.78 },
  tractor: { family: 'diesel', pitch: 1 },
  furgoneta: { family: 'diesel', pitch: 1.24 },
  horreo: { family: 'diesel', pitch: 0.86 },
  tractorino: { family: 'twoStroke', pitch: 0.8 },
  carretilla: { family: 'twoStroke', pitch: 1.12 },
  motocarro: { family: 'twoStroke', pitch: 1 },
  elevadora: { family: 'electric', pitch: 1 },
  carro: { family: 'oxen', pitch: 1 },
  dorna: { family: 'sail', pitch: 1 },
  pota: { family: 'boil', pitch: 1 },
};
