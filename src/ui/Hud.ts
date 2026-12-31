import type { GustArrow } from '../atmosphere/gusts';
import type { Messages } from '../i18n/messages';
import { EMPTY_TIME, formatTime } from '../i18n/format';
import { element, icon, ICONS, setText } from './dom';
import { CobMeter } from './CobMeter';
import type { Minimap } from './Minimap';

export interface HudReading {
  position: number;
  field: number;
  lap: number;
  laps: number;
  time: number;
  bestLap: number | null;
  speed: number;
  turbo: number;
  turboActive: boolean;
  turboReady: boolean;
  wrongWay: boolean;
}

export type NoticeTone = 'plain' | 'good' | 'great' | 'alert';

const NOTICE_SECONDS = 1.5;
const SPEED_SCALE = 3.6;

export class Hud {
  readonly root: HTMLElement;
  readonly you: HTMLElement;
  private readonly position = element('strong');
  private readonly field = element('span');
  private readonly lapLabel = element('dt');
  private readonly lap = element('dd');
  private readonly timeLabel = element('dt');
  private readonly time = element('dd');
  private readonly bestLabel = element('dt');
  private readonly best = element('dd');
  private readonly speed = element('strong');
  private readonly speedUnit = element('span');
  private readonly turboLabel = element('span', { class: 'cob-label' });
  private readonly cob = new CobMeter();
  private readonly notice = element('p', { class: 'notice', role: 'status' });
  private readonly count = element('p', { class: 'count', 'aria-hidden': 'true' });
  private readonly wrongWay: HTMLElement;
  private readonly wrongWayText = element('span');
  private readonly gust: HTMLElement;
  private readonly gustText = element('span');
  private readonly youText = element('span');
  private noticeFor = 0;
  private countFor = 0;

  constructor(minimap: Minimap) {
    this.wrongWay = element('p', { class: 'wrong-way', role: 'alert', hidden: true }, icon(ICONS.wrong), this.wrongWayText);
    this.gust = element('div', { class: 'hud-gust', hidden: true }, icon(ICONS.gust), this.gustText);
    this.you = element('p', { class: 'you', 'aria-hidden': 'true', hidden: true }, this.youText, icon(ICONS.here));
    this.root = element(
      'div',
      { class: 'hud', hidden: true },
      element('div', { class: 'hud-place' }, this.position, this.field),
      element(
        'dl',
        { class: 'hud-times' },
        element('div', { class: 'hud-lap' }, this.lapLabel, this.lap),
        element('div', {}, this.timeLabel, this.time),
        element('div', { class: 'hud-best' }, this.bestLabel, this.best),
      ),
      element('div', { class: 'hud-map' }, minimap.canvas),
      element('div', { class: 'hud-turbo' }, this.gust, this.turboLabel, this.cob.root),
      element('div', { class: 'hud-speed' }, this.speed, this.speedUnit),
      element('div', { class: 'hud-center' }, this.count, this.notice, this.wrongWay),
    );
  }

  translate(messages: Messages): void {
    setText(this.lapLabel, messages.lap);
    setText(this.timeLabel, messages.time);
    setText(this.bestLabel, messages.bestLap);
    setText(this.speedUnit, messages.speed);
    setText(this.turboLabel, messages.turbo);
    setText(this.wrongWayText, messages.wrongWay);
    setText(this.gustText, messages.gust);
    setText(this.youText, messages.you);
  }

  markShortcutTurbo(amount: number): void {
    this.cob.markAt(amount);
  }

  showGust(gust: GustArrow | null): void {
    this.gust.hidden = !gust;
    if (!gust) return;
    this.gust.dataset.state = gust.blowing ? 'blowing' : 'coming';
    this.gust.style.setProperty('--angle', `${gust.angle}rad`);
    this.gust.style.setProperty('--strength', String(gust.strength));
  }

  pointAtPlayer(spot: { x: number; y: number } | null): void {
    this.you.hidden = !spot;
    if (spot) this.you.style.setProperty('translate', `${spot.x}px ${spot.y}px`);
  }

  show(visible: boolean): void {
    this.root.hidden = !visible;
    if (visible) return;
    this.you.hidden = true;
    this.gust.hidden = true;
    this.noticeFor = 0;
    this.countFor = 0;
    this.notice.className = 'notice';
    this.count.className = 'count';
  }

  say(text: string, tone: NoticeTone = 'plain', seconds = NOTICE_SECONDS): void {
    setText(this.notice, text);
    this.notice.className = 'notice';
    void this.notice.offsetWidth;
    this.notice.className = `notice shown ${tone}`;
    this.noticeFor = seconds;
  }

  showCount(text: string, go: boolean): void {
    setText(this.count, text);
    this.count.className = 'count';
    void this.count.offsetWidth;
    this.count.className = go ? 'count shown go' : 'count shown';
    this.countFor = go ? 0.9 : 0.95;
  }

  update(reading: HudReading, dt: number): void {
    setText(this.position, String(reading.position));
    setText(this.field, `/${reading.field}`);
    setText(this.lap, `${Math.min(Math.max(reading.lap, 1), reading.laps)}/${reading.laps}`);
    setText(this.time, formatTime(reading.time));
    setText(this.best, reading.bestLap === null ? EMPTY_TIME : formatTime(reading.bestLap));
    setText(this.speed, String(Math.round(reading.speed * SPEED_SCALE)));
    this.cob.set(reading.turbo, reading.turboActive, reading.turboReady);
    if (this.wrongWay.hidden === reading.wrongWay) this.wrongWay.hidden = !reading.wrongWay;
    this.noticeFor = this.fade(this.notice, this.noticeFor, dt);
    this.countFor = this.fade(this.count, this.countFor, dt);
  }

  private fade(node: HTMLElement, left: number, dt: number): number {
    if (left <= 0) return 0;
    const rest = left - dt;
    if (rest <= 0) node.classList.remove('shown');
    return rest;
  }
}
