import type { Messages } from '../../i18n/messages';
import { type Bindings, levelOf, PAD_ACTIONS, type PadAction } from '../../input/bindings';
import type { GamepadSnapshot } from '../../input/controls';
import { gamepadFamily, PAD_LABELS } from '../../input/gamepadNames';
import { GamepadSetup } from '../../input/GamepadSetup';
import { CobMeter } from '../CobMeter';
import { button, element, setText } from '../dom';
import { PadDrawing } from '../PadDrawing';
import { padKey } from '../padLabels';

export interface GamepadScreenActions {
  save(bindings: Bindings): void;
  close(): void;
}

const LIT = 0.3;
const LEAVE_SECONDS = 0.7;
const LONGEST_PRESS = 4;
const LEAVING: readonly PadAction[] = ['accept', 'back', 'pause'];
const NONE_ASLEEP: ReadonlySet<number> = new Set();

function askFor(action: PadAction, messages: Messages): string {
  const names: Record<PadAction, string> = {
    accelerate: messages.accelerate,
    brake: messages.setupBrake,
    left: messages.setupLeft,
    right: messages.setupRight,
    drift: messages.drift,
    turbo: messages.turbo,
    rescue: messages.rescue,
    pause: messages.pause,
    accept: messages.setupAccept,
    back: messages.back,
  };
  return names[action];
}

export class GamepadScreen {
  readonly root: HTMLElement;
  private readonly title = element('h2');
  private readonly count = element('p', { class: 'setup-count' });
  private readonly lead = element('span', { class: 'setup-lead' });
  private readonly wanted = element('strong');
  private readonly usual = element('p', { class: 'setup-usual' });
  private readonly drawing = new PadDrawing();
  private readonly meter = new CobMeter();
  private readonly skipText = element('span');
  private readonly redoText = element('span');
  private readonly closeText = element('span');
  private readonly skip: HTMLButtonElement;
  private readonly redo: HTMLButtonElement;
  private messages: Messages | null = null;
  private setup = new GamepadSetup();
  private family = gamepadFamily('');
  private shown = '';
  private saved = false;
  private leavingFor = 0;
  private heldFor = 0;

  constructor(private readonly actions: GamepadScreenActions) {
    this.skip = button('primary', () => this.skipStep(), this.skipText);
    this.redo = button('secondary', () => this.redoStep(), this.redoText);
    this.root = element(
      'section',
      { class: 'screen sheet setup', hidden: true },
      element(
        'div',
        { class: 'sheet-body' },
        element('header', { class: 'setup-head' }, this.title, this.count),
        element('p', { class: 'setup-ask', role: 'status' }, this.lead, this.wanted),
        this.usual,
        element('div', { class: 'setup-pad' }, this.drawing.root, this.meter.root),
        element(
          'div',
          { class: 'sheet-actions setup-actions' },
          this.skip,
          this.redo,
          button('secondary', () => this.actions.close(), this.closeText),
        ),
      ),
    );
  }

  begin(padId: string): void {
    this.setup = new GamepadSetup();
    this.family = gamepadFamily(padId);
    this.saved = false;
    this.leavingFor = 0;
    this.heldFor = 0;
    this.shown = '';
    this.refresh();
  }

  translate(messages: Messages): void {
    this.messages = messages;
    this.shown = '';
    setText(this.title, messages.padSetUp);
    this.root.setAttribute('aria-label', messages.padSetUp);
    setText(this.redoText, messages.redo);
    this.refresh();
  }

  update(pad: GamepadSnapshot, dt: number): void {
    if (this.setup.action) this.setup.update(pad, dt);
    this.heldFor = this.setup.holding ? this.heldFor + dt : 0;
    if (this.setup.action) this.meter.set(this.setup.strength, this.setup.holding, true);
    else this.showTry(pad, dt);
    this.saveWhenDone();
    this.refresh();
    if (this.leavingFor > LEAVE_SECONDS) this.actions.close();
  }

  private showTry(pad: GamepadSnapshot, dt: number): void {
    const levels = PAD_ACTIONS.map((action) => levelOf(this.setup.bindings[action], pad, NONE_ASLEEP));
    const lit = PAD_ACTIONS.filter((_, index) => levels[index] > LIT);
    this.drawing.light(lit);
    this.leavingFor = lit.some((action) => LEAVING.includes(action)) ? this.leavingFor + dt : 0;
    this.meter.set(Math.max(...levels), false, true);
  }

  private skipStep(): void {
    if (this.setup.action === null) {
      this.actions.close();
      return;
    }
    this.setup.skip();
    this.heldFor = 0;
    this.saveWhenDone();
    this.refresh();
  }

  private redoStep(): void {
    this.saved = false;
    this.setup.repeat();
    this.heldFor = 0;
    this.drawing.light([]);
    this.refresh();
  }

  private saveWhenDone(): void {
    if (this.setup.action !== null || this.saved) return;
    this.saved = true;
    if (Object.keys(this.setup.bindings).length > 0) this.actions.save({ ...this.setup.bindings });
    else this.actions.close();
  }

  private refresh(): void {
    const { messages, setup } = this;
    if (!messages) return;
    const { action, conflict, holding, ready } = setup;
    const stuck = this.heldFor > LONGEST_PRESS;
    const state = JSON.stringify([action, conflict, holding, ready, stuck]);
    if (state === this.shown) return;
    this.shown = state;
    this.drawing.ask(action);
    this.root.dataset.state = action === null ? 'done' : holding ? 'holding' : 'asking';
    setText(this.count, `${Math.min(setup.progress + 1, PAD_ACTIONS.length)}/${PAD_ACTIONS.length}`);
    setText(this.skipText, action === null ? messages.back : messages.skip);
    setText(this.closeText, messages.cancel);
    const lead = holding ? (stuck ? messages.setupStuck : messages.setupRelease) : ready ? messages.setupPress : messages.setupListen;
    this.showRequest(messages, action, conflict, lead);
  }

  private showRequest(
    messages: Messages,
    action: PadAction | null,
    conflict: PadAction | null,
    lead: string,
  ): void {
    if (action === null) {
      setText(this.lead, '');
      setText(this.wanted, messages.setupDone);
      this.usual.replaceChildren(messages.setupTry);
      return;
    }
    setText(this.lead, lead);
    setText(this.wanted, askFor(action, messages));
    if (conflict) {
      this.usual.replaceChildren(`${messages.setupTaken}: ${askFor(conflict, messages).toLowerCase()}`);
      return;
    }
    const [label] = PAD_LABELS[this.family][action] ?? [];
    if (label) this.usual.replaceChildren(`${messages.setupUsual} `, padKey(label, messages));
    else this.usual.replaceChildren(messages.stickOrCross);
  }
}
