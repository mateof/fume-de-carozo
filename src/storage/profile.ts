import type { CameraMode } from '../render/CameraRig';
import type { QualityChoice } from '../render/quality';
import { QUALITY_CHOICES } from '../render/quality';
import { LANGUAGES, type Language } from '../i18n/messages';
import { DIFFICULTIES, type Difficulty } from '../sim/ai/skill';

export type MotionChoice = 'auto' | 'on' | 'off';
export const MOTION_CHOICES: readonly MotionChoice[] = ['auto', 'on', 'off'];
export const CAMERA_CHOICES: readonly CameraMode[] = ['follow', 'north'];

export interface Settings {
  language: Language;
  difficulty: Difficulty;
  volume: number;
  muted: boolean;
  quality: QualityChoice;
  camera: CameraMode;
  motion: MotionChoice;
}

export interface Records {
  race: number | null;
  lap: number | null;
}

export interface Profile {
  settings: Settings;
  records: Record<Difficulty, Records>;
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const STORAGE_KEY = 'fume-de-carozo:profile';

export function defaultProfile(language: Language): Profile {
  const empty = (): Records => ({ race: null, lap: null });
  return {
    settings: {
      language,
      difficulty: 'easy',
      volume: 0.7,
      muted: false,
      quality: 'auto',
      camera: 'follow',
      motion: 'auto',
    },
    records: { easy: empty(), normal: empty(), hard: empty() },
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function oneOf<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return options.find((option) => option === value) ?? fallback;
}

function positiveOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

export function parseProfile(text: string | null, language: Language): Profile {
  const profile = defaultProfile(language);
  if (text === null) return profile;
  let saved: unknown;
  try {
    saved = JSON.parse(text);
  } catch {
    return profile;
  }
  if (!isObject(saved)) return profile;
  const settings = isObject(saved.settings) ? saved.settings : {};
  const base = profile.settings;
  profile.settings = {
    language: oneOf(settings.language, LANGUAGES, base.language),
    difficulty: oneOf(settings.difficulty, DIFFICULTIES, base.difficulty),
    volume:
      typeof settings.volume === 'number' && settings.volume >= 0 && settings.volume <= 1
        ? settings.volume
        : base.volume,
    muted: settings.muted === true,
    quality: oneOf(settings.quality, QUALITY_CHOICES, base.quality),
    camera: oneOf(settings.camera, CAMERA_CHOICES, base.camera),
    motion: oneOf(settings.motion, MOTION_CHOICES, base.motion),
  };
  const records = isObject(saved.records) ? saved.records : {};
  for (const difficulty of DIFFICULTIES) {
    const entry = records[difficulty];
    if (!isObject(entry)) continue;
    profile.records[difficulty] = { race: positiveOrNull(entry.race), lap: positiveOrNull(entry.lap) };
  }
  return profile;
}

function browserStore(): KeyValueStore | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export class ProfileStore {
  readonly profile: Profile;

  constructor(
    language: Language,
    private readonly store: KeyValueStore | null = browserStore(),
  ) {
    this.profile = parseProfile(this.read(), language);
  }

  private read(): string | null {
    try {
      return this.store?.getItem(STORAGE_KEY) ?? null;
    } catch {
      return null;
    }
  }

  save(): boolean {
    if (!this.store) return false;
    try {
      this.store.setItem(STORAGE_KEY, JSON.stringify(this.profile));
      return true;
    } catch {
      return false;
    }
  }

  addResult(difficulty: Difficulty, race: number, lap: number | null): { race: boolean; lap: boolean } {
    const records = this.profile.records[difficulty];
    const betterRace = records.race === null || race < records.race;
    const betterLap = lap !== null && (records.lap === null || lap < records.lap);
    if (betterRace) records.race = race;
    if (betterLap) records.lap = lap;
    if (betterRace || betterLap) this.save();
    return { race: betterRace, lap: betterLap };
  }
}
