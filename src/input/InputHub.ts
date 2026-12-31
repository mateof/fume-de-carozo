import type { CarInput } from '../sim/types';
import { type DriveAction, inputFromActions, KEY_ACTIONS, type MenuCommand, mergeInputs } from './controls';
import { isWriting } from '../ui/navigate';
import { Gamepads } from './Gamepads';

export type InputDevice = 'keyboard' | 'gamepad' | 'touch';

export class InputHub {
  driving = false;
  selfDriven = true;
  readonly gamepads = new Gamepads();
  onDevice: (device: InputDevice) => void = () => {};
  onGamepadLost: () => void = () => {};
  private readonly keys = new Set<string>();
  private readonly touches = new Set<DriveAction>();
  private readonly fingers = new Set<number>();
  private lean = 0;
  private readonly heldCommands = new Set<MenuCommand>();
  private device: InputDevice = 'keyboard';

  constructor() {
    window.addEventListener('keydown', (event) => this.onKey(event, true));
    window.addEventListener('keyup', (event) => this.onKey(event, false));
    window.addEventListener('blur', () => this.release());
    window.addEventListener('gamepaddisconnected', (event) => this.gamepads.read(event.gamepad?.index));
    window.addEventListener(
      'pointerdown',
      (event) => {
        if (event.pointerType !== 'touch') return;
        this.fingers.add(event.pointerId);
        this.use('touch');
      },
      { capture: true },
    );
    for (const type of ['pointerup', 'pointercancel'] as const) {
      window.addEventListener(type, (event) => this.fingers.delete(event.pointerId), { capture: true });
    }
    this.gamepads.onLost = () => this.loseGamepad();
    this.gamepads.onUse = (stillHeld) => {
      if (!stillHeld || (this.keys.size === 0 && this.fingers.size === 0)) this.use('gamepad');
    };
  }

  get touching(): boolean {
    return this.device === 'touch';
  }

  use(device: InputDevice): void {
    if (this.device === device) return;
    this.device = device;
    this.onDevice(device);
  }

  release(): void {
    this.keys.clear();
    this.touches.clear();
    this.fingers.clear();
    this.lean = 0;
  }

  press(action: DriveAction, down: boolean): void {
    if (down) this.touches.add(action);
    else this.touches.delete(action);
  }

  steer(lean: number): void {
    this.lean = lean;
  }

  private onKey(event: KeyboardEvent, down: boolean): void {
    if (event.key === 'Meta') this.keys.clear();
    if (!KEY_ACTIONS[event.code] || (down && isWriting(event))) return;
    if (!down) this.keys.delete(event.code);
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (down) this.keys.add(event.code);
    if (!this.driving) return;
    event.preventDefault();
    if (down) this.use('keyboard');
  }

  private loseGamepad(): void {
    if (this.device !== 'gamepad') return;
    this.release();
    this.onGamepadLost();
  }

  drivingInput(): CarInput {
    this.gamepads.read();
    const byTouch = inputFromActions(this.touches, this.touching && this.selfDriven);
    const byHand = mergeInputs(
      inputFromActions(new Set([...this.keys].map((code) => KEY_ACTIONS[code])), false),
      { ...byTouch, steer: byTouch.steer || this.lean },
    );
    const byPad = this.gamepads.drivingInput;
    return byPad ? mergeInputs(byHand, byPad) : byHand;
  }

  menuCommands(): MenuCommand[] {
    this.gamepads.read();
    const held = this.gamepads.heldCommands;
    const fresh = held.filter((command) => !this.heldCommands.has(command));
    this.heldCommands.clear();
    for (const command of held) this.heldCommands.add(command);
    return fresh;
  }
}
