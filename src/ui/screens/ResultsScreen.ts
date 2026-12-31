import type { Entrant } from '../../garage/appearance';
import { cssPaint } from '../../garage/paints';
import { EMPTY_TIME, formatGap, formatTime } from '../../i18n/format';
import type { Messages } from '../../i18n/messages';
import { button, element, setText } from '../dom';

export interface ResultRow {
  car: number;
  finishedAt: number | null;
  bestLap: number | null;
}

export interface ResultsView {
  rows: ResultRow[];
  player: number;
  newRace: boolean;
  newLap: boolean;
  countsForRecords: boolean;
}

export interface ResultsActions {
  again(): void;
  changeTrack(): void;
  menu(): void;
}

export class ResultsScreen {
  readonly root: HTMLElement;
  private readonly title = element('h2');
  private readonly record = element('p', { class: 'record' });
  private readonly table = element('table');
  private readonly againText = element('span');
  private readonly changeText = element('span');
  private readonly menuText = element('span');
  readonly change: HTMLButtonElement;
  private readonly unrecorded = element('p', { class: 'unrecorded' });
  private shown = '';

  constructor(
    public entrants: readonly Entrant[],
    actions: ResultsActions,
  ) {
    this.change = button('secondary', () => actions.changeTrack(), this.changeText);
    this.root = element(
      'section',
      { class: 'screen sheet results', hidden: true },
      element(
        'div',
        { class: 'sheet-body' },
        this.title,
        this.record,
        this.unrecorded,
        this.table,
        element(
          'div',
          { class: 'sheet-actions results-actions' },
          button('primary', () => actions.again(), this.againText),
          this.change,
          button('secondary', () => actions.menu(), this.menuText),
        ),
      ),
    );
  }

  update(messages: Messages, view: ResultsView): void {
    const signature = JSON.stringify([messages.results, view, this.entrants]);
    if (signature === this.shown) return;
    this.shown = signature;
    const place = view.rows.findIndex((row) => row.car === view.player) + 1;
    const title = place === 1 ? messages.winTitle : place <= 3 ? messages.podiumTitle : messages.finishTitle;
    this.root.setAttribute('aria-label', messages.results);
    setText(this.title, title);
    const news = [view.newRace ? messages.bestRace : '', view.newLap ? messages.bestLap : ''].filter(Boolean);
    this.record.hidden = news.length === 0;
    setText(this.record, `${messages.newRecord}: ${news.join(' · ').toLowerCase()}`);
    this.unrecorded.hidden = view.countsForRecords;
    setText(this.unrecorded, messages.unrecorded);
    setText(this.againText, messages.again);
    setText(this.changeText, messages.changeTrack);
    setText(this.menuText, messages.menu);
    this.table.replaceChildren(this.head(messages), this.body(messages, view));
  }

  private head(messages: Messages): HTMLElement {
    const names = [messages.position, messages.driver, messages.total, messages.bestLap];
    return element('thead', {}, element('tr', {}, ...names.map((name) => element('th', { scope: 'col' }, name))));
  }

  private body(messages: Messages, view: ResultsView): HTMLElement {
    const winner = view.rows[0]?.finishedAt ?? null;
    const rows = view.rows.map((row, index) => {
      const { car, driver } = this.entrants[row.car];
      const mine = row.car === view.player;
      const plate = element('i', { class: 'plate' }, String(car.number));
      plate.style.setProperty('--paint', cssPaint(car.paint));
      const total =
        row.finishedAt === null || winner === null
          ? messages.racing
          : index === 0
            ? formatTime(row.finishedAt)
            : formatGap(row.finishedAt - winner);
      return element(
        'tr',
        { class: mine ? 'mine' : undefined },
        element('td', {}, String(index + 1)),
        element('th', { scope: 'row' }, plate, driver.name || messages.you),
        element('td', {}, total),
        element('td', {}, row.bestLap === null ? EMPTY_TIME : formatTime(row.bestLap)),
      );
    });
    return element('tbody', {}, ...rows);
  }
}
