import { Vector3 } from 'three';
import { RaceSession } from '../../src/game/RaceSession';
import { PLAYER_ENTRANT } from '../../src/garage/appearance';
import { gridWith, vehiclesOf } from '../../src/garage/grid';
import { FONT_FAMILY, loadFont } from '../../src/lettering/loadFont';
import { RaceView } from '../../src/render/RaceView';
import { buildRoutes } from '../../src/sim/ai/drivingLine';
import { PLAYER_SLOT } from '../../src/sim/ai/field';
import { IDLE_INPUT } from '../../src/sim/race';
import { buildTrack } from '../../src/sim/track/buildTrack';
import { peiraoVello } from '../../src/sim/track/peiraoVello';
import { DT } from '../../src/sim/tuning';
import type { VehicleId } from '../../src/sim/vehicles';
import { drawIcon } from './icon';

const WIDTH = 600;
const HEIGHT = 800;
const SCENE_FROM = 690;
const MAX_TICKS = 60 * 60;
const POSED_RIVALS: { vehicle: VehicleId; ahead: number; aside: number; lean: number }[] = [
  { vehicle: 'furgoneta', ahead: -1.5, aside: 5.2, lean: 0.12 },
  { vehicle: 'pota', ahead: 4.6, aside: 2.6, lean: -0.1 },
  { vehicle: 'tractor', ahead: -7.5, aside: 2.4, lean: 0.1 },
];

function drawTitle(context: CanvasRenderingContext2D): void {
  const shade = context.createLinearGradient(0, 0, 0, 330);
  shade.addColorStop(0, 'rgba(4, 16, 20, 0.92)');
  shade.addColorStop(0.65, 'rgba(4, 16, 20, 0.6)');
  shade.addColorStop(1, 'rgba(4, 16, 20, 0)');
  context.fillStyle = shade;
  context.fillRect(0, 0, WIDTH, 330);
  context.font = `119px ${FONT_FAMILY}`;
  context.fillStyle = '#ffc928';
  context.fillText('FUME DE', 26, 128);
  context.fillText('CAROZO', 26, 240);
  const colors = ['#ffc928', '#ffc928', '#ffc928', '#ffc928', '#ffc928', '#ffae2c', '#ff8a33', '#ff6a2b', '#b8705a', '#7d8f90', '#566c70', '#3d5358', '#2a4046'];
  context.transform(1, 0, -0.16, 1, 45, 0);
  colors.forEach((color, column) => {
    context.fillStyle = color;
    for (const row of [0, 1]) {
      context.beginPath();
      context.roundRect(36 + column * 31, 262 + row * 28, 27, 24, 9);
      context.fill();
    }
  });
  context.resetTransform();
}

async function drawCover(): Promise<void> {
  const cover = document.querySelector<HTMLCanvasElement>('#cover');
  const save = document.querySelector<HTMLAnchorElement>('#save');
  const context = cover?.getContext('2d');
  if (!cover || !save || !context) throw new Error('The cover page is incomplete');
  await loadFont();
  const track = buildTrack(peiraoVello);
  const entrants = gridWith(PLAYER_ENTRANT);
  const scene = document.createElement('canvas');
  const view = new RaceView(scene, track, entrants);
  view.setQuality('high');
  view.resize(WIDTH, HEIGHT);
  const session = new RaceSession(track, buildRoutes(track), {
    difficulty: 'hard',
    seed: 2,
    withPlayer: false,
    vehicles: vehiclesOf(entrants),
  });
  const { cars } = session.state;
  for (let tick = 0; tick < MAX_TICKS; tick++) {
    const events = session.advance(DT * 1.0001, IDLE_INPUT);
    view.handleEvents(events, session.state);
    view.update(session.poses(), session.state, session.inputs, session.obstacleTime, DT);
    const player = cars[PLAYER_SLOT];
    if (player.progress > SCENE_FROM && player.drift.charge > 0.8) break;
  }
  const poses = session.poses();
  const lead = poses[PLAYER_SLOT];
  const [cos, sin] = [Math.cos(lead.heading), Math.sin(lead.heading)];
  for (const { vehicle, ahead, aside, lean } of POSED_RIVALS) {
    const slot = entrants.findIndex((entrant) => entrant.car.vehicle === vehicle);
    poses[slot] = {
      ...lead,
      x: lead.x + cos * ahead - sin * aside,
      z: lead.z + sin * ahead + cos * aside,
      heading: lead.heading + lean,
    };
  }
  view.update(poses, session.state, session.inputs, session.obstacleTime, 0);
  const car = view.fleet.visuals[PLAYER_SLOT];
  const { camera, focus } = view.rig;
  const ahead = new Vector3(Math.cos(car.heading), 0, Math.sin(car.heading));
  const aside = new Vector3(-ahead.z, 0, ahead.x);
  const at = new Vector3(car.x, car.y, car.z);
  focus.copy(at).addScaledVector(ahead, 1.5).addScaledVector(aside, 2.2);
  camera.fov = 46;
  camera.position.copy(at).addScaledVector(ahead, 11).addScaledVector(aside, -8.5).setY(car.y + 13.5);
  focus.y += 4.4;
  camera.lookAt(focus);
  camera.updateProjectionMatrix();
  view.render();
  context.drawImage(scene, 0, 0, WIDTH, HEIGHT);
  drawTitle(context);
  save.href = cover.toDataURL('image/png');
  document.body.dataset.ready = 'true';
}

drawIcon();
void drawCover();
