import { GameAudio } from '../audio/GameAudio';
import { type Entrant, PLAYER_ENTRANT, RIVAL_ENTRANTS } from '../garage/appearance';
import { MESSAGES, type Messages } from '../i18n/messages';
import { FreshPresses } from '../input/FreshPresses';
import { InputHub, type MenuCommand } from '../input/InputHub';
import { firstGuess, QualityGovernor } from '../render/quality';
import { RaceView } from '../render/RaceView';
import { buildDrivingLines } from '../sim/ai/drivingLine';
import { PLAYER_SLOT } from '../sim/ai/field';
import { IDLE_INPUT } from '../sim/race';
import { standings } from '../sim/standings';
import { buildTrack } from '../sim/track/buildTrack';
import { peiraoVello } from '../sim/track/peiraoVello';
import { COUNTDOWN_SECONDS, TICK_RATE, TURBO } from '../sim/tuning';
import type { SimEvent } from '../sim/types';
import { speedOf } from '../sim/vehicle';
import type { ProfileStore, Settings } from '../storage/profile';
import { button, icon, ICONS } from '../ui/dom';
import { Hud } from '../ui/Hud';
import { Minimap } from '../ui/Minimap';
import { moveFocus, runCommand } from '../ui/navigate';
import { ControlsScreen } from '../ui/screens/ControlsScreen';
import { MenuScreen } from '../ui/screens/MenuScreen';
import { PauseScreen } from '../ui/screens/PauseScreen';
import { ResultsScreen } from '../ui/screens/ResultsScreen';
import { SettingsScreen } from '../ui/screens/SettingsScreen';
import { TouchPad } from '../ui/TouchPad';
import { RaceSession } from './RaceSession';

type Mode = 'menu' | 'race' | 'paused' | 'results';
type Sheet = 'controls' | 'settings' | null;

const ATTRACT_LAPS = 60;
const ATTRACT_HEAD_START = 7;
const RESULTS_DELAY = 1.6;
const RESULTS_GUARD = 1;
const MAX_FRAME = 0.1;
const MENU_KEYS: Readonly<Record<string, MenuCommand>> = { ArrowUp: 'up', ArrowDown: 'down' };

function entrantsInGrid(): Entrant[] {
  const entrants = [...RIVAL_ENTRANTS];
  entrants.splice(PLAYER_SLOT, 0, PLAYER_ENTRANT);
  return entrants;
}

function newSeed(): number {
  return Math.floor(Math.random() * 0x7fffffff);
}

export class Game {
  private readonly track = buildTrack(peiraoVello);
  private readonly lines = buildDrivingLines(this.track);
  private readonly entrants = entrantsInGrid();
  private readonly view: RaceView;
  private readonly hub = new InputHub();
  private readonly audio = new GameAudio();
  private readonly minimap = new Minimap(this.track, this.entrants, PLAYER_SLOT);
  private readonly hud = new Hud(this.minimap);
  private readonly pad = new TouchPad(this.hub);
  private readonly menu: MenuScreen;
  private readonly settingsScreen: SettingsScreen;
  private readonly controlsScreen: ControlsScreen;
  private readonly pauseScreen: PauseScreen;
  private readonly results: ResultsScreen;
  private readonly pauseButton: HTMLButtonElement;
  private readonly calmQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly governor: QualityGovernor;
  private session: RaceSession;
  private mode: Mode = 'menu';
  private sheet: Sheet = null;
  private lastFrame = 0;
  private finishedFor = 0;
  private resultsFor = 0;
  private readonly presses = new FreshPresses();
  private records = { race: false, lap: false };

  constructor(
    canvas: HTMLCanvasElement,
    private readonly overlay: HTMLElement,
    private readonly store: ProfileStore,
  ) {
    this.view = new RaceView(canvas, this.track, this.entrants);
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    if (coarse) this.hub.use('touch');
    this.governor = new QualityGovernor(firstGuess(coarse, navigator.hardwareConcurrency || 4));
    this.menu = new MenuScreen({
      race: () => this.startRace(),
      openControls: () => this.openSheet('controls'),
      openSettings: () => this.openSheet('settings'),
      chooseDifficulty: (difficulty) => this.changeSettings({ difficulty }),
    });
    this.settingsScreen = new SettingsScreen(
      (settings) => this.changeSettings(settings),
      () => this.openSheet(null),
    );
    this.controlsScreen = new ControlsScreen(() => this.openSheet(null));
    this.pauseScreen = new PauseScreen({
      resume: () => this.resume(),
      restart: () => this.startRace(),
      openControls: () => this.openSheet('controls'),
      openSettings: () => this.openSheet('settings'),
      quit: () => this.openMenu(),
    });
    this.results = new ResultsScreen(this.entrants, {
      again: () => this.startRace(),
      menu: () => this.openMenu(),
    });
    this.pauseButton = button('pause-button', () => this.pause(), icon(ICONS.pause));
    overlay.append(
      this.hud.root,
      this.pad.root,
      this.pauseButton,
      this.menu.root,
      this.pauseScreen.root,
      this.results.root,
      this.settingsScreen.root,
      this.controlsScreen.root,
    );
    this.session = this.attractSession();
    this.applySettings();
    this.listen(canvas);
    this.show('menu');
  }

