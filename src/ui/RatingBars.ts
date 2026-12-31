import { ATTRIBUTES, type Attribute, type Ratings, TOP_RATING } from '../garage/ratings';
import type { Messages } from '../i18n/messages';
import { element, setText } from './dom';

const LABELS: Record<Attribute, 'topSpeed' | 'acceleration' | 'handling' | 'turbo'> = {
  speed: 'topSpeed',
  acceleration: 'acceleration',
  control: 'handling',
  turbo: 'turbo',
};

export class RatingBars {
  readonly root: HTMLElement;
  private readonly bars = ATTRIBUTES.map((attribute) => {
    const label = element('span');
    const kernels = Array.from({ length: TOP_RATING }, () => element('i'));
    const row = element('div', { class: 'rating', role: 'img' }, label, element('span', { class: 'rating-kernels' }, ...kernels));
    return { attribute, label, kernels, row };
  });

  constructor() {
    this.root = element('div', { class: 'ratings' }, ...this.bars.map(({ row }) => row));
  }

  show(messages: Messages, ratings: Ratings): void {
    for (const { attribute, label, kernels, row } of this.bars) {
      const name = messages[LABELS[attribute]];
      const value = ratings[attribute];
      setText(label, name);
      row.setAttribute('aria-label', `${name}, ${value} ${messages.outOf} ${TOP_RATING}`);
      kernels.forEach((kernel, index) => kernel.classList.toggle('lit', index < value));
    }
  }
}
