import {
  type Conditions,
  HOUR_CHOICES,
  type HourChoice,
  SKY_CHOICES,
  type SkyChoice,
} from '../../atmosphere/choices';
import { EMPTY_TIME, formatTime } from '../../i18n/format';
import type { Messages } from '../../i18n/messages';
import { VEHICLE_NAMES } from '../../i18n/vehicles';
import { DIFFICULTIES, type Difficulty } from '../../sim/ai/skill';
import type { VehicleId } from '../../sim/vehicles';
import type { Records } from '../../storage/profile';
import { createChoice } from '../choice';
import { conditionsText, recordsText } from '../conditionsText';
import { button, element, icon, ICONS, setText } from '../dom';

export interface CourseActions {
  choose(change: { hour?: HourChoice; sky?: SkyChoice; difficulty?: Difficulty }): void;
  race(): void;
  back(): void;
}

export interface CourseView {
  hour: HourChoice;
  sky: SkyChoice;
  usual: Conditions;
  difficulty: Difficulty;
  records: Records;
  length: number;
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
  private readonly title = element('h2');
  private readonly info = element('p');
  private readonly conditions = element('p', { class: 'course-conditions' });
  private readonly note = element('p', { class: 'course-note', role: 'status' });
  private readonly backText = element('span');
  private readonly raceText = element('span');
  private readonly race = recordLine();
  private readonly lap = recordLine();
  private readonly hour;
  private readonly sky;
  private readonly difficulty;

  constructor(actions: CourseActions, map: HTMLCanvasElement) {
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
        element(
          'div',
          { class: 'course-about' },
          button('secondary back', () => actions.back(), icon(ICONS.left), this.backText),
          element('div', { class: 'course-name' }, this.title, this.info, this.conditions),
          map,
          element('dl', { class: 'records' }, ...records),
        ),
        element(
          'div',
          { class: 'course-choices' },
          this.hour.root,
          this.sky.root,
          this.note,
          this.difficulty.root,
        ),
        element('div', { class: 'course-start' }, this.start),
      ),
    );
  }

  update(messages: Messages, view: CourseView): void {
    const { hour, sky, records } = view;
    this.root.setAttribute('aria-label', messages.quickRace);
    setText(this.title, messages.trackName);
    setText(this.info, `${Math.round(view.length)} m · ${messages.trackInfo}`);
    setText(this.conditions, conditionsText(messages, view.usual, hour, sky));
    setText(this.note, recordsText(messages, hour, sky));
    setText(this.backText, messages.back);
    setText(this.raceText, messages.race);
    this.hour.translate(messages.hour, messages);
    this.sky.translate(messages.sky, messages);
    this.difficulty.translate(
      messages.difficulty,
      { easy: messages.easy, normal: messages.normal, hard: messages.hard },
      { easy: messages.easyNote, normal: messages.normalNote, hard: messages.hardNote },
    );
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
