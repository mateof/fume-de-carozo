import type { Messages } from '../../i18n/messages';
import { button, element, setText } from '../dom';

interface Word {
  word: string;
  name?: string;
}

type Keys = (string | Word)[];

const word = (text: string): Word => ({ word: text });

function keyList(keys: Keys): HTMLElement[] {
  return keys.map((key) => (typeof key === 'string' ? element('kbd', {}, key) : element('span', { class: key.name ?? '' }, key.word)));
}

export class ControlsScreen {
  readonly root: HTMLElement;
  private readonly title = element('h2');
  private readonly table = element('table');
  private readonly tips = element('ul', { class: 'tips' });
  private readonly backText = element('span');

  constructor(back: () => void) {
    this.root = element(
      'section',
      { class: 'screen sheet', hidden: true },
      element(
        'div',
        { class: 'sheet-body' },
        this.title,
        this.table,
        this.tips,
        element('div', { class: 'sheet-actions' }, button('primary', back, this.backText)),
      ),
    );
  }

  update(messages: Messages): void {
    setText(this.title, messages.controls);
    this.root.setAttribute('aria-label', messages.controls);
    setText(this.backText, messages.back);
    const or: Word = { word: messages.or, name: 'or' };
    const rows: [string, Keys, Keys, Keys][] = [
      [messages.accelerate, ['↑', or, 'W'], ['RT'], [word(messages.touchAccelerate)]],
      [messages.brake, ['↓', or, 'S'], ['LT'], [word(messages.brakeShort)]],
      [messages.steer, ['←', '→', or, 'A', 'D'], [word(messages.stick)], ['◀', '▶']],
      [messages.drift, [messages.space], ['A', or, 'RB'], [word(messages.driftShort)]],
      [messages.turbo, ['Shift', or, 'X'], ['X', or, 'LB'], [word(messages.turbo)]],
      [messages.rescue, ['R'], ['Y'], ['↺']],
      [messages.pause, ['Esc', or, 'P'], ['Start'], ['II']],
    ];
    const head = element(
      'thead',
      {},
      element(
        'tr',
        {},
        element('td'),
        ...[messages.keyboard, messages.gamepad, messages.touch].map((name) => element('th', { scope: 'col' }, name)),
      ),
    );
    const body = element(
      'tbody',
      {},
      ...rows.map(([name, ...devices]) =>
        element(
          'tr',
          {},
          element('th', { scope: 'row' }, name),
          ...devices.map((keys) => element('td', {}, element('span', { class: 'keys' }, ...keyList(keys)))),
        ),
      ),
    );
    this.table.replaceChildren(head, body);
    this.tips.replaceChildren(
      ...[messages.driftTip, messages.turboTip, messages.shortcutTip].map((tip) => element('li', {}, tip)),
    );
  }
}
