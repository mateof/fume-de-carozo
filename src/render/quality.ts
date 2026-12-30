export type QualityLevel = 'low' | 'medium' | 'high';
export type QualityChoice = QualityLevel | 'auto';

export const QUALITY_CHOICES: readonly QualityChoice[] = ['auto', 'low', 'medium', 'high'];

export interface QualityPreset {
  pixelRatio: number;
  shadowSize: number;
  bloom: boolean;
  samples: number;
  effects: number;
  rain: number;
}

export const QUALITY_PRESETS: Record<QualityLevel, QualityPreset> = {
  low: { pixelRatio: 1, shadowSize: 0, bloom: false, samples: 0, effects: 0.4, rain: 0.35 },
  medium: { pixelRatio: 1.5, shadowSize: 1024, bloom: true, samples: 0, effects: 0.7, rain: 0.7 },
  high: { pixelRatio: 2, shadowSize: 2048, bloom: true, samples: 4, effects: 1, rain: 1 },
};

const LOWER: Record<QualityLevel, QualityLevel | null> = { high: 'medium', medium: 'low', low: null };
const WINDOW_FRAMES = 90;
const SLOW_FRAME = 1 / 48;
const IGNORED_FRAME = 0.25;

export function firstGuess(coarsePointer: boolean, cores: number): QualityLevel {
  if (cores <= 4) return 'low';
  return coarsePointer ? 'medium' : 'high';
}

export class QualityGovernor {
  private frames = 0;
  private elapsed = 0;

  constructor(private current: QualityLevel) {}

  get level(): QualityLevel {
    return this.current;
  }

  observe(frameSeconds: number): QualityLevel | null {
    if (frameSeconds > IGNORED_FRAME) return null;
    this.frames += 1;
    this.elapsed += frameSeconds;
    if (this.frames < WINDOW_FRAMES) return null;
    const average = this.elapsed / this.frames;
    this.frames = 0;
    this.elapsed = 0;
    const lower = LOWER[this.current];
    if (average <= SLOW_FRAME || lower === null) return null;
    this.current = lower;
    return lower;
  }
}
