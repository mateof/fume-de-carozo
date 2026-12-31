import { USUAL_CONDITIONS } from '../../src/atmosphere/choices';
import { RaceSession } from '../../src/game/RaceSession';
import { PLAYER_ENTRANT } from '../../src/garage/appearance';
import { gridWith, vehiclesOf } from '../../src/garage/grid';
import { RaceView } from '../../src/render/RaceView';
import { buildRoutes, paceRoutes, type Routes } from '../../src/sim/ai/drivingLine';
import { handlingOf } from '../../src/sim/handling';
import { buildTrack } from '../../src/sim/track/buildTrack';
import { TRACKS } from '../../src/sim/track/catalog';
import { inspectTrack, paceReport } from '../../src/sim/track/inspectTrack';
import { pointAt } from '../../src/sim/track/locate';
import { type Track, TRACK_IDS } from '../../src/sim/track/types';
import { DT } from '../../src/sim/tuning';
import { createTrackMap } from '../../src/ui/trackMap';

const MAP_WIDTH = 1200;
const PROFILE = { width: 1200, height: 240 };
const SCENE = { width: 1200, height: 675 };
const LABEL_EVERY = 100;
const SHARPEST = 1 / 15;
const LOOK_BACK = 24;
const LOOK_HEIGHT = 22;
const KMH = 3.6;

const HAZARD_COLORS = { ramps: '#ffc928', oils: '#b48cff', puddles: '#5ab4e6', obstacles: '#ff5a5a', crates: '#ff9d3c' } as const;

interface Course {
  track: Track;
  routes: Routes;
}

function find<T extends Element>(selector: string, kind: new () => T): T {
  const found = document.querySelector(selector);
  if (!(found instanceof kind)) throw new Error(`The tracks page has no ${selector}`);
  return found;
}

function contextOf(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext('2d');
  if (!context) throw new Error('The browser cannot draw the track');
  return context;
}

function colorOf(share: number): string {
  return `hsl(${Math.round(share * 130)} 85% 55%)`;
}

function drawMap({ track, routes }: Course): void {
  const map = createTrackMap(track, MAP_WIDTH, find('#map', HTMLCanvasElement));
  const context = contextOf(map.canvas);
  const { definition, main, shortcut } = track;
  const handling = handlingOf('lura', 'clear');
  const { points } = paceRoutes(routes, handling).main;
  context.lineWidth = 3;
  points.forEach((point, index) => {
    const next = points[(index + 1) % points.length];
    context.strokeStyle = colorOf(Math.min(point.speed / handling.topSpeed, 1));
    context.beginPath();
    context.moveTo(...map.at(point.x, point.z));
    context.lineTo(...map.at(next.x, next.z));
    context.stroke();
  });
  const spotOf = (road: string, distance: number, lateral: number): [number, number] => {
    const { x, z } = pointAt(road === 'main' ? main : shortcut, distance, lateral);
    return map.at(x, z);
  };
  for (const [name, color] of Object.entries(HAZARD_COLORS) as [keyof typeof HAZARD_COLORS, string][]) {
    context.fillStyle = color;
    for (const item of definition[name]) {
      const [x, y] = spotOf(item.road, item.distance, 'lateral' in item ? item.lateral : item.toLateral);
      context.fillRect(x - 3, y - 3, 6, 6);
    }
  }
  context.fillStyle = '#eef3e6';
  context.font = '12px system-ui';
  const turned = main.samples.reduce((sum, { curvature }) => sum + curvature, 0);
  for (let distance = 0; distance < main.length; distance += LABEL_EVERY) {
    const [x, y] = spotOf('main', distance, Math.sign(turned) * 16);
    context.fillText(String(distance), x - 10, y + 4);
  }
}

