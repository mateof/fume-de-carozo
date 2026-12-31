import { GameAudio } from '../audio/GameAudio';
import { USUAL_CONDITIONS } from '../atmosphere/choices';
import { gustArrow } from '../atmosphere/gusts';
import type { Entrant } from '../garage/appearance';
import { MESSAGES, type Messages } from '../i18n/messages';
import { TRACK_NAMES, TRACK_PLACES } from '../i18n/tracks';
import { VEHICLE_NAMES, VEHICLE_TEXTS } from '../i18n/vehicles';
import type { Bindings } from '../input/bindings';
import { FreshPresses } from '../input/FreshPresses';
import type { MenuCommand } from '../input/controls';
import { gamepadFamily, gamepadName } from '../input/gamepadNames';
import type { ConnectedPad } from '../input/Gamepads';
import { InputHub } from '../input/InputHub';
import { firstGuess, QualityGovernor } from '../render/quality';
import { PORTRAIT_SIZE } from '../render/garage/Showroom';
import { RaceView } from '../render/RaceView';
import { PLAYER_SLOT } from '../sim/ai/field';
import { handlingOf } from '../sim/handling';
import { angleDelta } from '../sim/math';
import { IDLE_INPUT } from '../sim/race';
import { recommendedTurbo } from '../sim/shortcut';
import { standings } from '../sim/standings';
import { type Track, TRACK_IDS, type TrackId } from '../sim/track/types';
import { COUNTDOWN_SECONDS, TICK_RATE, TURBO } from '../sim/tuning';
import type { SimEvent } from '../sim/types';
import { speedOf } from '../sim/vehicle';
import type { ProfileStore, Settings } from '../storage/profile';
import { conditionsText } from '../ui/conditionsText';
import { button, element, icon, ICONS } from '../ui/dom';
import { Hud } from '../ui/Hud';
import { Minimap } from '../ui/Minimap';
import { isWriting, moveFocus, runCommand } from '../ui/navigate';
import { ControlsScreen } from '../ui/screens/ControlsScreen';
import { CourseScreen } from '../ui/screens/CourseScreen';
import { GamepadScreen } from '../ui/screens/GamepadScreen';
import { GarageScreen } from '../ui/screens/GarageScreen';
import { LoadingScreen } from '../ui/screens/LoadingScreen';
import { MenuScreen } from '../ui/screens/MenuScreen';
import { PauseScreen } from '../ui/screens/PauseScreen';
import { ResultsScreen } from '../ui/screens/ResultsScreen';
import { SettingsScreen } from '../ui/screens/SettingsScreen';
import type { Stage } from '../ui/Stage';
import { TouchPad } from '../ui/TouchPad';
import { createTrackMap } from '../ui/trackMap';
import { Courses } from './Courses';
import { Portraits } from './Portraits';
import { RaceSession } from './RaceSession';
import { type RaceSetup, sessionOptions, setUpRace } from './RaceSetup';
import { TrackLoading } from './TrackLoading';

type Mode = 'menu' | 'loading' | 'race' | 'paused' | 'results';
type OpenSheet = 'controls' | 'settings' | 'gamepad' | 'course' | 'garage';
type Sheet = OpenSheet | null;

const ATTRACT_LAPS = 60;
const ATTRACT_HEAD_START = 7;
const RESULTS_DELAY = 1.6;
const RESULTS_GUARD = 1;
const MAX_FRAME = 0.1;
const PREVIEW_DELAY = 0.4;
const POINT_AT_PLAYER = 2;
const MENU_MAP = { width: 96, height: 72 };
const COURSE_MAP = { width: 240, height: 180 };
const THUMBNAIL_MAP = { width: 112, height: 84 };
const MENU_KEYS: Readonly<Record<string, MenuCommand>> = { ArrowUp: 'up', ArrowDown: 'down' };

