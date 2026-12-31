import { LANGUAGE_NAMES, LANGUAGES, type Messages } from '../../i18n/messages';
import { QUALITY_CHOICES } from '../../render/quality';
import {
  ACCELERATOR_CHOICES,
  CAMERA_CHOICES,
  MOTION_CHOICES,
  SCREEN_CHOICES,
  type Settings,
  STEERING_CHOICES,
  TOUCH_PAD_CHOICES,
} from '../../storage/profile';
import { createChoice } from '../choice';
import { button, element, setText } from '../dom';

export interface SettingsActions {
  change(settings: Partial<Settings>): void;
  setUpGamepad(): void;
  setUpOtherGamepad(): void;
  toggleFullscreen(): void;
  back(): void;
}

export interface GamepadStatus {
  name: string;
  known: boolean;
  adjustable: boolean;
}

export interface FullscreenStatus {
  possible: boolean;
  active: boolean;
}

export class SettingsScreen {
  readonly root: HTMLElement;
  setUpOpener: HTMLButtonElement;
  private readonly setUp: HTMLButtonElement;
  private readonly setUpOther: HTMLButtonElement;
  private readonly title = element('h2');
  private readonly backText = element('span');
  private readonly volumeLabel = element('label', { for: 'volume' });
  private readonly volumeValue = element('output', { for: 'volume' });
  private readonly volume = element('input', {
    type: 'range',
    id: 'volume',
    min: '0',
    max: '100',
    step: '5',
  });
  private readonly muteText = element('span');
  private readonly mute = element('input', { type: 'checkbox' });
  private readonly language;
  private readonly quality;
  private readonly camera;
  private readonly motion;
  private readonly steering;
  private readonly accelerator;
  private readonly touchPad;
  private readonly screen;
  private readonly fullscreen: HTMLButtonElement;
  private readonly fullscreenText = element('span');
  private readonly setUpText = element('span');
  private readonly setUpOtherText = element('span');
  private readonly onScreenTitle = element('h3');
  private readonly gamepadTitle = element('h3');
  private readonly gamepadText = element('p', { class: 'gamepad-text' });

  constructor(actions: SettingsActions) {
    const change = (settings: Partial<Settings>): void => actions.change(settings);
    this.language = createChoice('language', LANGUAGES, 'compact', (language) => change({ language }));
    this.quality = createChoice('quality', QUALITY_CHOICES, 'compact', (quality) => change({ quality }));
    this.camera = createChoice('camera', CAMERA_CHOICES, 'compact', (camera) => change({ camera }));
    this.motion = createChoice('motion', MOTION_CHOICES, 'compact', (motion) => change({ motion }));
    this.steering = createChoice('steering', STEERING_CHOICES, 'compact', (steering) => change({ steering }));
    this.accelerator = createChoice('accelerator', ACCELERATOR_CHOICES, 'compact', (accelerator) =>
      change({ accelerator }),
    );
    this.touchPad = createChoice('touch-pad', TOUCH_PAD_CHOICES, 'compact', (touchPad) => change({ touchPad }));
    this.screen = createChoice('screen', SCREEN_CHOICES, 'compact', (screen) => change({ screen }));
    this.fullscreen = button('secondary', () => actions.toggleFullscreen(), this.fullscreenText);
    this.setUp = button('secondary', () => this.openSetUp(this.setUp, actions.setUpGamepad), this.setUpText);
    this.setUpOther = button(
      'secondary',
      () => this.openSetUp(this.setUpOther, actions.setUpOtherGamepad),
      this.setUpOtherText,
    );
    this.setUpOpener = this.setUp;
    this.volume.addEventListener('input', () => {
      this.showVolume();
      change({ volume: Number(this.volume.value) / 100 });
    });
    this.mute.addEventListener('change', () => change({ muted: this.mute.checked }));
    this.root = element(
      'section',
      { class: 'screen sheet', hidden: true },
      element(
        'div',
        { class: 'sheet-body' },
        this.title,
        this.language.root,
        element(
          'div',
          { class: 'volume' },
          this.volumeLabel,
          this.volume,
          this.volumeValue,
          element('label', { class: 'switch' }, this.mute, this.muteText),
        ),
        this.quality.root,
        this.camera.root,
        this.motion.root,
        this.screen.root,
        this.fullscreen,
        this.onScreenTitle,
        this.steering.root,
        this.accelerator.root,
        this.touchPad.root,
        this.gamepadTitle,
        this.gamepadText,
        this.setUp,
        this.setUpOther,
        element('div', { class: 'sheet-actions' }, button('primary', () => actions.back(), this.backText)),
      ),
    );
  }

  private openSetUp(opener: HTMLButtonElement, setUp: () => void): void {
    this.setUpOpener = opener;
    setUp();
  }

  private showVolume(): void {
    this.volume.style.setProperty('--fill', `${this.volume.value}%`);
    setText(this.volumeValue, `${this.volume.value} %`);
  }

  showFullscreen(messages: Messages, status: FullscreenStatus): void {
    this.fullscreen.hidden = !status.possible;
    setText(this.fullscreenText, status.active ? messages.leaveFullScreen : messages.fillScreen);
  }

  showGamepad(messages: Messages, [status, other]: GamepadStatus[]): void {
    this.setUp.hidden = !status?.adjustable;
    this.setUpOther.hidden = !other;
    if (other) setText(this.setUpOtherText, `${messages.padSetUp}: ${other.name}`);
    if (!status) setText(this.gamepadText, messages.padNone);
    else setText(this.gamepadText, `${status.name}: ${(status.known ? messages.padReady : messages.padUnknown).toLowerCase()}`);
  }

  update(messages: Messages, settings: Settings): void {
    setText(this.title, messages.settings);
    this.root.setAttribute('aria-label', messages.settings);
    setText(this.backText, messages.back);
    setText(this.volumeLabel, messages.volume);
    setText(this.muteText, messages.mute);
    this.volume.value = String(Math.round(settings.volume * 100));
    this.showVolume();
    this.mute.checked = settings.muted;
    this.language.translate(messages.language, LANGUAGE_NAMES);
    this.quality.translate(messages.quality, {
      auto: messages.qualityAuto,
      low: messages.qualityLow,
      medium: messages.qualityMedium,
      high: messages.qualityHigh,
    });
    this.camera.translate(messages.camera, { follow: messages.cameraFollow, north: messages.cameraNorth });
    this.motion.translate(messages.motion, { auto: messages.auto, on: messages.on, off: messages.off });
    setText(this.onScreenTitle, messages.onScreen);
    setText(this.gamepadTitle, messages.gamepad);
    setText(this.setUpText, messages.padSetUp);
    this.steering.translate(messages.steering, { arrows: messages.steeringArrows, stick: messages.steeringStick });
    this.accelerator.translate(messages.accelerator, {
      auto: messages.acceleratorAuto,
      pedals: messages.acceleratorPedals,
    });
    this.touchPad.translate(messages.showOnScreen, {
      auto: messages.auto,
      always: messages.always,
      never: messages.never,
    });
    this.screen.translate(messages.screen, { auto: messages.screenAuto, landscape: messages.screenLandscape });
    this.steering.set(settings.steering);
    this.accelerator.set(settings.accelerator);
    this.touchPad.set(settings.touchPad);
    this.screen.set(settings.screen);
    this.language.set(settings.language);
    this.quality.set(settings.quality);
    this.camera.set(settings.camera);
    this.motion.set(settings.motion);
  }
}
