import { LANGUAGE_NAMES, LANGUAGES, type Messages } from '../../i18n/messages';
import { QUALITY_CHOICES } from '../../render/quality';
import { CAMERA_CHOICES, MOTION_CHOICES, type Settings } from '../../storage/profile';
import { createChoice } from '../choice';
import { button, element, setText } from '../dom';

export class SettingsScreen {
  readonly root: HTMLElement;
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

  constructor(change: (settings: Partial<Settings>) => void, back: () => void) {
    this.language = createChoice('language', LANGUAGES, 'compact', (language) => change({ language }));
    this.quality = createChoice('quality', QUALITY_CHOICES, 'compact', (quality) => change({ quality }));
    this.camera = createChoice('camera', CAMERA_CHOICES, 'compact', (camera) => change({ camera }));
    this.motion = createChoice('motion', MOTION_CHOICES, 'compact', (motion) => change({ motion }));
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
        element('div', { class: 'sheet-actions' }, button('primary', back, this.backText)),
      ),
    );
  }

  private showVolume(): void {
    this.volume.style.setProperty('--fill', `${this.volume.value}%`);
    setText(this.volumeValue, `${this.volume.value} %`);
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
    this.language.set(settings.language);
    this.quality.set(settings.quality);
    this.camera.set(settings.camera);
    this.motion.set(settings.motion);
  }
}
