import { gustArrow } from '../../src/atmosphere/gusts';
import { HOURS, type HourId } from '../../src/atmosphere/hours';
import { GameAudio } from '../../src/audio/GameAudio';
import { RaceSession } from '../../src/game/RaceSession';
import { PLAYER_ENTRANT } from '../../src/garage/appearance';
import { gridWith, vehiclesOf } from '../../src/garage/grid';
import { RaceView } from '../../src/render/RaceView';
import { buildDrivingLines } from '../../src/sim/ai/drivingLine';
import { PLAYER_SLOT } from '../../src/sim/ai/field';
import { IDLE_INPUT } from '../../src/sim/race';
import { buildTrack } from '../../src/sim/track/buildTrack';
import { peiraoVello } from '../../src/sim/track/peiraoVello';
import { COUNTDOWN_SECONDS, DT } from '../../src/sim/tuning';
import type { SimEvent } from '../../src/sim/types';
import { WEATHERS, type WeatherId } from '../../src/sim/weather';

const SHEET_CELL = { width: 480, height: 300 };
const LIVE = { width: 1200, height: 675 };
const WARM_UP = 11;
const SETTLING_FRAMES = 30;
const LAPS = 3;

const track = buildTrack(peiraoVello);
const routes = buildDrivingLines(track);
const entrants = gridWith(PLAYER_ENTRANT);

function find<T extends Element>(selector: string, kind: new () => T): T {
  const found = document.querySelector(selector);
  if (!(found instanceof kind)) throw new Error(`The weather page has no ${selector}`);
  return found;
}

function raceIn(weather: WeatherId): RaceSession {
  const session = new RaceSession(track, routes, {
    difficulty: 'normal',
    seed: 5,
    withPlayer: false,
    laps: LAPS,
    vehicles: vehiclesOf(entrants),
    weather,
    windSeed: 7,
  });
  session.skip(COUNTDOWN_SECONDS + WARM_UP);
  return session;
}

function advance(view: RaceView, session: RaceSession, dt: number): SimEvent[] {
  const { state } = session;
  const events = session.advance(dt, IDLE_INPUT);
  view.handleEvents(events, state);
  view.update(session.poses(), state, session.inputs, session.obstacleTime, dt);
  const car = state.cars[PLAYER_SLOT];
  view.rig.followCar(view.fleet.visuals[PLAYER_SLOT], car.turboActive || car.boostTime > 0, dt);
  return events;
}

function createView(canvas: HTMLCanvasElement): RaceView {
  const view = new RaceView(canvas, track, entrants);
  view.setQuality('high');
  return view;
}

function drawSheet(): void {
  const { width, height } = SHEET_CELL;
  const target = find('#sheet', HTMLCanvasElement);
  target.width = width * HOURS.length;
  target.height = height * WEATHERS.length;
  const context = target.getContext('2d');
  if (!context) throw new Error('The browser cannot draw the sheet');
  const canvas = document.createElement('canvas');
  const view = createView(canvas);
  view.resize(width, height);
  context.font = '18px system-ui';
  context.shadowColor = '#06151a';
  context.shadowBlur = 6;
  WEATHERS.forEach((weather, row) => {
    const session = raceIn(weather);
    view.rig.cut();
    HOURS.forEach((hour, column) => {
      view.setHour(hour);
      for (let i = 0; i < SETTLING_FRAMES; i++) advance(view, session, DT);
      view.render();
      context.drawImage(canvas, column * width, row * height, width, height);
      context.fillStyle = '#eef3e6';
      context.fillText(`${weather} · ${hour}`, column * width + 12, row * height + 26);
    });
  });
}

function fill(select: HTMLSelectElement, options: readonly string[]): void {
  select.append(...options.map((option) => new Option(option, option)));
}

function showLive(): void {
  const form = find('#controls', HTMLFormElement);
  const gust = find('#gust', HTMLOutputElement);
  fill(find('[name=weather]', HTMLSelectElement), WEATHERS);
  fill(find('[name=hour]', HTMLSelectElement), HOURS);
  const view = createView(find('#live', HTMLCanvasElement));
  view.resize(LIVE.width, LIVE.height);
  const audio = new GameAudio();
  let session = raceIn('clear');
  let before = performance.now();
  const readForm = (): { weather: WeatherId; hour: HourId } => {
    const fields = new FormData(form);
    view.rig.settings = { mode: 'follow', calm: fields.has('calm') };
    return {
      weather: WEATHERS.find((name) => name === fields.get('weather')) ?? 'clear',
      hour: HOURS.find((name) => name === fields.get('hour')) ?? 'night',
    };
  };
  form.addEventListener('change', () => {
    const { weather, hour } = readForm();
    view.setHour(hour);
    if (weather !== session.state.conditions.weather) {
      session = raceIn(weather);
      view.rig.cut();
    }
    const muted = !new FormData(form).has('sound');
    if (!muted) audio.unlock();
    audio.setLevel(0.7, muted);
  });
  const frame = (now: number): void => {
    const dt = Math.min((now - before) / 1000, 0.05);
    before = now;
    if (session.state.phase === 'finished') session = raceIn(session.state.conditions.weather);
    const events = advance(view, session, dt);
    const { state } = session;
    const car = state.cars[PLAYER_SLOT];
    audio.update(track, state, PLAYER_SLOT, session.inputs[PLAYER_SLOT] ?? IDLE_INPUT, true, car.heading);
    audio.handle(events, PLAYER_SLOT);
    view.render();
    const arrow = gustArrow(state, PLAYER_SLOT);
    gust.value = arrow ? `refacho ${Math.round((arrow.angle * 180) / Math.PI)}°, forza ${arrow.strength.toFixed(2)}` : '';
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

drawSheet();
showLive();
document.body.dataset.ready = 'true';
