import type { Messages } from '../../i18n/messages';
import { button, element, setText } from '../dom';

export interface PauseActions {
  resume(): void;
  restart(): void;
  openControls(): void;
  openSettings(): void;
  setUpGamepad(): void;
  quit(): void;
}

export class PauseScreen {
  readonly root: HTMLElement;
  readonly controls: HTMLButtonElement;
  readonly settings: HTMLButtonElement;
  readonly gamepad: HTMLButtonElement;
  private readonly title = element('h2');
  private readonly resumeText = element('span');
  private readonly restartText = element('span');
  private readonly controlsText = element('span');
  private readonly settingsText = element('span');
  private readonly gamepadText = element('span');
  private readonly quitText = element('span');

  constructor(actions: PauseActions) {
    this.controls = button('secondary', () => actions.openControls(), this.controlsText);
    this.settings = button('secondary', () => actions.openSettings(), this.settingsText);
    this.gamepad = button('secondary offer', () => actions.setUpGamepad(), this.gamepadText);
    this.gamepad.hidden = true;
    this.root = element(
      'section',
      { class: 'screen sheet pause', hidden: true },
      element(
        'div',
        { class: 'sheet-body' },
        this.title,
        button('primary', () => actions.resume(), this.resumeText),
        button('secondary', () => actions.restart(), this.restartText),
        this.controls,
        this.settings,
        this.gamepad,
        button('secondary', () => actions.quit(), this.quitText),
      ),
    );
  }

  update(messages: Messages): void {
    this.root.setAttribute('aria-label', messages.paused);
    setText(this.title, messages.paused);
    setText(this.resumeText, messages.resume);
    setText(this.restartText, messages.restart);
    setText(this.controlsText, messages.controls);
    setText(this.settingsText, messages.settings);
    setText(this.gamepadText, messages.padOffer);
    setText(this.quitText, messages.quit);
  }
}
