import { EMPTY_TIME, formatTime } from '../../i18n/format';
import type { Messages } from '../../i18n/messages';
import { DIFFICULTIES, type Difficulty } from '../../sim/ai/skill';
import type { Records } from '../../storage/profile';
import { createChoice } from '../choice';
import { button, element, icon, ICONS, setText } from '../dom';

export interface MenuActions {
  race(): void;
  openControls(): void;
  openSettings(): void;
  setUpGamepad(): void;
  chooseDifficulty(difficulty: Difficulty): void;
}

const LOGO_KERNELS = 26;

export class MenuScreen {
  readonly root: HTMLElement;
  readonly start: HTMLButtonElement;
  readonly controls: HTMLButtonElement;
  readonly settings: HTMLButtonElement;
  readonly gamepad: HTMLButtonElement;
  private readonly tagline = element('p', { class: 'tagline' });
  private readonly course = element('p', { class: 'course' });
  private readonly raceText = element('span');
  private readonly controlsText = element('span');
  private readonly settingsText = element('span');
  private readonly gamepadText = element('span');
  private readonly recordRace = element('dd');
  private readonly recordLap = element('dd');
  private readonly recordRaceLabel = element('dt');
  private readonly recordLapLabel = element('dt');
  private readonly difficulty;

  constructor(actions: MenuActions) {
    this.difficulty = createChoice('difficulty', DIFFICULTIES, 'difficulty', (value) =>
      actions.chooseDifficulty(value),
    );
    this.start = button('primary', () => actions.race(), this.raceText, icon(ICONS.turbo));
    this.controls = button('secondary', () => actions.openControls(), this.controlsText);
    this.settings = button('secondary', () => actions.openSettings(), this.settingsText);
    this.gamepad = button('secondary offer', () => actions.setUpGamepad(), this.gamepadText);
    this.gamepad.hidden = true;
    const cob = element('div', { class: 'logo-cob', 'aria-hidden': 'true' });
    for (let i = 0; i < LOGO_KERNELS; i++) {
      const kernel = element('i');
      kernel.style.setProperty('--step', String(Math.floor(i / 2)));
      cob.append(kernel);
    }
    this.root = element(
      'section',
      { class: 'screen menu', 'aria-label': 'Fume de Carozo' },
      element('header', { class: 'logo' }, element('h1', {}, 'Fume de', element('br'), 'Carozo'), cob, this.tagline),
      element(
        'div',
        { class: 'menu-panel' },
        this.difficulty.root,
        element(
          'dl',
          { class: 'records' },
          element('div', {}, this.recordRaceLabel, this.recordRace),
          element('div', {}, this.recordLapLabel, this.recordLap),
        ),
        this.start,
        element(
          'div',
          { class: 'menu-more' },
          this.controls,
          this.settings,
          this.gamepad,
        ),
      ),
      this.course,
    );
  }

  update(messages: Messages, difficulty: Difficulty, records: Records): void {
    setText(this.tagline, messages.tagline);
    setText(this.course, `${messages.trackName} · ${messages.trackInfo}`);
    setText(this.raceText, messages.race);
    setText(this.controlsText, messages.controls);
    setText(this.settingsText, messages.settings);
    setText(this.gamepadText, messages.padOffer);
    setText(this.recordRaceLabel, messages.bestRace);
    setText(this.recordLapLabel, messages.bestLap);
    setText(this.recordRace, records.race === null ? messages.noRecord : formatTime(records.race));
    setText(this.recordLap, records.lap === null ? EMPTY_TIME : formatTime(records.lap));
    this.difficulty.translate(
      messages.difficulty,
      { easy: messages.easy, normal: messages.normal, hard: messages.hard },
      { easy: messages.easyNote, normal: messages.normalNote, hard: messages.hardNote },
    );
    this.difficulty.set(difficulty);
  }
}
