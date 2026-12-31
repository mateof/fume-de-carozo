import type { Messages } from '../../i18n/messages';
import { button, element, icon, ICONS, setText } from '../dom';

export interface MenuActions {
  race(): void;
  openCourse(): void;
  openGarage(): void;
  openControls(): void;
  openSettings(): void;
  setUpGamepad(): void;
}

export interface MenuPictures {
  map: HTMLCanvasElement;
  vehicle: HTMLCanvasElement;
}

export interface MenuView {
  track: string;
  conditions: string;
  vehicle: string;
  vehicleKind: string;
}

const LOGO_KERNELS = 26;

export class MenuScreen {
  readonly root: HTMLElement;
  readonly start: HTMLButtonElement;
  readonly course: HTMLButtonElement;
  readonly garage: HTMLButtonElement;
  readonly controls: HTMLButtonElement;
  readonly settings: HTMLButtonElement;
  readonly gamepad: HTMLButtonElement;
  private readonly tagline = element('p', { class: 'tagline' });
  private readonly courseName = element('b');
  private readonly courseNote = element('small');
  private readonly vehicleName = element('b');
  private readonly vehicleNote = element('small');
  private readonly raceText = element('span');
  private readonly controlsText = element('span');
  private readonly settingsText = element('span');
  private readonly gamepadText = element('span');

  constructor(actions: MenuActions, pictures: MenuPictures) {
    this.start = button('primary', () => actions.race(), this.raceText, icon(ICONS.turbo));
    this.course = button(
      'pick',
      () => actions.openCourse(),
      pictures.map,
      element('span', {}, this.courseName, ' ', this.courseNote),
      icon(ICONS.right),
    );
    this.garage = button(
      'pick',
      () => actions.openGarage(),
      pictures.vehicle,
      element('span', {}, this.vehicleName, ' ', this.vehicleNote),
      icon(ICONS.right),
    );
    this.controls = button('secondary', () => actions.openControls(), this.controlsText);
    this.settings = button('secondary', () => actions.openSettings(), this.settingsText);
    this.gamepad = button('secondary offer', () => actions.setUpGamepad(), this.gamepadText);
    this.gamepad.hidden = true;
    const cob = element('div', { class: 'logo-cob', 'aria-hidden': 'true' });
    for (let i = 0; i < LOGO_KERNELS; i++) {
      const kernel = element('i');
      kernel.style.setProperty('--step', String(Math.floor(i / 2)));
      cob.append(kernel);
    }
    this.root = element(
      'section',
      { class: 'screen menu', 'aria-label': 'Fume de Carozo' },
      element('header', { class: 'logo' }, element('h1', {}, 'Fume de', element('br'), 'Carozo'), cob, this.tagline),
      element(
        'div',
        { class: 'menu-panel' },
        this.course,
        this.garage,
        this.start,
        element('div', { class: 'menu-more' }, this.controls, this.settings, this.gamepad),
      ),
    );
  }

  update(messages: Messages, view: MenuView): void {
    setText(this.tagline, messages.tagline);
    setText(this.courseName, view.track);
    setText(this.courseNote, view.conditions);
    setText(this.vehicleName, view.vehicle);
    setText(this.vehicleNote, view.vehicleKind ? `${messages.garage} · ${view.vehicleKind}` : messages.garage);
    setText(this.raceText, messages.race);
    setText(this.controlsText, messages.controls);
    setText(this.settingsText, messages.settings);
    setText(this.gamepadText, messages.padOffer);
  }
}
