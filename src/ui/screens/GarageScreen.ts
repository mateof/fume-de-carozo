import {
  type CarAppearance,
  type DriverAppearance,
  type Entrant,
  HELMETS,
  STRIPES,
} from '../../garage/appearance';
import { keepLetters, NAME_LENGTH, nextName } from '../../garage/names';
import { cssPaint, PAINT_IDS, paintId, type PaintId, PAINTS } from '../../garage/paints';
import { HIGHEST_NUMBER, LOWEST_NUMBER } from '../../garage/parseGarage';
import { ratingsOf } from '../../garage/ratings';
import type { Language, Messages } from '../../i18n/messages';
import { PAINT_NAMES } from '../../i18n/paints';
import { VEHICLE_NAMES, VEHICLE_TEXTS } from '../../i18n/vehicles';
import { type VehicleId, VEHICLES } from '../../sim/vehicles';
import { createChoice } from '../choice';
import { button, element, icon, ICONS, setText } from '../dom';
import { createPicker, type Picker } from '../picker';
import { RatingBars } from '../RatingBars';
import { createScrollArea } from '../scrollArea';
import { createTabs } from '../tabs';

export interface GarageActions {
  changeCar(change: Partial<CarAppearance>): void;
  changeDriver(change: Partial<DriverAppearance>): void;
  back(): void;
}

export type GarageTab = 'vehicle' | 'paint' | 'driver';

function swatch(id: PaintId): HTMLElement {
  const node = element('span', { class: 'swatch' });
  node.style.setProperty('--paint', cssPaint(PAINTS[id]));
  return node;
}

const swatches = (name: string, onPick: (paint: number) => void): Picker<PaintId> =>
  createPicker(name, PAINT_IDS, 'swatches', swatch, (id) => onPick(PAINTS[id]));

export class GarageScreen {
  readonly root: HTMLElement;
  readonly model = element('div', { class: 'garage-model', 'aria-hidden': 'true' });
  readonly portraits: Record<VehicleId, HTMLCanvasElement>;
  tab: GarageTab = 'vehicle';
  private readonly tabs;
  private readonly vehicles: Picker<VehicleId>;
  private readonly backText = element('span');
  private readonly doneText = element('span');
  private readonly name = element('h2');
  private readonly kind = element('p', { class: 'garage-kind' });
  private readonly trait = element('p', { class: 'garage-trait' });
  private readonly line = element('p', { class: 'garage-line' });
  private readonly bars = new RatingBars();
  private readonly paint;
  private readonly stripe;
  private readonly stripePaint;
  private readonly trim;
  private readonly helmet;
  private readonly helmetPaint;
  private readonly helmetAccent;
  private readonly suit;
  private readonly numberLabel = element('label', { for: 'car-number' });
  private readonly numberValue = element('output', { for: 'car-number' });
  private readonly number = element('input', {
    type: 'range',
    id: 'car-number',
    min: String(LOWEST_NUMBER),
    max: String(HIGHEST_NUMBER),
  });
  private readonly driverLabel = element('label', { for: 'driver-name' });
  private readonly driver = element('input', {
    type: 'text',
    id: 'driver-name',
    maxlength: String(NAME_LENGTH),
    autocomplete: 'off',
    autocorrect: 'off',
    spellcheck: 'false',
    enterkeyhint: 'done',
  });
  private readonly anotherText = element('span');

