import { type Entrant, PLAYER_ENTRANT, RIVAL_ENTRANTS } from '../../src/garage/appearance';
import { type CarPose, poseOf } from '../../src/render/cars/pose';
import { RaceView } from '../../src/render/RaceView';
import { createRace, IDLE_INPUT } from '../../src/sim/race';
import { buildTrack } from '../../src/sim/track/buildTrack';
import { placeOnRoad, pointAt } from '../../src/sim/track/locate';
import { peiraoVello } from '../../src/sim/track/peiraoVello';
import { CAR, DT } from '../../src/sim/tuning';
import type { CarInput } from '../../src/sim/types';
import { VEHICLES, type VehicleId } from '../../src/sim/vehicles';

const TILT = 0.88;
const FIELD_OF_VIEW = 40;
const VEHICLE_LENGTH = (CAR.circleOffset + CAR.circleRadius) * 2;
const SPOTS = [620, 640, 660, 700, 720, 740, 860, 880, 920, 940, 1020, 1040];
const COLUMNS = 4;
const ACTIONS = ['drive', 'stop', 'turbo', 'brake', 'drift', 'jump', 'crash', 'sink'] as const;
type Action = (typeof ACTIONS)[number];

interface Cell {
  width: number;
  height: number;
  pixels: number;
  raise: number;
}

const SMALL: Cell = { width: 100, height: 100, pixels: 55, raise: 0.4 };
const CLOSE: Cell = { width: 340, height: 300, pixels: 230, raise: 0.6 };

const looks = [PLAYER_ENTRANT, ...RIVAL_ENTRANTS];
const lookOf = (vehicle: VehicleId, index: number): Entrant =>
  looks.find(({ car }) => car.vehicle === vehicle) ?? looks[index % looks.length];
const colorful = VEHICLES.map((vehicle, index): Entrant => {
  const look = lookOf(vehicle, index);
  return { ...look, car: { ...look.car, vehicle } };
});
const uniform = VEHICLES.map((vehicle): Entrant => {
  const { car, driver } = RIVAL_ENTRANTS[2];
  return { driver, car: { ...car, vehicle, number: 8, stripe: 'none' } };
});

function find<T extends Element>(selector: string, kind: new () => T): T {
  const found = document.querySelector(selector);
  if (!(found instanceof kind)) throw new Error(`The vehicles page has no ${selector}`);
  return found;
}

function contextOf(canvas: HTMLCanvasElement, width: number, height: number): CanvasRenderingContext2D {
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('The browser cannot draw the sheet');
  return context;
}

class Showroom {
  readonly canvas = document.createElement('canvas');
  readonly view: RaceView;
  private readonly track = buildTrack(peiraoVello);
  private readonly race = createRace(this.track, { seed: 1, cars: VEHICLES.length, vehicles: VEHICLES });
  private readonly spots = SPOTS.map((distance) => pointAt(this.track.main, distance, 0));
  private inputs: CarInput[] = [];
  private poses: CarPose[] = [];
  private time = 0;

  constructor() {
    this.view = new RaceView(this.canvas, this.track, colorful);
    this.view.setQuality('high');
    this.race.phase = 'racing';
  }

  act(action: Action, turn: number, dt: number): void {
    this.time += dt;
    const jump = Math.max(0, Math.sin(this.time * 2.4)) * 1.6;
    const crash = action === 'crash' && Math.floor(this.time / 1.5) !== Math.floor((this.time - dt) / 1.5);
    const speed = action === 'stop' || action === 'sink' ? 0 : 34;
    this.race.cars.forEach((car, index) => {
      const spot = this.spots[index];
      car.heading = Math.atan2(spot.tz, spot.tx) + turn;
      Object.assign(car, { x: spot.x, y: spot.y, z: spot.z, place: placeOnRoad(this.track.main, spot.x, spot.z, null) });
      car.vx = Math.cos(car.heading) * speed;
      car.vz = Math.sin(car.heading) * speed;
      car.turboActive = action === 'turbo';
      car.drift.direction = action === 'drift' ? 1 : 0;
      car.drift.angle = action === 'drift' ? 0.5 : 0;
      car.airborne = action === 'jump' && jump > 0.05;
      if (action === 'jump') car.y += jump;
      car.sinkTime = action === 'sink' ? 0.5 : 0;
      if (action === 'sink') car.y = -1.3;
      if (crash) this.view.fleet.shakeHead(index);
    });
    const input = { ...IDLE_INPUT, throttle: speed > 0 ? 1 : 0, brake: action === 'brake' ? 1 : 0 };
    this.inputs = this.race.cars.map(() => input);
    this.poses = this.race.cars.map(poseOf);
    this.view.update(this.poses, this.race, this.inputs, 0, dt);
  }

