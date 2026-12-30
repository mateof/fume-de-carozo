import type { MenuCommand } from '../input/controls';

const FOCUSABLE = 'button:not([disabled]), input:not([disabled])';

function stops(screen: HTMLElement): HTMLElement[] {
  const all = [...screen.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((node) => node.offsetParent !== null);
  return all.filter((node) => !(node instanceof HTMLInputElement) || node.type !== 'radio' || node.checked);
}

function hasValue(node: HTMLElement): boolean {
  return node instanceof HTMLInputElement && (node.type === 'range' || node.type === 'radio');
}

function changeValue(node: HTMLElement, step: number): void {
  if (!(node instanceof HTMLInputElement)) return;
  if (node.type === 'range') {
    if (step > 0) node.stepUp();
    else node.stepDown();
    node.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }
  if (node.type !== 'radio') return;
  const group = [...document.querySelectorAll<HTMLInputElement>(`input[type="radio"][name="${node.name}"]`)];
  const next = group[(group.indexOf(node) + step + group.length) % group.length];
  next.focus();
  next.click();
}

export function moveFocus(screen: HTMLElement, step: number): void {
  const list = stops(screen);
  if (list.length === 0) return;
  const current = list.indexOf(document.activeElement as HTMLElement);
  const next = current === -1 ? 0 : (current + step + list.length) % list.length;
  list[next].focus();
  list[next].scrollIntoView({ block: 'nearest' });
}

export function runCommand(screen: HTMLElement, command: MenuCommand): void {
  const focused = document.activeElement;
  if (command === 'up') moveFocus(screen, -1);
  else if (command === 'down') moveFocus(screen, 1);
  else if (command !== 'back' && command !== 'pause' && focused instanceof HTMLElement && screen.contains(focused)) {
    const step = command === 'left' ? -1 : 1;
    if (command === 'accept' && !hasValue(focused)) focused.click();
    else if (command === 'accept' || !hasValue(focused)) moveFocus(screen, step);
    else changeValue(focused, step);
  } else if (command === 'accept') moveFocus(screen, 1);
}