export class Game {
  private readonly courses = new Courses();
  private readonly view: RaceView;
  private readonly hub = new InputHub();
  private readonly audio = new GameAudio();
  private readonly minimap: Minimap;
  private readonly hud: Hud;
  private readonly pad = new TouchPad(this.hub);
  private readonly menu: MenuScreen;
  private readonly menuMap = element('canvas');
  private readonly loadingScreen: LoadingScreen;
  private readonly courseScreen: CourseScreen;
  private readonly garageScreen: GarageScreen;
  private readonly portraits: Portraits;
  private readonly settingsScreen: SettingsScreen;
  private readonly controlsScreen: ControlsScreen;
  private readonly gamepadScreen: GamepadScreen;
  private readonly pauseScreen: PauseScreen;
  private readonly results: ResultsScreen;
  private readonly pauseButton: HTMLButtonElement;
  private readonly calmQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly governor: QualityGovernor;
  private loading: TrackLoading | null = null;
  private mapped: TrackId | null = null;
  private leftWhileLoading = false;
  private setup: RaceSetup;
  private session: RaceSession;
  private mode: Mode = 'menu';
  private sheet: Sheet = null;
  private sheetBehind: Sheet = null;
  private gamepadsSeen = '';
  private readonly turnedDown = new Set<string>();
  private lastFrame = 0;
  private finishedFor = 0;
  private resultsFor = 0;
  private previewIn = 0;
  private pointFor = 0;
  private readonly presses = new FreshPresses();
  private records = { race: false, lap: false };

  constructor(
    canvas: HTMLCanvasElement,
    private readonly overlay: HTMLElement,
    private readonly store: ProfileStore,
    private readonly stage: Stage,
  ) {
    const track = this.courses.track(store.profile.settings.track);
    this.setup = setUpRace(track.definition.id, store.profile);
    const { entrants } = this.setup;
    this.view = new RaceView(canvas, track, entrants);
    this.minimap = new Minimap(track, entrants, PLAYER_SLOT);
    this.hud = new Hud(this.minimap);
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    if (coarse) this.hub.use('touch');
    this.governor = new QualityGovernor(firstGuess(coarse, navigator.hardwareConcurrency || 4));
    const portrait = element('canvas');
    this.menu = new MenuScreen(
      {
        race: () => this.startRace(),
        openCourse: () => this.openSheet('course'),
        openGarage: () => this.openGarage(),
        openControls: () => this.openSheet('controls'),
        openSettings: () => this.openSheet('settings'),
        setUpGamepad: () => this.setUpGamepad(this.hub.gamepads.stranger),
      },
      { map: this.menuMap, vehicle: portrait },
    );
    this.courseScreen = new CourseScreen({
      choose: (change) => this.chooseCourse(change),
      race: () => this.startRace(),
      back: () => this.closeSheet(),
    });
    for (const id of TRACK_IDS) this.drawMap(id, THUMBNAIL_MAP, this.courseScreen.thumbnails[id]);
    this.loadingScreen = new LoadingScreen({
      retry: () => this.startRace(),
      menu: () => this.openMenu(),
    });
    this.garageScreen = new GarageScreen({
      changeCar: (change) => this.changeGarage({ car: { ...this.garage.car, ...change } }),
      changeDriver: (change) => this.changeGarage({ driver: { ...this.garage.driver, ...change } }),
      back: () => this.closeSheet(),
    });
    for (const canvas of [portrait, ...Object.values(this.garageScreen.portraits)]) {
      canvas.width = PORTRAIT_SIZE;
      canvas.height = PORTRAIT_SIZE;
    }
    this.portraits = new Portraits(
      (entrant, target) => this.view.drawPortrait(entrant, target),
      portrait,
      this.garageScreen.portraits,
    );
    this.settingsScreen = new SettingsScreen({
      change: (settings) => this.changeSettings(settings),
      setUpGamepad: () => this.setUpGamepad(this.settingsGamepads[0] ?? null),
      setUpOtherGamepad: () => this.setUpGamepad(this.settingsGamepads[1] ?? null),
      toggleFullscreen: () => void this.stage.toggleFullscreen(),
      back: () => this.closeSheet(),
    });
    this.controlsScreen = new ControlsScreen(() => this.closeSheet());
    this.gamepadScreen = new GamepadScreen({
      save: (bindings) => this.saveBindings(bindings),
      close: () => this.closeSheet(),
    });
    this.pauseScreen = new PauseScreen({
      resume: () => this.resume(),
      restart: () => this.startRace(this.setup),
      openControls: () => this.openSheet('controls'),
      openSettings: () => this.openSheet('settings'),
      setUpGamepad: () => this.setUpGamepad(this.hub.gamepads.stranger),
      quit: () => this.openMenu(),
    });
    this.results = new ResultsScreen(entrants, {
      again: () => this.startRace(),
      changeTrack: () => this.changeTrack(),
      menu: () => this.openMenu(),
    });
    this.pauseButton = button('pause-button', () => this.pause(), icon(ICONS.pause));
    overlay.append(
      this.hud.root,
      this.hud.you,
      this.pad.root,
      this.pauseButton,
      this.menu.root,
      this.courseScreen.root,
      this.loadingScreen.root,
      this.garageScreen.root,
      this.pauseScreen.root,
      this.results.root,
      this.settingsScreen.root,
      this.controlsScreen.root,
      this.gamepadScreen.root,
    );
    this.session = this.attractSession();
    this.applySettings();
    this.listen(canvas);
    this.show('menu');
  }

