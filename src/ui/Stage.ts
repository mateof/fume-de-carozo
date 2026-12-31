import type { ScreenChoice } from '../storage/profile';
import { needsTurning, placeInside } from './turning';

type LockableOrientation = ScreenOrientation & { lock?: (orientation: 'landscape') => Promise<void> };

export class Stage {
  turned = false;
  width = window.innerWidth;
  height = window.innerHeight;
  onResize: () => void = () => {};
  onFullscreen: () => void = () => {};
  private choice: ScreenChoice = 'auto';
  private lockedOrientation = false;
  private openedFullscreen = false;
  private readonly handheld = window.matchMedia('(pointer: coarse)');
  private dragged: { pointer: number; area: HTMLElement; x: number; y: number } | null = null;
  private slid: { pointer: number; slider: HTMLInputElement } | null = null;

  constructor(private readonly root: HTMLElement) {
    window.addEventListener('resize', () => this.refit());
    this.handheld.addEventListener('change', () => this.refit());
    document.addEventListener('fullscreenchange', () => {
      if (!this.fillsScreen) {
        this.lockedOrientation = false;
        this.openedFullscreen = false;
      }
      this.refit();
      this.onFullscreen();
    });
    root.addEventListener('pointerdown', (event) => this.startDrag(event));
    window.addEventListener('pointermove', (event) => this.drag(event));
    for (const type of ['pointerup', 'pointercancel'] as const) {
      window.addEventListener(type, (event) => {
        if (event.pointerId === this.dragged?.pointer) this.dragged = null;
        if (event.pointerId === this.slid?.pointer) this.slid = null;
      });
    }
  }

  get canFillScreen(): boolean {
    return document.fullscreenEnabled === true;
  }

  get fillsScreen(): boolean {
    return Boolean(document.fullscreenElement);
  }

  set(choice: ScreenChoice): void {
    const before = this.choice;
    this.choice = choice;
    if (before === 'landscape' && choice === 'auto') this.letGoOfLandscape();
    this.measure();
  }

  private refit(): void {
    this.measure();
    this.onResize();
  }

  private measure(): void {
    const { innerWidth, innerHeight } = window;
    this.turned = needsTurning(this.choice === 'landscape', this.handheld.matches, innerWidth, innerHeight);
    this.width = this.turned ? innerHeight : innerWidth;
    this.height = this.turned ? innerWidth : innerHeight;
    this.root.classList.toggle('turned', this.turned);
    this.root.style.width = this.turned ? `${this.width}px` : '';
    this.root.style.height = this.turned ? `${this.height}px` : '';
  }

  async holdLandscape(): Promise<boolean> {
    if (!this.turned || !this.canFillScreen) return false;
    const orientation = screen.orientation as LockableOrientation | undefined;
    if (typeof orientation?.lock !== 'function') return false;
    const alreadyFilled = this.fillsScreen;
    try {
      if (!alreadyFilled) await document.documentElement.requestFullscreen();
      await orientation.lock('landscape');
      this.lockedOrientation = true;
      if (!alreadyFilled) this.openedFullscreen = true;
      return true;
    } catch {
      if (!alreadyFilled && this.fillsScreen) await this.leaveFullscreen();
      return false;
    }
  }

  private letGoOfLandscape(): void {
    if (this.lockedOrientation) screen.orientation?.unlock();
    if (this.openedFullscreen && this.fillsScreen) void this.leaveFullscreen();
    this.lockedOrientation = false;
    this.openedFullscreen = false;
  }

  async toggleFullscreen(): Promise<void> {
    if (this.fillsScreen) return this.leaveFullscreen();
    try {
      await document.documentElement.requestFullscreen();
    } catch {
      this.onFullscreen();
    }
  }

  private async leaveFullscreen(): Promise<void> {
    try {
      await document.exitFullscreen();
    } catch {
      this.onFullscreen();
    }
  }

  private startDrag(event: PointerEvent): void {
    if (!this.turned || event.pointerType !== 'touch' || !(event.target instanceof Element)) return;
    const slider = event.target.closest<HTMLInputElement>('input[type="range"]');
    if (slider) {
      this.slid = { pointer: event.pointerId, slider };
      this.slide(event);
      return;
    }
    const area = event.target.closest<HTMLElement>('.scrolls') ?? event.target.closest<HTMLElement>('.screen');
    if (area) this.dragged = { pointer: event.pointerId, area, x: event.clientX, y: event.clientY };
  }

  private slide(event: PointerEvent): void {
    if (event.pointerId !== this.slid?.pointer) return;
    const { slider } = this.slid;
    const box = slider.getBoundingClientRect();
    const share = placeInside(box, { x: event.clientX, y: event.clientY }, this.turned).x / box.height;
    slider.value = String(Number(slider.min) + share * (Number(slider.max) - Number(slider.min)));
    slider.dispatchEvent(new Event('input', { bubbles: true }));
  }

  private drag(event: PointerEvent): void {
    this.slide(event);
    if (event.pointerId !== this.dragged?.pointer) return;
    const { area, x, y } = this.dragged;
    area.scrollTop += event.clientX - x;
    area.scrollLeft -= event.clientY - y;
    Object.assign(this.dragged, { x: event.clientX, y: event.clientY });
  }
}