function drawProfile({ track, routes }: Course): void {
  const canvas = find('#profile', HTMLCanvasElement);
  const { width, height } = Object.assign(canvas, PROFILE);
  const context = contextOf(canvas);
  const { definition, main } = track;
  const handling = handlingOf('lura', 'clear');
  const { points } = paceRoutes(routes, handling).main;
  const across = (distance: number): number => (distance / main.length) * width;
  context.font = '12px system-ui';
  context.fillStyle = 'rgb(154 106 64 / 0.4)';
  for (const { road, from, to } of definition.patches) {
    if (road === 'main') context.fillRect(across(from), 0, across(to - from), height);
  }
  context.fillStyle = 'rgb(169 196 196 / 0.7)';
  for (let distance = 0; distance < main.length; distance += LABEL_EVERY) {
    context.fillRect(across(distance), 0, 1, height);
    context.fillText(String(distance), across(distance) + 3, height - 4);
  }
  const trace = (values: number[], color: string): void => {
    context.strokeStyle = color;
    context.lineWidth = 2;
    context.beginPath();
    values.forEach((value, index) => context.lineTo((index / values.length) * width, value));
    context.stroke();
  };
  trace(main.samples.map(({ curvature }) => height / 2 - (curvature / SHARPEST) * (height / 2)), '#5ab4e6');
  trace(points.map(({ speed }) => height - 20 - Math.min(speed / handling.topSpeed, 1) * (height - 40)), '#ffc928');
}

function describe({ track }: Course): void {
  const { belowTop, slowest } = paceReport(track);
  const { main, shortcut, definition } = track;
  find('#summary', HTMLOutputElement).value = [
    `${Math.round(main.length)} m`,
    `atallo de ${Math.round(shortcut.length)} m en vez de ${definition.shortcut.joinsAt - definition.shortcut.leavesAt}`,
    `${Math.round(belowTop * 100)} % da trazada sen ir a tope`,
    `o máis lento, ${Math.round(slowest * KMH)} km/h`,
  ].join(' · ');
  const faults = inspectTrack(definition).map((fault) => Object.assign(document.createElement('li'), { textContent: fault }));
  find('#faults', HTMLUListElement).replaceChildren(...faults);
}

function sessionOn({ track, routes }: Course): RaceSession {
  const { weather } = USUAL_CONDITIONS[track.definition.id];
  const vehicles = vehiclesOf(gridWith(PLAYER_ENTRANT));
  return new RaceSession(track, routes, { difficulty: 'normal', seed: 5, withPlayer: false, vehicles, weather, windSeed: 7 });
}

function start(): void {
  const form = find('#controls', HTMLFormElement);
  const choice = find('[name=track]', HTMLSelectElement);
  const distance = find('[name=distance]', HTMLInputElement);
  const onShortcut = find('[name=shortcut]', HTMLInputElement);
  choice.append(...TRACK_IDS.map((id) => new Option(id, id)));
  const courseOf = (id: string): Course => {
    const track = buildTrack(TRACKS[TRACK_IDS.find((known) => known === id) ?? 'peirao-vello']);
    return { track, routes: buildRoutes(track) };
  };
  let course = courseOf(location.hash.slice(1));
  choice.value = course.track.definition.id;
  const view = new RaceView(find('#scene', HTMLCanvasElement), course.track, gridWith(PLAYER_ENTRANT));
  view.setQuality('high');
  view.resize(SCENE.width, SCENE.height);
  let session = sessionOn(course);

  const show = (): void => {
    drawMap(course);
    drawProfile(course);
    describe(course);
    session = sessionOn(course);
    view.setHour(USUAL_CONDITIONS[course.track.definition.id].hour);
    distance.max = String(Math.round(course.track.main.length));
  };
  choice.addEventListener('change', () => {
    location.hash = choice.value;
    course = courseOf(choice.value);
    for (const _ of view.prepareTrack(course.track));
    show();
  });
  form.addEventListener('submit', (event) => event.preventDefault());

  const frame = (): void => {
    const { main, shortcut } = course.track;
    const road = onShortcut.checked ? shortcut : main;
    const from = Math.min(Number(distance.value), road.length);
    const at = pointAt(road, from, 0);
    session.advance(DT, { throttle: 0, brake: 0, steer: 0, drift: false, turbo: false, rescue: false });
    view.update(session.poses(), session.state, session.inputs, session.obstacleTime, DT);
    const { camera, focus, subject } = view.rig;
    camera.position.set(at.x - at.tx * LOOK_BACK, at.y + LOOK_HEIGHT, at.z - at.tz * LOOK_BACK);
    camera.lookAt(at.x + at.tx * 8, at.y, at.z + at.tz * 8);
    focus.set(at.x, at.y, at.z);
    subject.copy(focus);
    find('#place', HTMLOutputElement).value = `${Math.round(from)} m: x ${at.x.toFixed(0)}, z ${at.z.toFixed(0)}, y ${at.y.toFixed(1)}`;
    view.render();
    requestAnimationFrame(frame);
  };
  show();
  requestAnimationFrame(frame);
}

start();
document.body.dataset.ready = 'true';