  private get track(): Track {
    return this.courses.track(this.view.trackId);
  }

  private drawMap(id: TrackId, { width, height }: { width: number; height: number }, canvas: HTMLCanvasElement): void {
    createTrackMap(this.courses.track(id), width, canvas, height);
  }

  private showMaps(): void {
    const { track } = this.settings;
    if (track === this.mapped) return;
    this.mapped = track;
    this.drawMap(track, MENU_MAP, this.menuMap);
    this.drawMap(track, COURSE_MAP, this.courseScreen.map);
    this.drawMap(track, COURSE_MAP, this.loadingScreen.map);
  }

  private get settings(): Settings {
    return this.store.profile.settings;
  }

  private get garage(): Entrant {
    return this.store.profile.garage;
  }

  private get messages(): Messages {
    return MESSAGES[this.settings.language];
  }

  private listen(canvas: HTMLCanvasElement): void {
    this.stage.onResize = () => this.fitStage();
    this.stage.onFullscreen = () => this.showFullscreen();
    window.addEventListener('blur', () => this.pause());
    document.addEventListener('visibilitychange', () => {
      this.audio.setAway(document.hidden);
      if (document.hidden) this.pause();
    });
    canvas.addEventListener('webglcontextlost', () => this.pause());
    this.hub.onGamepadLost = () => this.pause();
    this.hub.gamepads.bindingsFor = (id) => this.store.bindingsFor(id);
    this.hub.gamepads.onStrangerPress = () => this.greetStranger();
    for (const type of ['pointerup', 'keydown'] as const) {
      window.addEventListener(type, () => this.audio.unlock());
    }
    window.addEventListener('keydown', (event) => this.onKey(event));
    window.addEventListener('keyup', (event) => this.dropStalePress(event));
    this.overlay.addEventListener('click', (event) => {
      if (event.target instanceof Element && event.target.closest('button')) this.audio.click();
    });
    this.calmQuery.addEventListener('change', () => this.applySettings());
    this.hub.onDevice = (device) => {
      this.overlay.dataset.device = device;
      this.showPad();
    };
    this.overlay.dataset.device = this.hub.touching ? 'touch' : 'keyboard';
  }

  private get resultsJustShown(): boolean {
    return this.mode === 'results' && this.resultsFor < RESULTS_GUARD;
  }

  private dropStalePress(event: KeyboardEvent): boolean {
    if (this.mode !== 'results' || !this.presses.isStale(event, this.resultsJustShown)) return false;
    event.preventDefault();
    return true;
  }

  private onKey(event: KeyboardEvent): void {
    if (this.dropStalePress(event)) return;
    if (event.isComposing || (event.repeat && !MENU_KEYS[event.code])) return;
    if (event.code === 'Enter' && isWriting(event)) {
      moveFocus(this.activeScreen(), 1);
      return;
    }
    if (event.code === 'Escape' || (event.code === 'KeyP' && (this.mode === 'race' || this.mode === 'paused'))) {
      event.preventDefault();
      this.goBack();
      return;
    }
    const command = MENU_KEYS[event.code];
    if (!command || this.mode === 'race') return;
    event.preventDefault();
    runCommand(this.activeScreen(), command);
  }

  private goBack(): void {
    if (this.sheet) this.closeSheet();
    else if (this.mode === 'loading') this.openMenu();
    else if (this.mode === 'race') this.pause();
    else if (this.mode === 'paused') this.resume();
    else if (this.mode === 'results') this.openMenu();
  }

