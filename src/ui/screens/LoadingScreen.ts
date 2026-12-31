import type { Messages } from '../../i18n/messages';
import { CobMeter } from '../CobMeter';
import { button, element, setText } from '../dom';

export interface LoadingActions {
  retry(): void;
  menu(): void;
}

export interface LoadingView {
  track: string;
  visible: boolean;
  progress: number;
  failed: boolean;
}

export class LoadingScreen {
  readonly root: HTMLElement;
  readonly map = element('canvas', { 'aria-hidden': 'true' });
  private readonly title = element('h2');
  private readonly status = element('p', { class: 'loading-status', role: 'status' });
  private readonly cob = new CobMeter();
  private readonly retryText = element('span');
  private readonly menuText = element('span');
  private readonly actions: HTMLElement;
  private readonly body: HTMLElement;

  constructor(actions: LoadingActions) {
    this.cob.root.setAttribute('role', 'progressbar');
    this.cob.root.setAttribute('aria-valuemin', '0');
    this.cob.root.setAttribute('aria-valuemax', '100');
    this.actions = element(
      'div',
      { class: 'loading-actions', hidden: true },
      button('primary', () => actions.retry(), this.retryText),
      button('secondary', () => actions.menu(), this.menuText),
    );
    this.body = element('div', { class: 'loading-body', hidden: true }, this.map, this.title, this.cob.root, this.status, this.actions);
    this.root = element('section', { class: 'screen loading', hidden: true }, this.body);
  }

  update(messages: Messages, { track, visible, progress, failed }: LoadingView): void {
    this.body.hidden = !visible;
    this.root.dataset.shown = String(visible);
    this.root.setAttribute('aria-label', messages.preparing);
    setText(this.title, track);
    setText(this.status, failed ? messages.trackFailed : visible ? messages.preparing : '');
    setText(this.retryText, messages.tryAgain);
    setText(this.menuText, messages.menu);
    this.cob.root.hidden = failed;
    this.cob.root.setAttribute('aria-label', messages.preparing);
    this.cob.root.setAttribute('aria-valuenow', String(Math.round(progress * 100)));
    this.cob.set(progress, false, true);
    this.actions.hidden = !failed;
  }
}
