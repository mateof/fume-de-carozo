import type { CarInput } from '../sim/types';
import { type GamepadSnapshot, type MenuCommand, shaped } from './controls';

export const PAD_ACTIONS = [
  'accelerate',
  'brake',
  'left',
  'right',
  'drift',
  'turbo',
  'rescue',
  'pause',
  'accept',
  'back',
] as const;
export type PadAction = (typeof PAD_ACTIONS)[number];

export type Binding =
  | { kind: 'button'; index: number }
  | { kind: 'axis'; index: number; rest: number; far: number }
  | { kind: 'hat'; index: number; at: number };

export type Bindings = Partial<Record<PadAction, Binding>>;

export const HAT_REST_BEYOND = 1.05;
const HAT_TURN = 16 / 7;
const HAT_QUARTER = HAT_TURN / 4;
const HAT_REACH = 0.3;
const PEDAL_SLACK = 0.06;
const FULL_TRAVEL = 0.95;
const PRESSED = 0.5;
const HIGHEST_INDEX = 255;

function hatDistance(from: number, to: number): number {
  const gap = Math.abs(from - to) % HAT_TURN;
  return Math.min(gap, HAT_TURN - gap);
}

export function levelOf(binding: Binding | undefined, pad: GamepadSnapshot, asleep: ReadonlySet<number>): number {
  if (!binding) return 0;
  if (binding.kind === 'button') {
    const button = pad.buttons[binding.index];
    return button ? Math.max(button.value, button.pressed ? 1 : 0) : 0;
  }
  const value = pad.axes[binding.index];
  if (value === undefined || asleep.has(binding.index)) return 0;
  if (binding.kind === 'hat') {
    return Math.abs(value) < HAT_REST_BEYOND && hatDistance(value, binding.at) < HAT_REACH ? 1 : 0;
  }
  const travel = (value - binding.rest) / (binding.far - binding.rest) / FULL_TRAVEL;
  return Math.min(1, Math.max(0, travel));
}

export function inputFromBindings(bindings: Bindings, pad: GamepadSnapshot, asleep: ReadonlySet<number>): CarInput {
  const level = (action: PadAction): number => levelOf(bindings[action], pad, asleep);
  const pedal = (action: PadAction): number => (level(action) > PEDAL_SLACK ? level(action) : 0);
  return {
    throttle: pedal('accelerate'),
    brake: pedal('brake'),
    steer: shaped(level('right') - level('left')),
    drift: level('drift') > PRESSED,
    turbo: level('turbo') > PRESSED,
    rescue: level('rescue') > PRESSED,
  };
}

function verticalFrom(bindings: Bindings): { up?: Binding; down?: Binding } {
  const { left, right } = bindings;
  if (!left || !right) return {};
  if (left.kind === 'hat') {
    const { index, at } = left;
    return { up: { kind: 'hat', index, at: at + HAT_QUARTER }, down: { kind: 'hat', index, at: at - HAT_QUARTER } };
  }
  if (left.kind === 'axis') {
    const index = left.index + 1;
    return { up: { kind: 'axis', index, rest: 0, far: -1 }, down: { kind: 'axis', index, rest: 0, far: 1 } };
  }
  if (right.kind !== 'button') return {};
  const taken = Object.values(bindings).flatMap((binding) => (binding.kind === 'button' ? [binding.index] : []));
  const [up, down] = [left.index - 2, left.index - 1];
  if (right.index !== left.index + 1 || up < 0 || taken.includes(up) || taken.includes(down)) return {};
  return { up: { kind: 'button', index: up }, down: { kind: 'button', index: down } };
}

const MENU_ACTIONS = ['left', 'right', 'accept', 'back', 'pause'] as const;

export function commandsFromBindings(
  bindings: Bindings,
  pad: GamepadSnapshot,
  asleep: ReadonlySet<number>,
): MenuCommand[] {
  const vertical = verticalFrom(bindings);
  const all: [MenuCommand, Binding | undefined][] = [
    ['up', vertical.up],
    ['down', vertical.down],
    ...MENU_ACTIONS.map((action): [MenuCommand, Binding | undefined] => [action, bindings[action]]),
  ];
  return all.filter(([, binding]) => levelOf(binding, pad, asleep) > PRESSED).map(([command]) => command);
}

function isIndex(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= HIGHEST_INDEX;
}

function isAxisValue(value: unknown): value is number {
  return typeof value === 'number' && Math.abs(value) <= 1;
}

function parseBinding(value: unknown): Binding | null {
  if (typeof value !== 'object' || value === null) return null;
  const { kind, index, rest, far, at } = value as Record<string, unknown>;
  if (!isIndex(index)) return null;
  if (kind === 'button') return { kind, index };
  if (kind === 'hat' && isAxisValue(at)) return { kind, index, at };
  if (kind === 'axis' && isAxisValue(rest) && isAxisValue(far) && Math.abs(far - rest) >= PRESSED) {
    return { kind, index, rest, far };
  }
  return null;
}

export function parseBindings(value: unknown): Bindings {
  const bindings: Bindings = {};
  if (typeof value !== 'object' || value === null) return bindings;
  for (const action of PAD_ACTIONS) {
    const binding = parseBinding((value as Record<string, unknown>)[action]);
    if (binding) bindings[action] = binding;
  }
  return bindings;
}