  constructor(private readonly actions: GarageActions) {
    this.portraits = Object.fromEntries(VEHICLES.map((vehicle) => [vehicle, element('canvas')])) as Record<
      VehicleId,
      HTMLCanvasElement
    >;
    this.vehicles = createPicker(
      'vehicle',
      VEHICLES,
      'strip scrolls',
      (vehicle) => this.portraits[vehicle],
      (vehicle) => actions.changeCar({ vehicle }),
    );
    this.paint = swatches('paint', (paint) => actions.changeCar({ paint }));
    this.stripe = createChoice('stripe', STRIPES, 'compact', (stripe) => actions.changeCar({ stripe }));
    this.stripePaint = swatches('stripe-paint', (stripePaint) => actions.changeCar({ stripePaint }));
    this.trim = swatches('trim', (trim) => actions.changeCar({ trim }));
    this.helmet = createChoice('helmet', HELMETS, 'compact', (helmet) => actions.changeDriver({ helmet }));
    this.helmetPaint = swatches('helmet-paint', (helmetPaint) => actions.changeDriver({ helmetPaint }));
    this.helmetAccent = swatches('helmet-accent', (helmetAccent) => actions.changeDriver({ helmetAccent }));
    this.suit = swatches('suit', (suit) => actions.changeDriver({ suit }));
    this.number.addEventListener('input', () => {
      this.showNumber();
      actions.changeCar({ number: Number(this.number.value) });
    });
    this.driver.addEventListener('input', (event) => {
      if (!(event as InputEvent).isComposing) this.takeName();
    });
    this.driver.addEventListener('compositionend', () => this.takeName());
    const vehiclePanel = element(
      'div',
      { class: 'garage-vehicle' },
      element('div', { class: 'garage-about' }, this.name, this.kind, this.trait, this.bars.root),
      this.vehicles.root,
    );
    const paintPanel = createScrollArea(
      'garage-groups',
      this.paint.root,
      this.stripe.root,
      this.stripePaint.root,
      this.trim.root,
    );
    const driverPanel = createScrollArea(
      'garage-groups',
      this.helmet.root,
      this.helmetPaint.root,
      this.helmetAccent.root,
      this.suit.root,
      element('div', { class: 'volume' }, this.numberLabel, this.number, this.numberValue),
      element(
        'div',
        { class: 'driver-name' },
        this.driverLabel,
        this.driver,
        button('secondary', () => this.rename(nextName(this.driver.value)), this.anotherText),
      ),
    );
    this.tabs = createTabs(
      'garage',
      { vehicle: vehiclePanel, paint: paintPanel, driver: driverPanel },
      (tab) => this.open(tab),
    );
    this.root = element(
      'section',
      { class: 'screen garage', hidden: true },
      button('secondary back', () => actions.back(), icon(ICONS.left), this.backText),
      this.model,
      this.line,
      this.tabs.root,
      vehiclePanel,
      paintPanel,
      driverPanel,
      element('div', { class: 'garage-done' }, button('primary', () => actions.back(), this.doneText)),
    );
    this.tabs.open('vehicle');
  }

  get entry(): HTMLElement | undefined {
    return this.vehicles.chosen();
  }

  begin(): void {
    this.tabs.open('vehicle');
  }

  private open(tab: GarageTab): void {
    this.tab = tab;
    this.root.dataset.tab = tab;
  }

  private takeName(): void {
    this.rename(keepLetters(this.driver.value));
  }

  private rename(name: string): void {
    if (this.driver.value !== name) this.driver.value = name;
    this.actions.changeDriver({ name: name.trim() });
  }

  private showNumber(): void {
    const { value } = this.number;
    const share = (Number(value) - LOWEST_NUMBER) / (HIGHEST_NUMBER - LOWEST_NUMBER);
    this.number.style.setProperty('--fill', `${share * 100}%`);
    setText(this.numberValue, value);
  }

  update(messages: Messages, language: Language, { car, driver }: Entrant): void {
    this.root.setAttribute('aria-label', messages.garage);
    setText(this.backText, messages.back);
    setText(this.doneText, messages.done);
    this.tabs.translate(messages.garage, { vehicle: messages.vehicle, paint: messages.paint, driver: messages.driver });
    this.translateGroups(messages, language);
    this.showVehicle(messages, language, car.vehicle);
    this.vehicles.set(car.vehicle);
    this.paint.set(paintId(car.paint));
    this.stripe.set(car.stripe);
    this.stripePaint.set(paintId(car.stripePaint));
    this.trim.set(paintId(car.trim));
    this.helmet.set(driver.helmet);
    this.helmetPaint.set(paintId(driver.helmetPaint));
    this.helmetAccent.set(paintId(driver.helmetAccent));
    this.suit.set(paintId(driver.suit));
    this.number.value = String(car.number);
    this.showNumber();
    if (document.activeElement !== this.driver) this.driver.value = driver.name;
  }

  private showVehicle(messages: Messages, language: Language, vehicle: VehicleId): void {
    const { kind, trait, line } = VEHICLE_TEXTS[language][vehicle];
    setText(this.name, VEHICLE_NAMES[vehicle]);
    setText(this.kind, kind);
    this.kind.hidden = kind === '';
    setText(this.trait, trait);
    setText(this.line, line);
    this.bars.show(messages, ratingsOf(vehicle));
  }

  private translateGroups(messages: Messages, language: Language): void {
    const paints = PAINT_NAMES[language];
    this.vehicles.translate(messages.vehicle, VEHICLE_NAMES);
    this.paint.translate(messages.color, paints);
    this.stripe.translate(messages.pattern, {
      none: messages.patternNone,
      center: messages.patternCenter,
      double: messages.patternDouble,
      cob: messages.patternCob,
    });
    this.stripePaint.translate(messages.patternColor, paints);
    this.trim.translate(messages.trim, paints);
    this.helmet.translate(messages.helmet, {
      plain: messages.helmetPlain,
      band: messages.helmetBand,
      halves: messages.helmetHalves,
    });
    this.helmetPaint.translate(messages.helmetColor, paints);
    this.helmetAccent.translate(messages.helmetAccent, paints);
    this.suit.translate(messages.suit, paints);
    setText(this.numberLabel, messages.number);
    setText(this.driverLabel, messages.name);
    setText(this.anotherText, messages.anotherName);
  }
}