  private get sheets(): Record<OpenSheet, HTMLElement> {
    return {
      controls: this.controlsScreen.root,
      settings: this.settingsScreen.root,
      gamepad: this.gamepadScreen.root,
      course: this.courseScreen.root,
      garage: this.garageScreen.root,
    };
  }

  private activeScreen(): HTMLElement {
    if (this.sheet) return this.sheets[this.sheet];
    if (this.mode === 'paused') return this.pauseScreen.root;
    if (this.mode === 'loading') return this.loadingScreen.root;
    return this.mode === 'results' ? this.results.root : this.menu.root;
  }

  private lineUp(setup: RaceSetup): void {
    const { entrants, hour, weather } = setup;
    if (JSON.stringify(entrants) !== JSON.stringify(this.setup.entrants)) this.view.changeEntrants(entrants);
    this.setup = setup;
    this.view.setHour(hour);
    this.minimap.follow(this.track);
    this.minimap.entrants = entrants;
    this.results.entrants = entrants;
    const { vehicle } = entrants[PLAYER_SLOT].car;
    this.hud.markShortcutTurbo(recommendedTurbo(this.track, handlingOf(vehicle, weather)));
    this.overlay.dataset.backdrop = hour === 'day' || weather === 'snow' || weather === 'wind' ? 'bright' : 'dark';
  }

  private freshSetup(track = this.settings.track): RaceSetup {
    return setUpRace(track, this.store.profile);
  }

  private attractSession(): RaceSession {
    this.previewIn = 0;
    this.lineUp(this.freshSetup(this.view.trackId));
    const session = new RaceSession(this.track, this.courses.routesOf(this.view.trackId), {
      ...sessionOptions(this.setup),
      difficulty: 'hard',
      withPlayer: false,
      laps: ATTRACT_LAPS,
    });
    session.skip(COUNTDOWN_SECONDS + ATTRACT_HEAD_START);
    return session;
  }

  private attract(): void {
    this.session = this.attractSession();
    this.view.resetEffects();
    this.view.showCountdown(0, true);
    this.view.rig.cut();
  }

  private refreshPreview(dt: number): void {
    if (this.previewIn <= 0) return;
    this.previewIn -= dt;
    if (this.previewIn <= 0) this.attract();
  }

  private show(mode: Mode): void {
    this.mode = mode;
    this.menu.root.hidden = mode !== 'menu' || this.sheet !== null;
    this.pauseScreen.root.hidden = mode !== 'paused' || this.sheet !== null;
    this.loadingScreen.root.hidden = mode !== 'loading';
    this.results.root.hidden = mode !== 'results' || this.sheet !== null;
    for (const [name, root] of Object.entries(this.sheets)) root.hidden = name !== this.sheet;
    this.hud.show(mode === 'race' || mode === 'paused');
    this.pauseButton.hidden = mode !== 'race';
    this.showPad();
    this.hub.driving = mode === 'race';
    this.overlay.dataset.mode = mode;
    if (mode === 'race') {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    } else {
      this.activeScreen().scrollTop = 0;
      this.focusEntry();
    }
  }

  private focusEntry(): void {
    if (this.sheet === 'garage') this.garageScreen.entry?.focus();
    else if (this.sheet === 'course') this.courseScreen.entry?.focus({ preventScroll: true });
    else if (this.sheet === null && this.mode === 'menu') this.menu.start.focus({ preventScroll: true });
    else moveFocus(this.activeScreen(), 0);
  }

  private showPad(): void {
    const { touchPad, accelerator } = this.settings;
    const wanted = touchPad === 'always' || (touchPad === 'auto' && this.hub.touching);
    this.overlay.dataset.pads = wanted ? accelerator : 'none';
    this.pad.show(this.mode === 'race' && wanted);
  }

  private openGarage(): void {
    this.garageScreen.begin();
    this.view.showroom.show(this.garage);
    this.openSheet('garage');
  }

  private changeGarage(change: Partial<Entrant>): void {
    this.store.profile.garage = { ...this.garage, ...change };
    this.store.save();
    this.view.showroom.show(this.garage);
    this.showChoices();
  }

  private chooseCourse(change: Partial<Settings>): void {
    this.changeSettings(change);
    this.previewIn = PREVIEW_DELAY;
  }

