import type { Messages } from '../../i18n/messages';
import type { Bindings, PadAction } from '../../input/bindings';
import { type GamepadFamily, labelsInUse } from '../../input/gamepadNames';
import type { Settings } from '../../storage/profile';
import { button, element, setText } from '../dom';
import { padKey } from '../padLabels';

interface Word {
  word: string;
  name?: string;
}

type Keys = (string | Word | HTMLElement)[];

export interface GamepadInUse {
  family: GamepadFamily;
  bindings: Bindings | null;
}

const word = (text: string): Word => ({ word: text });

function keyList(keys: Keys): HTMLElement[] {
  return keys.map((key) => {
    if (typeof key === 'string') return element('kbd', {}, key);
    return 'word' in key ? element('span', { class: key.name ?? '' }, key.word) : key;
  });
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

  update(messages: Messages, settings: Settings, gamepad: GamepadInUse): void {
    setText(this.title, messages.controls);
    this.root.setAttribute('aria-label', messages.controls);
    setText(this.backText, messages.back);
    const or: Word = { word: messages.or, name: 'or' };
    const onPad = (action: PadAction): Keys =>
      labelsInUse(gamepad.family, gamepad.bindings, action).flatMap((label, index) => [
        ...(index > 0 ? [or] : []),
        padKey(label, messages),
      ]);
    const pedals = settings.accelerator === 'pedals';
    const rows: [string, Keys, Keys, Keys][] = [
      [messages.accelerate, ['↑', or, 'W'], onPad('accelerate'), [word(pedals ? messages.gas : messages.touchAccelerate)]],
      [messages.brake, ['↓', or, 'S'], onPad('brake'), [word(messages.brakeShort)]],
      [messages.steer, ['←', '→', or, 'A', 'D'], [word(messages.stick)], settings.steering === 'stick' ? [word(messages.steeringStick)] : ['◀', '▶']],
      [messages.drift, [messages.space], onPad('drift'), [word(messages.driftShort)]],
      [messages.turbo, ['Shift', or, 'X'], onPad('turbo'), [word(messages.turbo)]],
      [messages.rescue, ['R'], onPad('rescue'), ['↺']],
      [messages.pause, ['Esc', or, 'P'], onPad('pause'), ['II']],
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
      ...[messages.driftTip, messages.turboTip, messages.shortcutTip, ...(pedals ? [messages.gasTip] : [])].map((tip) => element('li', {}, tip)),
    );
  }
}
