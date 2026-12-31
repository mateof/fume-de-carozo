import { element, setText } from './dom';

export interface Picker<T extends string> {
  root: HTMLFieldSetElement;
  chosen(): HTMLInputElement | undefined;
  set(value: T): void;
  translate(title: string, labels: Record<T, string>): void;
}

export function createPicker<T extends string>(
  name: string,
  options: readonly T[],
  className: string,
  picture: (value: T) => HTMLElement,
  onPick: (value: T) => void,
): Picker<T> {
  const title = element('span');
  const current = element('span', { class: 'picked', 'aria-hidden': 'true' });
  const entries = options.map((value) => {
    const input = element('input', { type: 'radio', name, value });
    const label = element('span', { class: 'unseen' });
    input.addEventListener('change', () => {
      if (!input.checked) return;
      showCurrent();
      onPick(value);
    });
    return { value, input, label };
  });
  const showCurrent = (): void => {
    setText(current, entries.find(({ input }) => input.checked)?.label.textContent ?? '');
  };
  const row = element(
    'div',
    { class: 'picker-row' },
    ...entries.map(({ value, input, label }) =>
      element('label', { class: 'picker-option' }, input, picture(value), label),
    ),
  );
  return {
    root: element('fieldset', { class: `picker ${className}` }, element('legend', {}, title, current), row),
    chosen: () => entries.find(({ input }) => input.checked)?.input,
    set(value) {
      for (const entry of entries) entry.input.checked = entry.value === value;
      showCurrent();
    },
    translate(text, labels) {
      setText(title, text);
      for (const { value, label } of entries) setText(label, labels[value]);
      showCurrent();
    },
  };
}
