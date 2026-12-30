import type { CarInput } from '../sim/types';
import {
  type DriveAction,
  type GamepadSnapshot,
  inputFromActions,
  inputFromGamepad,
  KEY_ACTIONS,
  mergeInputs,
  PAD,
} from './controls';

export type InputDevice = 'keyboard' | 'gamepad' | 'touch';
export type MenuCommand = 'up' | 'down' | 'left' | 'right' | 'accept' | 'back' | 'pause';

const MENU_BUTTONS: readonly [button: number, command: MenuCommand][] = [
  [PAD.up, 'up'],
  [PAD.down, 'down'],
  [PAD.left, 'left'],
  [PAD.right, 'right'],
  [PAD.a, 'accept'],
  [PAD.b, 'back'],
  [PAD.start, 'pause'],
];

export class InputHub {
  driving = false;
  onDevice: (device: InputDevice) => void = () => {};
  onGamepadLost: () => void = () => {};
  private readonly keys = new Set<string>();
  private readonly touches = new Set<DriveAction>();
  private readonly heldCommands = new Set<MenuCommand>();
  private device: InputDevice = 'keyboard';

  constructor() {
    window.addEventListener('keydown', (event) => this.onKey(event, true));
    window.addEventListener('keyup', (event) => this.onKey(event, false));
    window.addEventListener('blur', () => this.release());
    window.addEventListener('gamepaddisconnected', () => this.loseGamepad());
    window.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'touch') this.use('touch');
    });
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
  }

  press(action: DriveAction, down: boolean): void {
    if (down) this.touches.add(action);
    else this.touches.delete(action);
  }

  private onKey(event: KeyboardEvent, down: boolean): void {
    if (event.key === 'Meta') this.keys.clear();
    if (!KEY_ACTIONS[event.code]) return;
    if (!down) this.keys.delete(event.code);
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (down) this.keys.add(event.code);
    if (!this.driving) return;
    event.preventDefault();
    if (down) this.use('keyboard');
  }

  private loseGamepad(): void {
    if (this.device !== 'gamepad' || this.pad()) return;
    this.release();
    this.onGamepadLost();
  }

  private pad(): GamepadSnapshot | null {
    if (typeof navigator.getGamepads !== 'function') return null;
    try {
      return [...navigator.getGamepads()].find((pad) => pad?.connected && pad.mapping === 'standard') ?? null;
    } catch {
      return null;
    }
  }

  drivingInput(): CarInput {
    const byHand = mergeInputs(
      inputFromActions(new Set([...this.keys].map((code) => KEY_ACTIONS[code])), false),
      inputFromActions(this.touches, this.device === 'touch'),
    );
    const pad = this.pad();
    if (!pad) return byHand;
    const byPad = inputFromGamepad(pad);
    if (byPad.throttle > 0.2 || Math.abs(byPad.steer) > 0.4 || byPad.drift) this.use('gamepad');
    return mergeInputs(byHand, byPad);
  }

  menuCommands(): MenuCommand[] {
    const pad = this.pad();
    if (!pad) {
      this.heldCommands.clear();
      return [];
    }
    const fresh: MenuCommand[] = [];
    const [x = 0, y = 0] = pad.axes;
    const stick: Partial<Record<MenuCommand, boolean>> = { up: y < -0.6, down: y > 0.6, left: x < -0.6, right: x > 0.6 };
    for (const [button, command] of MENU_BUTTONS) {
      const held = (pad.buttons[button]?.pressed ?? false) || stick[command] === true;
      if (held && !this.heldCommands.has(command)) fresh.push(command);
      if (held) this.heldCommands.add(command);
      else this.heldCommands.delete(command);
    }
    return fresh;
  }
}
