import type { Messages } from '../i18n/messages';
import type { DriveAction } from '../input/controls';
import type { InputHub } from '../input/InputHub';
import { element, icon, ICONS, setText } from './dom';

interface PadButton {
  node: HTMLElement;
  action: DriveAction;
  label: HTMLElement;
  text: (messages: Messages) => string;
}

export class TouchPad {
  readonly root: HTMLElement;
  private readonly buttons: PadButton[] = [];
  private readonly pointers = new Map<number, Set<DriveAction>>();

  constructor(private readonly hub: InputHub) {
    const steer = element('div', { class: 'pad-steer' });
    const actions = element('div', { class: 'pad-actions' });
    this.root = element('div', { class: 'pad', hidden: true }, steer, actions);
    steer.append(
      this.add('left', 'left', (messages) => messages.left),
      this.add('right', 'right', (messages) => messages.right),
    );
    actions.append(
      this.add('brake', 'brake', (messages) => messages.brakeShort),
      this.add('rescue', 'rescue', (messages) => messages.rescue),
      this.add('turbo', 'turbo', (messages) => messages.turbo),
      this.add('drift', 'drift', (messages) => messages.driftShort),
    );
    this.root.addEventListener('pointerdown', (event) => this.follow(event));
    window.addEventListener('pointermove', (event) => this.follow(event));
    for (const type of ['pointerup', 'pointercancel'] as const) {
      window.addEventListener(type, (event) => this.lift(event.pointerId));
    }
    this.root.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  private add(action: DriveAction, name: keyof typeof ICONS, text: PadButton['text']): HTMLElement {
    const label = element('span');
    const node = element('div', { class: `pad-button pad-${action}`, role: 'button' }, icon(ICONS[name]), label);
    this.buttons.push({ node, action, label, text });
    return node;
  }

  private follow(event: PointerEvent): void {
    if (event.type === 'pointermove' && !this.pointers.has(event.pointerId)) return;
    event.preventDefault();
    if (event.type === 'pointerdown' && event.target instanceof Element) {
      event.target.releasePointerCapture?.(event.pointerId);
    }
    const under = this.buttons.filter(({ node }) => {
      const box = node.getBoundingClientRect();
      const slack = 10;
      return (
        event.clientX >= box.left - slack &&
        event.clientX <= box.right + slack &&
        event.clientY >= box.top - slack &&
        event.clientY <= box.bottom + slack
      );
    });
    const nearest = under.sort((a, b) => this.offset(a.node, event) - this.offset(b.node, event))[0];
    this.pointers.set(event.pointerId, new Set(nearest ? [nearest.action] : []));
    this.apply();
  }

  private offset(node: HTMLElement, event: PointerEvent): number {
    const box = node.getBoundingClientRect();
    return Math.hypot(event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2);
  }

  private lift(pointer: number): void {
    if (this.pointers.delete(pointer)) this.apply();
  }

  private apply(): void {
    const active = new Set([...this.pointers.values()].flatMap((actions) => [...actions]));
    for (const { node, action } of this.buttons) {
      this.hub.press(action, active.has(action));
      node.classList.toggle('held', active.has(action));
    }
  }

  translate(messages: Messages): void {
    for (const { label, node, text } of this.buttons) {
      setText(label, text(messages));
      node.setAttribute('aria-label', text(messages));
    }
  }

  show(visible: boolean): void {
    this.root.hidden = !visible;
    if (visible) return;
    this.pointers.clear();
    this.apply();
  }
}