  private openSheet(sheet: OpenSheet): void {
    this.sheetBehind = this.sheet;
    this.sheet = sheet;
    this.show(this.mode);
  }

  private closeSheet(): void {
    const closed = this.sheet;
    if (closed === null) return;
    this.sheet = this.sheetBehind;
    this.sheetBehind = null;
    if (closed === 'gamepad') this.leaveGamepadSetup();
    if (closed === 'garage') this.attract();
    this.show(this.mode);
    const opener = this.openerOf(closed);
    if (opener.offsetParent !== null) opener.focus({ preventScroll: this.sheet === null });
  }

  private openerOf(closed: OpenSheet): HTMLElement {
    if (this.sheet === 'settings') return this.settingsScreen.setUpOpener;
    if (closed === 'course' || closed === 'garage') return this.menu[closed];
    return (this.mode === 'paused' ? this.pauseScreen : this.menu)[closed];
  }

  private get settingsGamepads(): ConnectedPad[] {
    const { stranger, inHand } = this.hub.gamepads;
    const shown = inHand?.mapping === 'standard' ? [stranger ?? inHand] : [inHand, stranger];
    return shown.filter((pad) => pad !== null);
  }

  private setUpGamepad(pad: ConnectedPad | null): void {
    if (!pad || this.sheet === 'gamepad') return;
    this.hub.gamepads.settingUp = pad.index;
    this.gamepadScreen.begin(pad.id);
    this.openSheet('gamepad');
  }

  private greetStranger(): void {
    const { stranger } = this.hub.gamepads;
    if (!stranger || this.turnedDown.has(stranger.id)) return;
    if (this.mode === 'menu' || this.mode === 'paused') this.setUpGamepad(stranger);
  }

  private saveBindings(bindings: Bindings): void {
    const pad = this.gamepadBeingSetUp;
    if (pad) this.store.saveBindings(pad.id, bindings);
  }

  private get gamepadBeingSetUp(): ConnectedPad | null {
    const { gamepads } = this.hub;
    return gamepads.settingUp === null ? null : gamepads.find(gamepads.settingUp);
  }

  private leaveGamepadSetup(): void {
    const pad = this.gamepadBeingSetUp;
    if (pad && !this.store.bindingsFor(pad.id)) this.turnedDown.add(pad.id);
    this.hub.gamepads.settingUp = null;
    this.hub.menuCommands();
    this.showGamepads();
  }

  private watchGamepads(elapsed: number): void {
    if (this.sheet === 'gamepad') {
      const pad = this.gamepadBeingSetUp;
      if (pad) this.gamepadScreen.update(pad, elapsed);
      else this.closeSheet();
      return;
    }
    const { inHand, stranger } = this.hub.gamepads;
    const seen = JSON.stringify([inHand, stranger].map((pad) => pad && [pad.index, pad.id]));
    if (seen === this.gamepadsSeen) return;
    this.gamepadsSeen = seen;
    this.showGamepads();
    if (stranger && this.mode === 'race') this.hud.say(this.messages.padInRace, 'plain', 3);
  }

  private showGamepads(): void {
    const { messages } = this;
    const { inHand, stranger } = this.hub.gamepads;
    this.menu.gamepad.hidden = !stranger;
    this.pauseScreen.gamepad.hidden = !stranger;
    this.settingsScreen.showGamepad(
      messages,
      this.settingsGamepads.map((pad) => ({
        name: gamepadName(pad.id) || messages.gamepad,
        known: pad !== stranger,
        adjustable: pad.mapping !== 'standard',
      })),
    );
    this.controlsScreen.update(messages, this.settings, {
      family: gamepadFamily(inHand?.id),
      bindings: inHand && this.hub.gamepads.bindingsOf(inHand),
    });
  }

  private showFullscreen(): void {
    const { canFillScreen, fillsScreen } = this.stage;
    this.settingsScreen.showFullscreen(this.messages, { possible: canFillScreen, active: fillsScreen });
  }

  private fitStage(): void {
    this.view.resize(this.stage.width, this.stage.height);
    this.pad.fit(this.stage.turned, this.stage.height > this.stage.width);
  }

  private startRace(setup = this.freshSetup()): void {
    void this.stage.holdLandscape();
    if (this.view.trackId !== this.settings.track) this.loadTrack();
    else this.beginRace(setup);
  }

