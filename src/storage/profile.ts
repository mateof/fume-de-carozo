import { HOUR_CHOICES, type HourChoice, SKY_CHOICES, type SkyChoice } from '../atmosphere/choices';
import type { Entrant } from '../garage/appearance';
import { parseGarage } from '../garage/parseGarage';
import type { CameraMode } from '../render/CameraRig';
import type { QualityChoice } from '../render/quality';
import { QUALITY_CHOICES } from '../render/quality';
import { type Bindings, parseBindings } from '../input/bindings';
import { LANGUAGES, type Language } from '../i18n/messages';
import { DIFFICULTIES, type Difficulty } from '../sim/ai/skill';
import { TRACK_IDS, type TrackId } from '../sim/track/types';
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
  track: TrackId;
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

export type TrackRecords = Record<Difficulty, Records>;

export interface Profile {
  settings: Settings;
  records: Record<TrackId, TrackRecords>;
  gamepads: SavedGamepad[];
  garage: Entrant;
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const STORAGE_KEY = 'fume-de-carozo:profile';

function emptyRecords(): TrackRecords {
  const empty = (): Records => ({ race: null, lap: null });
  return { easy: empty(), normal: empty(), hard: empty() };
}

export function defaultProfile(language: Language): Profile {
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
      track: 'peirao-vello',
    },
    records: Object.fromEntries(TRACK_IDS.map((id) => [id, emptyRecords()])) as Profile['records'],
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

function parseEntry(entry: Record<string, unknown>): Records {
  const vehicle = (value: unknown): VehicleId | undefined => VEHICLES.find((id) => id === value);
  return {
    race: positiveOrNull(entry.race),
    lap: positiveOrNull(entry.lap),
    raceVehicle: vehicle(entry.raceVehicle),
    lapVehicle: vehicle(entry.lapVehicle),
  };
}

function parseTrackRecords(value: unknown): TrackRecords {
  const records = emptyRecords();
  if (!isObject(value)) return records;
  for (const difficulty of DIFFICULTIES) {
    const entry = value[difficulty];
    if (isObject(entry)) records[difficulty] = parseEntry(entry);
  }
  return records;
}

function parseRecords(value: unknown): Profile['records'] {
  const saved = isObject(value) ? value : {};
  const fromBeforeThereWereTracks = DIFFICULTIES.some((difficulty) => difficulty in saved);
  const byTrack: Record<string, unknown> = fromBeforeThereWereTracks ? { ...saved, 'peirao-vello': saved } : saved;
  return Object.fromEntries(TRACK_IDS.map((id) => [id, parseTrackRecords(byTrack[id])])) as Profile['records'];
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
    track: oneOf(settings.track, TRACK_IDS, base.track),
  };
  profile.records = parseRecords(saved.records);
  profile.gamepads = parseGamepads(saved.gamepads);
  profile.garage = parseGarage(saved.garage);
  return profile;
}

interface Leftovers {
  blocks: Record<string, unknown>;
  settings: Record<string, unknown>;
  records: Record<string, unknown>;
}

const LARGEST_LEFTOVER = 20_000;

function leftoversOf(text: string | null, known: Profile): Leftovers {
  let room = LARGEST_LEFTOVER;
  const unknownIn = (block: unknown, keys: readonly string[]): Record<string, unknown> =>
    Object.fromEntries(
      Object.entries(isObject(block) && !Array.isArray(block) ? block : {}).filter(([key, value]) => {
        if (keys.includes(key)) return false;
        const size = key.length + JSON.stringify(value).length;
        if (size > room) return false;
        room -= size;
        return true;
      }),
    );
  let saved: unknown = null;
  try {
    saved = JSON.parse(text ?? 'null');
  } catch {
    saved = null;
  }
  const { settings, records } = isObject(saved) ? saved : {};
  return {
    records: unknownIn(records, [...TRACK_IDS, ...DIFFICULTIES]),
    settings: unknownIn(settings, Object.keys(known.settings)),
    blocks: unknownIn(saved, Object.keys(known)),
  };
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
  private readonly leftovers: Leftovers;

  constructor(
    language: Language,
    private readonly store: KeyValueStore | null = browserStore(),
  ) {
    const text = this.read();
    this.profile = parseProfile(text, language);
    this.leftovers = leftoversOf(text, this.profile);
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
    const { blocks, settings, records } = this.leftovers;
    const whole = {
      ...blocks,
      ...this.profile,
      settings: { ...settings, ...this.profile.settings },
      records: { ...records, ...this.profile.records },
    };
    try {
      this.store.setItem(STORAGE_KEY, JSON.stringify(whole));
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
    track: TrackId,
    difficulty: Difficulty,
    race: number,
    lap: number | null,
    vehicle?: VehicleId,
  ): { race: boolean; lap: boolean } {
    const records = this.profile.records[track][difficulty];
    const betterRace = records.race === null || race < records.race;
    const betterLap = lap !== null && (records.lap === null || lap < records.lap);
    if (betterRace) Object.assign(records, { race, raceVehicle: vehicle });
    if (betterLap) Object.assign(records, { lap, lapVehicle: vehicle });
    if (betterRace || betterLap) this.save();
    return { race: betterRace, lap: betterLap };
  }
}
