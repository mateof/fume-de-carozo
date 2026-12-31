import { beforeEach, describe, expect, it } from 'vitest';
import { createScrollArea, createScrollRow, heightCutByHalfRow, scrollToShow } from '../../src/ui/scrollArea';
import { FakeElement, FakeResizeObserver, installFakePage, send } from '../support/fakeDom';

const rows = [0, 50, 100, 150, 200].map((top) => ({ top, height: 40 }));

describe('cut of a list that does not fit', () => {
  it.each([199, 200, 210, 219, 220, 239])('always falls in the middle of a row (%i)', (shown) => {
    const cut = heightCutByHalfRow(rows, shown, 240 + 40);
    expect(rows.map(({ top, height }) => top + height / 2)).toContain(cut);
    expect(cut).toBeLessThanOrEqual(shown);
    expect(shown - cut).toBeLessThan(50);
  });

  it('does not exist when everything fits', () => {
    expect(heightCutByHalfRow(rows, 240, 240)).toBe(240);
  });
});

describe('scroll area', () => {
  let frame: FakeElement;
  let area: FakeElement;
  const measure = (): void => FakeResizeObserver.created.at(-1)?.notify();
  const hints = (): boolean[] => ['more-above', 'more-below'].map((name) => frame.classes.has(name));

  beforeEach(() => {
    installFakePage();
    frame = createScrollArea('list', new FakeElement('div') as unknown as HTMLElement) as unknown as FakeElement;
    [area] = frame.children;
    Object.assign(area, { clientHeight: 100, scrollHeight: 300 });
  });

  it('says where there is more to see, and stops saying it at each end', () => {
    measure();
    expect(hints()).toEqual([false, true]);
    area.scrollTop = 120;
    send(area, 'scroll');
    expect(hints()).toEqual([true, true]);
    area.scrollTop = 200;
    send(area, 'scroll');
    expect(hints()).toEqual([true, false]);
  });

  it('says nothing when everything fits', () => {
    Object.assign(area, { scrollHeight: 100 });
    measure();
    expect(hints()).toEqual([false, false]);
  });

  it('starts from the top each time it is opened, and only then', () => {
    measure();
    area.scrollTop = 150;
    measure();
    expect(area.scrollTop).toBe(150);
    Object.assign(area, { clientHeight: 0 });
    measure();
    Object.assign(area, { clientHeight: 100 });
    measure();
    expect(area.scrollTop).toBe(0);
  });
});

describe('row that scrolls sideways', () => {
  const WIDTH = 300;
  const CARD = { offsetWidth: 80 };
  const cards = Array.from({ length: 10 }, (_, index) => ({ ...CARD, offsetLeft: index * 88 }));
  let row: FakeElement;
  let frame: ReturnType<typeof createScrollRow>;
  const measure = (): void => FakeResizeObserver.created.at(-1)?.notify();
  const show = (index: number): void => frame.show(cards[index] as unknown as HTMLElement);
  const hints = (): boolean[] =>
    ['more-before', 'more-after'].map((name) => (frame.root as unknown as FakeElement).classes.has(name));

  beforeEach(() => {
    installFakePage();
    row = new FakeElement('div');
    frame = createScrollRow('cards', row as unknown as HTMLElement);
    Object.assign(row, { clientWidth: 0, scrollWidth: 872 });
  });

  it.each(cards.map((_, index) => index))('shows the whole chosen card when it opens, card %i of ten', (index) => {
    show(index);
    expect(row.scrollLeft).toBe(0);
    Object.assign(row, { clientWidth: WIDTH });
    measure();
    expect(cards[index].offsetLeft).toBeGreaterThanOrEqual(row.scrollLeft);
    expect(cards[index].offsetLeft + CARD.offsetWidth).toBeLessThanOrEqual(row.scrollLeft + WIDTH);
  });

  it('says on which side there are more', () => {
    Object.assign(row, { clientWidth: WIDTH });
    measure();
    expect(hints()).toEqual([false, true]);
    row.scrollLeft = 200;
    send(row, 'scroll');
    expect(hints()).toEqual([true, true]);
    row.scrollLeft = 572;
    send(row, 'scroll');
    expect(hints()).toEqual([true, false]);
  });

  it('leaves the row where it was dragged until another card is chosen', () => {
    Object.assign(row, { clientWidth: WIDTH });
    show(0);
    row.scrollLeft = 400;
    show(0);
    expect(row.scrollLeft).toBe(400);
    show(9);
    expect(row.scrollLeft).toBeGreaterThan(500);
  });

  it('shows the start of a card that is wider than the row', () => {
    expect(scrollToShow(500, 400, 300, 30, 0)).toBe(500);
  });
});
