import type { CarInput } from '../sim/types';

export type MenuCommand = 'up' | 'down' | 'left' | 'right' | 'accept' | 'back' | 'pause';
export type DriveAction = 'accelerate' | 'brake' | 'left' | 'right' | 'drift' | 'turbo' | 'rescue';

export const KEY_ACTIONS: Readonly<Record<string, DriveAction>> = {
  ArrowUp: 'accelerate',
  KeyW: 'accelerate',
  ArrowDown: 'brake',
  KeyS: 'brake',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'drift',
  ShiftLeft: 'turbo',
  ShiftRight: 'turbo',
  KeyX: 'turbo',
  KeyR: 'rescue',
};

export interface GamepadSnapshot {
  axes: readonly number[];
  buttons: readonly { pressed: boolean; value: number }[];
}

const DEAD_ZONE = 0.16;

export const PAD = {
  a: 0,
  b: 1,
  x: 2,
  y: 3,
  leftShoulder: 4,
  rightShoulder: 5,
  leftTrigger: 6,
  rightTrigger: 7,
  start: 9,
  up: 12,
  down: 13,
  left: 14,
  right: 15,
} as const;

const MENU_BUTTONS: readonly [button: number, command: MenuCommand][] = [
  [PAD.up, 'up'],
  [PAD.down, 'down'],
  [PAD.left, 'left'],
  [PAD.right, 'right'],
  [PAD.a, 'accept'],
  [PAD.b, 'back'],
  [PAD.start, 'pause'],
];

export function shaped(axis: number): number {
  const size = Math.abs(axis);
  if (size < DEAD_ZONE) return 0;
  return Math.sign(axis) * Math.min(1, ((size - DEAD_ZONE) / (0.95 - DEAD_ZONE)) ** 1.25);
}

export function inputFromActions(active: ReadonlySet<DriveAction>, selfDriven: boolean): CarInput {
  const brake = active.has('brake') ? 1 : 0;
  const automatic = selfDriven && brake === 0;
  return {
    throttle: active.has('accelerate') || automatic ? 1 : 0,
    brake,
    steer: (active.has('right') ? 1 : 0) - (active.has('left') ? 1 : 0),
    drift: active.has('drift'),
    turbo: active.has('turbo'),
    rescue: active.has('rescue'),
  };
}

export function inputFromGamepad(pad: GamepadSnapshot): CarInput {
  const value = (index: number): number => pad.buttons[index]?.value ?? 0;
  const pressed = (index: number): boolean => pad.buttons[index]?.pressed ?? false;
  const cross = (pressed(PAD.right) ? 1 : 0) - (pressed(PAD.left) ? 1 : 0);
  return {
    throttle: value(PAD.rightTrigger) > 0.05 ? value(PAD.rightTrigger) : 0,
    brake: value(PAD.leftTrigger) > 0.05 ? value(PAD.leftTrigger) : 0,
    steer: cross !== 0 ? cross : shaped(pad.axes[0] ?? 0),
    drift: pressed(PAD.a) || pressed(PAD.rightShoulder),
    turbo: pressed(PAD.x) || pressed(PAD.leftShoulder),
    rescue: pressed(PAD.y),
  };
}

export function commandsFromGamepad(pad: GamepadSnapshot): MenuCommand[] {
  const [x = 0, y = 0] = pad.axes;
  const stick: Partial<Record<MenuCommand, boolean>> = { up: y < -0.6, down: y > 0.6, left: x < -0.6, right: x > 0.6 };
  return MENU_BUTTONS.filter(([button, command]) => pad.buttons[button]?.pressed || stick[command]).map(
    ([, command]) => command,
  );
}

export function mergeInputs(first: CarInput, second: CarInput): CarInput {
  return {
    throttle: Math.max(first.throttle, second.throttle),
    brake: Math.max(first.brake, second.brake),
    steer: Math.abs(first.steer) >= Math.abs(second.steer) ? first.steer : second.steer,
    drift: first.drift || second.drift,
    turbo: first.turbo || second.turbo,
    rescue: first.rescue || second.rescue,
  };
}
