import { element, icon, ICONS } from './dom';

export interface Row {
  top: number;
  height: number;
}

const ROWS = '.choice-option, .picker-option, .volume, .driver-name';

export function heightCutByHalfRow(rows: readonly Row[], shown: number, content: number): number {
  if (content <= shown + 1) return shown;
  const middles = rows.map(({ top, height }) => top + height / 2).filter((middle) => middle <= shown);
  return middles.length > 0 ? Math.max(...middles) : shown;
}

export function createScrollArea(className: string, ...children: HTMLElement[]): HTMLElement {
  const area = element('div', { class: 'scroll-area scrolls' }, ...children);
  const more = element('span', { class: 'scroll-more', 'aria-hidden': 'true' }, icon(ICONS.down));
  const root = element('div', { class: `scroll-frame ${className}` }, area, more);
  let open = false;

  const update = (): void => {
    const { scrollTop, clientHeight, scrollHeight } = area;
    root.classList.toggle('more-above', scrollTop > 1);
    root.classList.toggle('more-below', scrollTop + clientHeight < scrollHeight - 1);
    const rows = [...area.querySelectorAll<HTMLElement>(ROWS)].map((row) => ({ top: row.offsetTop, height: row.offsetHeight }));
    const cut = scrollTop > 1 ? clientHeight : heightCutByHalfRow(rows, clientHeight, scrollHeight);
    root.style.setProperty('--hidden', `${clientHeight - cut}px`);
  };
  const measure = (): void => {
    const visible = area.clientHeight > 0;
    if (visible && !open) area.scrollTop = 0;
    open = visible;
    if (visible) update();
  };
  const watcher = new ResizeObserver(measure);
  for (const node of [area, ...children]) watcher.observe(node);
  area.addEventListener('scroll', update, { passive: true });
  return root;
}