  private get settings(): Settings {
    return this.store.profile.settings;
  }

  private get messages(): Messages {
    return MESSAGES[this.settings.language];
  }

  private listen(canvas: HTMLCanvasElement): void {
    window.addEventListener('resize', () => this.view.resize(window.innerWidth, window.innerHeight));
    window.addEventListener('blur', () => this.pause());
    document.addEventListener('visibilitychange', () => {
      this.audio.setAway(document.hidden);
      if (document.hidden) this.pause();
    });
    canvas.addEventListener('webglcontextlost', () => this.pause());
    this.hub.onGamepadLost = () => this.pause();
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
      this.pad.show(this.mode === 'race' && device === 'touch');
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
    if (event.repeat && !MENU_KEYS[event.code]) return;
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
    if (this.sheet) this.openSheet(null);
    else if (this.mode === 'race') this.pause();
    else if (this.mode === 'paused') this.resume();
    else if (this.mode === 'results') this.openMenu();
  }

  private activeScreen(): HTMLElement {
    if (this.sheet === 'settings') return this.settingsScreen.root;
    if (this.sheet === 'controls') return this.controlsScreen.root;
    if (this.mode === 'paused') return this.pauseScreen.root;
    return this.mode === 'results' ? this.results.root : this.menu.root;
  }

  private attractSession(): RaceSession {
    const session = new RaceSession(this.track, this.lines, {
      difficulty: 'hard',
      seed: newSeed(),
      withPlayer: false,
      laps: ATTRACT_LAPS,
    });
    session.skip(COUNTDOWN_SECONDS + ATTRACT_HEAD_START);
    return session;
  }

  private show(mode: Mode): void {
    this.mode = mode;
    this.menu.root.hidden = mode !== 'menu' || this.sheet !== null;
    this.pauseScreen.root.hidden = mode !== 'paused' || this.sheet !== null;
    this.results.root.hidden = mode !== 'results' || this.sheet !== null;
    this.settingsScreen.root.hidden = this.sheet !== 'settings';
    this.controlsScreen.root.hidden = this.sheet !== 'controls';
    this.hud.show(mode === 'race' || mode === 'paused');
    this.pauseButton.hidden = mode !== 'race';
    this.pad.show(mode === 'race' && this.hub.touching);
    this.hub.driving = mode === 'race';
    this.overlay.dataset.mode = mode;
    if (mode === 'race') {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    } else if (mode === 'menu' && this.sheet === null) this.menu.start.focus({ preventScroll: true });
    else moveFocus(this.activeScreen(), 0);
    this.activeScreen().scrollTop = 0;
  }

  private openSheet(sheet: Sheet): void {
    const closed = this.sheet;
    this.sheet = sheet;
    this.show(this.mode);
    if (sheet !== null || closed === null) return;
    const screen = this.mode === 'paused' ? this.pauseScreen : this.menu;
    screen[closed].focus({ preventScroll: true });
  }

  private startRace(): void {
    this.sheet = null;
    this.finishedFor = 0;
    this.records = { race: false, lap: false };
    this.session = new RaceSession(this.track, this.lines, {
      difficulty: this.settings.difficulty,
      seed: newSeed(),
      withPlayer: true,
    });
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
    this.sheet = null;
    this.finishedFor = 0;
    this.session = this.attractSession();
    this.view.resetEffects();
    this.view.showCountdown(0, true);
    this.view.rig.cut();
    this.applySettings();
    this.show('menu');
  }

  private pause(): void {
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
  }

  private applySettings(): void {
    const { settings, messages } = this;
    const calm = settings.motion === 'on' || (settings.motion === 'auto' && this.calmQuery.matches);
    this.view.rig.settings = { mode: settings.camera, calm };
    this.view.setQuality(settings.quality === 'auto' ? this.governor.level : settings.quality);
    this.view.resize(window.innerWidth, window.innerHeight);
    this.audio.setLevel(settings.volume, settings.muted);
    document.documentElement.lang = settings.language;
    this.overlay.dataset.calm = String(calm);
    this.hud.translate(messages);
    this.pad.translate(messages);
    this.pauseButton.setAttribute('aria-label', messages.pause);
    this.menu.update(messages, settings.difficulty, this.store.profile.records[settings.difficulty]);
    this.settingsScreen.update(messages, settings);
    this.controlsScreen.update(messages);
    this.pauseScreen.update(messages);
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
    this.watchQuality(elapsed);
    const dt = Math.min(elapsed, MAX_FRAME);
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
    this.audio.update(state, PLAYER_SLOT, input, this.mode === 'race' || this.mode === 'results', car.heading);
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
    if (this.settings.quality !== 'auto' || document.hidden) return;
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
    this.records = this.store.addResult(this.session.options.difficulty, car.finishedAt, car.bestLap);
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
    if (state.tick % (TICK_RATE / 20) === 0 || state.phase === 'countdown') this.minimap.draw(state.cars);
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
    });
  }
}
