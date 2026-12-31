import { element } from './dom';

const COLUMNS = 14;
const ROWS = 2;

export class CobMeter {
  readonly root: HTMLElement;
  private readonly kernels: HTMLElement[] = [];
  private readonly mark = element('span', { class: 'cob-mark', 'aria-hidden': 'true', hidden: true });
  private marked = Infinity;
  private shown = -1;
  private mode = '';

  constructor() {
    const grid = element('div', { class: 'cob-grid', 'aria-hidden': 'true' });
    for (let column = 0; column < COLUMNS; column++) {
      for (let row = 0; row < ROWS; row++) {
        const kernel = element('i');
        this.kernels.push(kernel);
        grid.append(kernel);
      }
    }
    grid.append(this.mark);
    this.root = element('div', { class: 'cob' }, grid);
  }

  markAt(amount: number): void {
    this.marked = amount;
    this.mark.hidden = false;
    this.mark.style.setProperty('--at', `${amount * 100}%`);
  }

  set(amount: number, active: boolean, ready: boolean): void {
    const lit = Math.ceil(amount * this.kernels.length - 0.001);
    if (lit !== this.shown) {
      this.kernels.forEach((kernel, index) => kernel.classList.toggle('lit', index < lit));
      this.shown = lit;
    }
    this.mark.classList.toggle('reached', amount >= this.marked);
    const mode = active ? 'burning' : ready ? 'ready' : 'low';
    if (mode !== this.mode) {
      this.root.dataset.mode = mode;
      this.mode = mode;
    }
  }
}
