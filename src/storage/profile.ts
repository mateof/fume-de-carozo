import { HOUR_CHOICES, type HourChoice, SKY_CHOICES, type SkyChoice } from '../atmosphere/choices';
import type { Entrant } from '../garage/appearance';
import { parseGarage } from '../garage/parseGarage';
import type { CameraMode } from '../render/CameraRig';
import type { QualityChoice } from '../render/quality';
import { QUALITY_CHOICES } from '../render/quality';
import { type Bindings, parseBindings } from '../input/bindings';
import { LANGUAGES, type Language } from '../i18n/messages';
import { DIFFICULTIES, type Difficulty } from '../sim/ai/skill';
import { type VehicleId, VEHICLES } from '../sim/vehicles';

export type MotionChoice = 'auto' | 'on' | 'off';
export const MOTION_CHOICES: readonly MotionChoice[] = ['auto', 'on', 'off'];
export const CAMERA_CHOICES: readonly CameraMode[] = ['follow', 'north'];

export type SteeringChoice = 'arrows' | 'stick';
export type AcceleratorChoice = 'auto' | 'pedals';
export type TouchPadChoice = 'auto' | 'always' | 'never';
export type ScreenChoice = 'auto' | 'landscape';
export const STEERING_CHOICES: readonly SteeringChoice[] = ['arrows', 'stick'];
export const ACCELERATOR_CHOICES: readonly AcceleratorChoice[] = ['auto', 'pedals'];
export const TOUCH_PAD_CHOICES: readonly TouchPadChoice[] = ['auto', 'always', 'never'];
export const SCREEN_CHOICES: readonly ScreenChoice[] = ['auto', 'landscape'];

export interface Settings {
  language: Language;
  difficulty: Difficulty;
  volume: number;
  muted: boolean;
  quality: QualityChoice;
  camera: CameraMode;
  motion: MotionChoice;
  steering: SteeringChoice;
  accelerator: AcceleratorChoice;
  touchPad: TouchPadChoice;
  screen: ScreenChoice;
  hour: HourChoice;
  sky: SkyChoice;
}

export interface SavedGamepad {
  id: string;
  bindings: Bindings;
}

export interface Records {
  race: number | null;
  lap: number | null;
  raceVehicle?: VehicleId;
  lapVehicle?: VehicleId;
}

export interface Profile {
  settings: Settings;
  records: Record<Difficulty, Records>;
  gamepads: SavedGamepad[];
  garage: Entrant;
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
      steering: 'arrows',
      accelerator: 'auto',
      touchPad: 'auto',
      screen: 'auto',
      hour: 'usual',
      sky: 'usual',
    },
    records: { easy: empty(), normal: empty(), hard: empty() },
    gamepads: [],
    garage: parseGarage(null),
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

function parseRecords(entry: Record<string, unknown>): Records {
  const vehicle = (value: unknown): VehicleId | undefined => VEHICLES.find((id) => id === value);
  return {
    race: positiveOrNull(entry.race),
    lap: positiveOrNull(entry.lap),
    raceVehicle: vehicle(entry.raceVehicle),
    lapVehicle: vehicle(entry.lapVehicle),
  };
}

function parseGamepads(value: unknown): SavedGamepad[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry: unknown) => {
    if (!isObject(entry) || typeof entry.id !== 'string') return [];
    const bindings = parseBindings(entry.bindings);
    return Object.keys(bindings).length > 0 ? [{ id: entry.id, bindings }] : [];
  });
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
    steering: oneOf(settings.steering, STEERING_CHOICES, base.steering),
    accelerator: oneOf(settings.accelerator, ACCELERATOR_CHOICES, base.accelerator),
    touchPad: oneOf(settings.touchPad, TOUCH_PAD_CHOICES, base.touchPad),
    screen: oneOf(settings.screen, SCREEN_CHOICES, base.screen),
    hour: oneOf(settings.hour, HOUR_CHOICES, base.hour),
    sky: oneOf(settings.sky, SKY_CHOICES, base.sky),
  };
  const records = isObject(saved.records) ? saved.records : {};
  for (const difficulty of DIFFICULTIES) {
    const entry = records[difficulty];
    if (isObject(entry)) profile.records[difficulty] = parseRecords(entry);
  }
  profile.gamepads = parseGamepads(saved.gamepads);
  profile.garage = parseGarage(saved.garage);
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

  bindingsFor(id: string): Bindings | null {
    return this.profile.gamepads.find((gamepad) => gamepad.id === id)?.bindings ?? null;
  }

  saveBindings(id: string, bindings: Bindings): void {
    this.profile.gamepads = [...this.profile.gamepads.filter((gamepad) => gamepad.id !== id), { id, bindings }];
    this.save();
  }

  addResult(
    difficulty: Difficulty,
    race: number,
    lap: number | null,
    vehicle?: VehicleId,
  ): { race: boolean; lap: boolean } {
    const records = this.profile.records[difficulty];
    const betterRace = records.race === null || race < records.race;
    const betterLap = lap !== null && (records.lap === null || lap < records.lap);
    if (betterRace) Object.assign(records, { race, raceVehicle: vehicle });
    if (betterLap) Object.assign(records, { lap, lapVehicle: vehicle });
    if (betterRace || betterLap) this.save();
    return { race: betterRace, lap: betterLap };
  }
}