  private loadTrack(): void {
    this.loading?.cancel();
    this.loading = new TrackLoading(this.prepareTrack(this.settings.track));
    this.leftWhileLoading = false;
    this.sheet = null;
    this.sheetBehind = null;
    this.showLoading(this.loading);
    this.show('loading');
  }

  private *prepareTrack(id: TrackId): Generator<number, void> {
    yield 0;
    this.courses.routesOf(id);
    yield* this.view.prepareTrack(this.courses.track(id));
  }

  private showLoading({ visible, progress, failed }: TrackLoading): void {
    this.loadingScreen.update(this.messages, { track: TRACK_NAMES[this.settings.track], visible, progress, failed });
  }

  private keepLoading(loading: TrackLoading, elapsed: number): void {
    if (loading.failed) return;
    const ready = loading.advance(elapsed);
    this.showLoading(loading);
    if (loading.failed) this.focusEntry();
    if (!ready) return;
    this.loading = null;
    this.beginRace(this.freshSetup());
    if (this.leftWhileLoading) this.pause();
  }

  private changeTrack(): void {
    this.openMenu();
    this.openSheet('course');
  }

  private beginRace(setup: RaceSetup): void {
    this.loading?.cancel();
    this.loading = null;
    this.sheet = null;
    this.sheetBehind = null;
    this.finishedFor = 0;
    this.records = { race: false, lap: false };
    this.pointFor = 0;
    this.previewIn = 0;
    this.lineUp(setup);
    this.session = new RaceSession(this.track, this.courses.routesOf(this.view.trackId), sessionOptions(setup));
    this.hub.release();
    this.view.resetEffects();
    this.view.showCountdown(0, false);
    this.view.rig.cut();
    this.show('race');
    if (this.view.contextLost) this.pause();
  }

  private showResults(): void {
    this.resultsFor = 0;
    this.presses.forget();
    this.show('results');
  }

  private openMenu(): void {
    this.loading?.cancel();
    this.loading = null;
    this.sheet = null;
    this.sheetBehind = null;
    this.finishedFor = 0;
    this.attract();
    this.applySettings();
    this.show('menu');
  }

  private pause(): void {
    if (this.mode === 'loading') this.leftWhileLoading = true;
    if (this.mode !== 'race') return;
    this.hub.release();
    this.show('paused');
  }

  private resume(): void {
    if (this.mode === 'paused' && !this.view.contextLost) this.show('race');
  }

  private changeSettings(change: Partial<Settings>): void {
    Object.assign(this.settings, change);
    this.store.save();
    this.applySettings();
    if (change.screen === 'landscape') void this.stage.holdLandscape();
  }

  private applySettings(): void {
    const { settings, messages } = this;
    const calm = settings.motion === 'on' || (settings.motion === 'auto' && this.calmQuery.matches);
    this.view.rig.settings = { mode: settings.camera, calm };
    this.view.setQuality(settings.quality === 'auto' ? this.governor.level : settings.quality);
    this.stage.set(settings.screen);
    this.fitStage();
    this.audio.setLevel(settings.volume, settings.muted);
    document.documentElement.lang = settings.language;
    this.overlay.dataset.calm = String(calm);
    this.hud.translate(messages);
    this.pad.translate(messages);
    this.pauseButton.setAttribute('aria-label', messages.pause);
    this.showChoices();
    this.settingsScreen.update(messages, settings);
    this.gamepadScreen.translate(messages);
    this.pauseScreen.update(messages);
    this.hub.selfDriven = settings.accelerator === 'auto' && settings.touchPad !== 'never';
    this.pad.arrange(settings.steering, settings.accelerator);
    this.showPad();
    this.showGamepads();
    this.showFullscreen();
  }

  private showChoices(): void {
    const { settings, messages, garage } = this;
    const { language, track, hour, sky, difficulty } = settings;
    const { vehicle } = garage.car;
    const usual = USUAL_CONDITIONS[track];
    this.showMaps();
    this.menu.update(messages, {
      track: TRACK_NAMES[track],
      conditions: conditionsText(messages, track, usual, hour, sky),
      vehicle: VEHICLE_NAMES[vehicle],
      vehicleKind: VEHICLE_TEXTS[language][vehicle].kind,
    });
    this.courseScreen.update(messages, {
      track,
      place: TRACK_PLACES[language][track],
      hour,
      sky,
      usual,
      difficulty,
      records: this.store.profile.records[track][difficulty],
      length: this.courses.track(track).main.length,
      laps: this.courses.track(track).definition.laps,
    });
    this.garageScreen.update(messages, language, garage);
  }

