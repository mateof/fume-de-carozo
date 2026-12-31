import { beforeEach, expect, it } from 'vitest';
import { MESSAGES } from '../../src/i18n/messages';
import { RatingBars } from '../../src/ui/RatingBars';
import { type FakeElement, installFakePage } from '../support/fakeDom';

beforeEach(installFakePage);

it('lights as many grains as it says, also when the vehicle changes', () => {
  const bars = new RatingBars();
  const read = (): [string | null, number][] =>
    (bars.root as unknown as FakeElement).children.map((row) => [
      row.getAttribute('aria-label'),
      row.children[1].children.filter((kernel) => kernel.classes.has('lit')).length,
    ]);
  bars.show(MESSAGES.gl, { speed: 5, acceleration: 4, control: 1, turbo: 3 });
  expect(read()).toEqual([
    ['Velocidade, 5 de 5', 5],
    ['Aceleración, 4 de 5', 4],
    ['Control, 1 de 5', 1],
    ['Turbo, 3 de 5', 3],
  ]);
  bars.show(MESSAGES.gl, { speed: 2, acceleration: 2, control: 4, turbo: 5 });
  expect(read().map(([, lit]) => lit)).toEqual([2, 2, 4, 5]);
});
