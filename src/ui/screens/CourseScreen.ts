import {
  type Conditions,
  HOUR_CHOICES,
  type HourChoice,
  SKY_CHOICES,
  type SkyChoice,
} from '../../atmosphere/choices';
import { EMPTY_TIME, formatTime } from '../../i18n/format';
import type { Messages } from '../../i18n/messages';
import { TRACK_NAMES } from '../../i18n/tracks';
import { VEHICLE_NAMES } from '../../i18n/vehicles';
import { DIFFICULTIES, type Difficulty } from '../../sim/ai/skill';
import { TRACK_IDS, type TrackId } from '../../sim/track/types';
import type { VehicleId } from '../../sim/vehicles';
import type { Records } from '../../storage/profile';
import { createChoice } from '../choice';
import { conditionsText, recordsText, skyTexts } from '../conditionsText';
import { button, element, icon, ICONS, setText } from '../dom';
import { createPicker } from '../picker';
import { createScrollArea, createScrollRow } from '../scrollArea';

export interface CourseActions {
  choose(change: { track?: TrackId; hour?: HourChoice; sky?: SkyChoice; difficulty?: Difficulty }): void;
  race(): void;
  back(): void;
}

export interface CourseView {
  track: TrackId;
  place: string;
  hour: HourChoice;
  sky: SkyChoice;
  usual: Conditions;
  difficulty: Difficulty;
  records: Records;
  length: number;
  laps: number;
}

interface RecordLine {
  label: HTMLElement;
  time: HTMLElement;
  vehicle: HTMLElement;
}

const recordLine = (): RecordLine => ({ label: element('dt'), time: element('dd'), vehicle: element('dd', { class: 'with' }) });

export class CourseScreen {
  readonly root: HTMLElement;
  readonly start: HTMLButtonElement;
  readonly map = element('canvas', { 'aria-hidden': 'true' });
  readonly thumbnails: Record<TrackId, HTMLCanvasElement>;
  private readonly title = element('h2');
  private readonly info = element('p');
  private readonly conditions = element('p', { class: 'course-conditions' });
  private readonly note = element('p', { class: 'course-note', role: 'status' });
  private readonly backText = element('span');
  private readonly raceText = element('span');
  private readonly race = recordLine();
  private readonly lap = recordLine();
  private readonly tracks;
  private readonly trackRow;
  private readonly hour;
  private readonly sky;
  private readonly difficulty;

  constructor(actions: CourseActions) {
    this.thumbnails = Object.fromEntries(TRACK_IDS.map((id) => [id, element('canvas')])) as Record<TrackId, HTMLCanvasElement>;
    this.tracks = createPicker('track', TRACK_IDS, 'strip tracks scrolls', (id) => this.thumbnails[id], (track) => actions.choose({ track }));
    this.trackRow = createScrollRow('track-strip', this.tracks.root);
    this.hour = createChoice('hour', HOUR_CHOICES, 'compact hours', (hour) => actions.choose({ hour }));
    this.sky = createChoice('sky', SKY_CHOICES, 'compact skies', (sky) => actions.choose({ sky }));
    this.difficulty = createChoice('difficulty', DIFFICULTIES, 'difficulty', (difficulty) =>
      actions.choose({ difficulty }),
    );
    this.start = button('primary', () => actions.race(), this.raceText, icon(ICONS.turbo));
    const records = [this.race, this.lap].map(({ label, time, vehicle }) => element('div', {}, label, time, vehicle));
    this.root = element(
      'section',
      { class: 'screen course', hidden: true },
      element(
        'div',
        { class: 'course-body' },
        button('secondary back', () => actions.back(), icon(ICONS.left), this.backText),
        element(
          'div',
          { class: 'course-about' },
          element('div', { class: 'course-name' }, this.title, this.info, this.conditions),
          this.map,
          element('dl', { class: 'records' }, ...records),
          this.note,
        ),
        this.trackRow.root,
        createScrollArea('course-choices', this.hour.root, this.sky.root, this.difficulty.root),
        element('div', { class: 'course-start' }, this.start),
      ),
    );
  }

  get entry(): HTMLElement | undefined {
    return this.tracks.chosen();
  }

  update(messages: Messages, view: CourseView): void {
    const { track, hour, sky, records } = view;
    this.root.setAttribute('aria-label', messages.quickRace);
    setText(this.title, TRACK_NAMES[track]);
    setText(this.info, `${view.place} · ${Math.round(view.length)} m · ${view.laps} ${messages.laps}`);
    setText(this.conditions, conditionsText(messages, track, view.usual, hour, sky));
    setText(this.note, recordsText(messages, view.usual, hour, sky));
    setText(this.backText, messages.back);
    setText(this.raceText, messages.race);
    this.hour.translate(messages.hour, messages);
    this.sky.translate(messages.sky, { ...messages, ...skyTexts(messages, track) });
    this.difficulty.translate(
      messages.difficulty,
      { easy: messages.easy, normal: messages.normal, hard: messages.hard },
      { easy: messages.easyNote, normal: messages.normalNote, hard: messages.hardNote },
    );
    this.tracks.translate(messages.track, TRACK_NAMES);
    this.tracks.set(track);
    this.trackRow.show(this.tracks.chosen()?.parentElement);
    this.hour.set(hour);
    this.sky.set(sky);
    this.difficulty.set(view.difficulty);
    this.write(this.race, messages.bestRace, records.race, messages.noRecord, records.raceVehicle);
    this.write(this.lap, messages.bestLap, records.lap, EMPTY_TIME, records.lapVehicle);
  }

  private write(line: RecordLine, label: string, time: number | null, empty: string, vehicle?: VehicleId): void {
    setText(line.label, label);
    setText(line.time, time === null ? empty : formatTime(time));
    line.vehicle.hidden = !vehicle;
    if (vehicle) setText(line.vehicle, VEHICLE_NAMES[vehicle]);
  }
}