  draw(index: number, cell: Cell, target: CanvasRenderingContext2D, x: number, y: number): void {
    const { camera, focus } = this.view.rig;
    const spot = this.spots[index];
    const road = Math.atan2(spot.tz, spot.tx);
    this.view.resize(cell.width, cell.height);
    const distance = (cell.height * VEHICLE_LENGTH) / (2 * Math.tan((FIELD_OF_VIEW * Math.PI) / 360) * cell.pixels);
    const height = this.poses[index].y < 0 ? -0.6 : spot.y;
    focus.set(spot.x, height + cell.raise, spot.z);
    camera.clearViewOffset();
    camera.fov = FIELD_OF_VIEW;
    camera.position.set(
      focus.x - Math.cos(road) * Math.cos(TILT) * distance,
      focus.y + Math.sin(TILT) * distance,
      focus.z - Math.sin(road) * Math.cos(TILT) * distance,
    );
    camera.lookAt(focus);
    camera.updateProjectionMatrix();
    this.view.render();
    target.drawImage(this.canvas, x, y, cell.width, cell.height);
  }
}

function drawSmallSheet(showroom: Showroom): void {
  const { width, height } = SMALL;
  const rows = [
    { entrants: colorful, turn: 0, filter: 'none' },
    { entrants: colorful, turn: -Math.PI / 2, filter: 'none' },
    { entrants: uniform, turn: 0, filter: 'grayscale(1)' },
    { entrants: uniform, turn: -Math.PI / 2, filter: 'grayscale(1)' },
  ];
  const target = contextOf(find('#small', HTMLCanvasElement), width * VEHICLES.length, height * rows.length);
  rows.forEach(({ entrants, turn, filter }, row) => {
    showroom.view.changeEntrants(entrants);
    for (let i = 0; i < 20; i++) showroom.act('stop', turn, DT);
    target.filter = filter;
    VEHICLES.forEach((_, index) => showroom.draw(index, SMALL, target, index * width, row * height));
  });
  showroom.view.changeEntrants(colorful);
}

function showClose(showroom: Showroom): void {
  const { width, height } = CLOSE;
  const rows = Math.ceil(VEHICLES.length / COLUMNS);
  const target = contextOf(find('#close', HTMLCanvasElement), width * COLUMNS, height * rows);
  target.font = '16px system-ui';
  const form = find('#controls', HTMLFormElement);
  let next = 0;
  let turn = 0.6;
  let before = performance.now();
  const frame = (now: number): void => {
    const dt = Math.min((now - before) / 1000, 0.05);
    before = now;
    const fields = new FormData(form);
    const action = ACTIONS.find((name) => name === fields.get('action')) ?? 'stop';
    if (fields.has('spin')) turn += dt * 0.7;
    showroom.view.rig.settings = { mode: 'follow', calm: fields.has('calm') };
    showroom.act(action, turn, dt);
    for (let i = 0; i < 3; i++) {
      const x = (next % COLUMNS) * width;
      const y = Math.floor(next / COLUMNS) * height;
      showroom.draw(next, CLOSE, target, x, y);
      target.fillStyle = '#eef3e6';
      target.fillText(VEHICLES[next], x + 12, y + 24);
      next = (next + 1) % VEHICLES.length;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

const showroom = new Showroom();
drawSmallSheet(showroom);
showClose(showroom);
document.body.dataset.ready = 'true';