  start(): void {
    this.lastFrame = performance.now();
    const loop = (now: number): void => {
      window.requestAnimationFrame(loop);
      const elapsed = (now - this.lastFrame) / 1000;
      this.lastFrame = now;
      this.frame(elapsed);
    };
    window.requestAnimationFrame(loop);
  }

  private frame(elapsed: number): void {
    for (const command of this.hub.menuCommands()) this.onCommand(command);
    this.watchGamepads(elapsed);
    this.watchQuality(elapsed);
    const dt = Math.min(elapsed, MAX_FRAME);
    if (this.loading) {
      this.keepLoading(this.loading, elapsed);
      return;
    }
    if (this.mode === 'menu') {
      if (this.sheet === 'garage') {
        this.showGarage(dt);
        return;
      }
      this.portraits.drawChosen(this.garage);
      this.refreshPreview(dt);
    }
    const moving = this.mode !== 'paused';
    const racing = this.mode === 'race' && !this.session.playerFinished;
    const input = racing ? this.hub.drivingInput() : IDLE_INPUT;
    const events = moving ? this.session.advance(dt, input) : [];
    const { state } = this.session;
    this.view.handleEvents(events, state);
    if (this.session.options.withPlayer) this.react(events);
    if (moving) {
      this.view.update(this.session.poses(), state, this.session.inputs, this.session.obstacleTime, dt);
      this.moveCamera(dt);
    }
    const car = state.cars[PLAYER_SLOT];
    this.audio.update(this.track, state, PLAYER_SLOT, input, this.mode === 'race' || this.mode === 'results', car.heading);
    this.view.render();
    if (this.mode === 'race') this.updateHud(dt);
    if (this.mode === 'race' && this.session.playerFinished) {
      this.finishedFor += dt;
      if (this.finishedFor > RESULTS_DELAY) this.showResults();
    } else if (this.mode === 'results') {
      this.resultsFor += dt;
    }
    if (this.finishedFor > 0) this.updateResults();
    if (this.mode === 'menu' && state.phase === 'finished') this.session = this.attractSession();
  }

  private showGarage(dt: number): void {
    const { model, tab } = this.garageScreen;
    const { offsetLeft: x, offsetTop: y, offsetWidth: width, offsetHeight: height } = model;
    if (tab === 'vehicle') this.portraits.drawNext(this.garage);
    this.view.showroom.update(dt, this.view.rig.settings.calm);
    this.view.renderShowroom({ x, y, width, height });
  }

  private onCommand(command: MenuCommand): void {
    this.audio.unlock();
    if (command === 'pause') {
      if (this.mode === 'race' || this.mode === 'paused') this.goBack();
    } else if (this.mode !== 'race') {
      if (command === 'back') this.goBack();
      else if (command !== 'accept' || !this.resultsJustShown) runCommand(this.activeScreen(), command);
    }
  }

  private watchQuality(elapsed: number): void {
    if (this.settings.quality !== 'auto' || document.hidden || this.sheet === 'garage') return;
    const lower = this.governor.observe(elapsed);
    if (lower) this.view.setQuality(lower);
  }

  private moveCamera(dt: number): void {
    const visual = this.view.fleet.visuals[PLAYER_SLOT];
    const car = this.session.state.cars[PLAYER_SLOT];
    if (this.mode === 'menu') this.view.rig.cruise(visual, dt);
    else this.view.rig.followCar(visual, car.turboActive || car.boostTime > 0, dt);
  }

  private react(events: SimEvent[]): void {
    this.audio.handle(events, PLAYER_SLOT);
    const { messages } = this;
    const { rig } = this.view;
    for (const event of events) {
      if (event.type === 'count') {
        this.hud.showCount(String(event.remaining), false);
        this.view.showCountdown(COUNTDOWN_SECONDS - event.remaining + 1, false);
      } else if (event.type === 'go') {
        this.hud.showCount(messages.go, true);
        this.view.showCountdown(COUNTDOWN_SECONDS, true);
      } else if (event.type === 'bump' && event.other === PLAYER_SLOT) {
        rig.jolt(event.strength / 40);
      } else if ('car' in event && event.car === PLAYER_SLOT) {
        this.reactToOwn(event);
      }
    }
  }

