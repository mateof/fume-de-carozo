import type { Messages } from '../i18n/messages';
import { type DriveAction, shaped } from '../input/controls';
import type { InputHub } from '../input/InputHub';
import type { AcceleratorChoice, SteeringChoice } from '../storage/profile';
import { element, icon, ICONS, setText } from './dom';
import { placeInside, type Point } from './turning';

interface PadButton {
  node: HTMLElement;
  action: DriveAction;
  label: HTMLElement;
  text: (messages: Messages) => string;
}

interface Finger {
  actions: Set<DriveAction>;
  cameFromGas: boolean;
}

interface Stick {
  pointer: number;
  centre: Point;
}

const STICK_REACH = 52;
const STICK_STYLES = ['x', 'y', 'lean', 'dip'];
const KEEPS_GAS: readonly DriveAction[] = ['drift', 'turbo'];

export class TouchPad {
  readonly root: HTMLElement;
  private readonly buttons: PadButton[] = [];
  private readonly pointers = new Map<number, Finger>();
  private readonly stickZone: HTMLElement;
  private readonly stickBase: HTMLElement;
  private stick: Stick | null = null;
  private steering: SteeringChoice = 'arrows';
  private accelerator: AcceleratorChoice = 'auto';
  private turned = false;
  private upright = false;

  constructor(private readonly hub: InputHub) {
    const steer = element('div', { class: 'pad-steer' });
    const actions = element('div', { class: 'pad-actions' });
    this.stickBase = element('div', { class: 'stick-base' }, element('i', { class: 'stick-knob' }));
    this.stickZone = element('div', { class: 'stick-zone' }, this.stickBase);
    this.root = element('div', { class: 'pad', hidden: true }, steer, this.stickZone, actions);
    steer.append(
      this.add('left', 'left', (messages) => messages.left),
      this.add('right', 'right', (messages) => messages.right),
    );
    actions.append(
      this.add('brake', 'brake', (messages) => messages.brakeShort),
      this.add('rescue', 'rescue', (messages) => messages.rescue),
      this.add('turbo', 'turbo', (messages) => messages.turbo),
      this.add('drift', 'drift', (messages) => messages.driftShort),
      this.add('accelerate', 'gas', (messages) => messages.gas),
    );
    this.arrange(this.steering, this.accelerator);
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

  arrange(steering: SteeringChoice, accelerator: AcceleratorChoice): void {
    this.steering = steering;
    this.accelerator = accelerator;
    this.root.dataset.steering = steering;
    this.root.dataset.accelerator = accelerator;
    this.letGo();
  }

  fit(turned: boolean, upright: boolean): void {
    if (turned === this.turned && upright === this.upright) return;
    this.turned = turned;
    this.upright = upright;
    this.letGo();
  }

  private inUse(action: DriveAction): boolean {
    if (action === 'left' || action === 'right') return this.steering === 'arrows';
    return action !== 'accelerate' || this.accelerator === 'pedals';
  }

  private follow(event: PointerEvent): void {
    if (event.type === 'pointerdown') this.hub.use('touch');
    if (event.pointerId === this.stick?.pointer) {
      this.leanStick(event);
      return;
    }
    if (event.type === 'pointerdown' && this.steering === 'stick' && !this.stick && this.isOnStick(event)) {
      event.preventDefault();
      this.stick = { pointer: event.pointerId, centre: { x: event.clientX, y: event.clientY } };
      this.leanStick(event);
      return;
    }
    if (event.type === 'pointermove' && !this.pointers.has(event.pointerId)) return;
    event.preventDefault();
    if (event.type === 'pointerdown' && event.target instanceof Element) {
      event.target.releasePointerCapture?.(event.pointerId);
    }
    const under = this.buttons.filter(({ node, action }) => {
      if (!this.inUse(action)) return false;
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
    this.pointers.set(event.pointerId, this.fingerOn(nearest?.action, this.pointers.get(event.pointerId)));
    this.apply();
  }

  private fingerOn(action: DriveAction | undefined, before: Finger | undefined): Finger {
    if (!action) return { actions: new Set(), cameFromGas: before?.cameFromGas ?? false };
    const keepsGas = KEEPS_GAS.includes(action) && (before?.cameFromGas ?? false);
    return {
      actions: new Set(keepsGas ? [action, 'accelerate'] : [action]),
      cameFromGas: action === 'accelerate' || keepsGas,
    };
  }

  private isOnStick(event: PointerEvent): boolean {
    const { left, right, top, bottom } = this.stickZone.getBoundingClientRect();
    return event.clientX >= left && event.clientX <= right && event.clientY >= top && event.clientY <= bottom;
  }

  private leanStick(event: PointerEvent): void {
    if (!this.stick) return;
    const box = this.stickZone.getBoundingClientRect();
    const finger = placeInside(box, { x: event.clientX, y: event.clientY }, this.turned);
    const centre = placeInside(box, this.stick.centre, this.turned);
    const across = finger.x - centre.x;
    const down = Math.max(-STICK_REACH, Math.min(STICK_REACH, finger.y - centre.y));
    const reached = Math.max(-STICK_REACH, Math.min(STICK_REACH, across));
    const dragged = across - reached;
    if (this.turned) this.stick.centre.y += dragged;
    else this.stick.centre.x += dragged;
    this.stickZone.classList.add('held');
    for (const [name, value] of Object.entries({ x: centre.x + dragged, y: centre.y, lean: reached, dip: down })) {
      this.stickBase.style.setProperty(`--${name}`, `${value.toFixed(1)}px`);
    }
    this.hub.steer(shaped(reached / STICK_REACH));
  }

  private dropStick(): void {
    this.stick = null;
    this.stickZone.classList.remove('held');
    for (const name of STICK_STYLES) this.stickBase.style.removeProperty(`--${name}`);
    this.hub.steer(0);
  }

  private offset(node: HTMLElement, event: PointerEvent): number {
    const box = node.getBoundingClientRect();
    return Math.hypot(event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2);
  }

  private lift(pointer: number): void {
    if (pointer === this.stick?.pointer) this.dropStick();
    if (this.pointers.delete(pointer)) this.apply();
  }

  private apply(): void {
    const active = new Set([...this.pointers.values()].flatMap(({ actions }) => [...actions]));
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
    if (!visible) this.letGo();
  }

  private letGo(): void {
    this.pointers.clear();
    this.apply();
    this.dropStick();
  }
}