  private reactToOwn(event: SimEvent): void {
    const { messages, hud } = this;
    const { rig } = this.view;
    switch (event.type) {
      case 'wall':
      case 'bump':
      case 'obstacle':
        rig.jolt(event.strength / 32);
        break;
      case 'landing':
        rig.jolt(event.strength / 26);
        break;
      case 'crate':
        rig.jolt(0.25);
        break;
      case 'driftBoost':
        hud.say(event.level === 2 ? messages.driftGreat : messages.driftGood, event.level === 2 ? 'great' : 'good', 1);
        break;
      case 'splash':
        hud.say(messages.splash, 'alert');
        break;
      case 'rescue':
        rig.cut();
        this.pointFor = POINT_AT_PLAYER;
        hud.say(messages.rescued, 'plain');
        break;
      case 'lap':
        this.announceLap(event.lap, event.best);
        break;
      case 'finish':
        this.recordResult();
        break;
      default:
        break;
    }
  }

  private announceLap(lap: number, best: boolean): void {
    const { laps } = this.session.state;
    if (lap >= laps) return;
    if (lap === laps - 1) this.hud.say(this.messages.lastLap, 'great', 2);
    else if (best && lap > 1) this.hud.say(this.messages.newBestLap, 'good', 2);
    else this.hud.say(`${this.messages.lap} ${lap + 1}`, 'plain', 1.6);
  }

  private recordResult(): void {
    const car = this.session.state.cars[PLAYER_SLOT];
    if (car.finishedAt === null) return;
    if (this.setup.countsForRecords) {
      this.records = this.store.addResult(this.view.trackId, this.setup.difficulty, car.finishedAt, car.bestLap, car.vehicle);
    }
    const place = standings(this.session.state).indexOf(PLAYER_SLOT) + 1;
    const { messages } = this;
    this.hud.say(place === 1 ? messages.winTitle : `${messages.position} ${place}`, place <= 3 ? 'great' : 'good', 3);
  }

  private updateHud(dt: number): void {
    const { state } = this.session;
    const car = state.cars[PLAYER_SLOT];
    this.hud.update(
      {
        position: standings(state).indexOf(PLAYER_SLOT) + 1,
        field: state.cars.length,
        lap: car.lap,
        laps: state.laps,
        time: car.finishedAt ?? state.time,
        bestLap: car.bestLap,
        speed: speedOf(car),
        turbo: car.turbo,
        turboActive: car.turboActive,
        turboReady: car.turbo >= TURBO.minToStart,
        wrongWay: car.wrongWay,
      },
      dt,
    );
    this.showGust();
    this.pointAtPlayer(dt);
    if (state.tick % (TICK_RATE / 20) === 0 || state.phase === 'countdown') this.minimap.draw(state.cars);
  }

  private showGust(): void {
    const { state } = this.session;
    const car = state.cars[PLAYER_SLOT];
    const windy = state.phase === 'racing' && car.place.road === 'main';
    const arrow = windy ? gustArrow(state, PLAYER_SLOT) : null;
    const angle = arrow ? angleDelta(this.view.rig.viewBearing, car.heading + arrow.angle) : 0;
    this.hud.showGust(arrow && { ...arrow, angle });
  }

  private pointAtPlayer(dt: number): void {
    this.pointFor = Math.max(0, this.pointFor - dt);
    const pointing = this.pointFor > 0 || this.session.state.phase === 'countdown';
    this.hud.pointAtPlayer(pointing ? this.view.spotAbove(PLAYER_SLOT) : null);
  }

  private updateResults(): void {
    const { state } = this.session;
    this.results.update(this.messages, {
      rows: standings(state).map((car) => ({
        car,
        finishedAt: state.cars[car].finishedAt,
        bestLap: state.cars[car].bestLap,
      })),
      player: PLAYER_SLOT,
      newRace: this.records.race,
      newLap: this.records.lap,
      countsForRecords: this.setup.countsForRecords,
    });
  }
}
