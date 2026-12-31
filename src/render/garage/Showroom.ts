import {
  Color,
  HemisphereLight,
  Mesh,
  OrthographicCamera,
  PerspectiveCamera,
  Scene,
  SpotLight,
  SRGBColorSpace,
  type Texture,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import type { Entrant } from '../../garage/appearance';
import { createRace, IDLE_INPUT } from '../../sim/race';
import type { Track } from '../../sim/track/types';
import type { RaceState } from '../../sim/types';
import { CarFleet } from '../cars/CarFleet';
import type { CarPose } from '../cars/pose';
import { PALETTE } from '../core/palette';
import { createPaintMaterial, createSolidMaterial } from '../core/solidMaterial';
import { threshingFloor } from './threshingFloor';

export interface Frame {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const PORTRAIT_SIZE = 160;

const FIELD_OF_VIEW = 28;
const TILT = 0.5;
const MODEL_RADIUS = 2.75;
const MODEL_MIDDLE = 0.85;
const TURN_RATE = 0.55;
const FIRST_TURN = 0.35;
const PORTRAIT_REACH = 2.55;
const UPRIGHT = 0;

export class Showroom {
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 1, 120);
  private readonly above = new OrthographicCamera(-PORTRAIT_REACH, PORTRAIT_REACH, PORTRAIT_REACH, -PORTRAIT_REACH, 1, 30);
  private readonly paint = createPaintMaterial();
  private readonly floor = new Mesh(threshingFloor(), createSolidMaterial());
  private readonly sky = new HemisphereLight(0xb9d6de, 0x2a3a3a, 0.9);
  private readonly lamp = new SpotLight(0xfff0d8, 330, 40, 0.44, 0.75, 1.7);
  private readonly backdrop = new Color(PALETTE.ink);
  private readonly target = new WebGLRenderTarget(PORTRAIT_SIZE, PORTRAIT_SIZE, { samples: 4, colorSpace: SRGBColorSpace });
  private fleet: CarFleet | null = null;
  private race: RaceState | null = null;
  private shown = '';
  private turn = FIRST_TURN;

  constructor(private readonly track: Track) {
    this.floor.receiveShadow = true;
    this.lamp.position.set(3.5, 13, 4);
    this.lamp.castShadow = true;
    this.lamp.shadow.mapSize.set(1024, 1024);
    this.lamp.shadow.bias = -0.0008;
    this.lamp.shadow.normalBias = 0.04;
    this.above.position.set(0, 20, 0);
    this.above.up.set(1, 0, 0);
    this.above.lookAt(0, 0, 0);
    this.scene.add(this.floor, this.sky, this.lamp, this.lamp.target);
  }

  set reflections(texture: Texture) {
    this.paint.envMap = texture;
  }

  show(entrant: Entrant): void {
    const wanted = JSON.stringify([entrant.car, { ...entrant.driver, name: '' }]);
    if (wanted === this.shown) return;
    this.shown = wanted;
    const fleet = new CarFleet(this.track, [entrant], this.paint);
    this.clear();
    this.fleet = fleet;
    this.fleet.setHeadlights(0);
    this.race = createRace(this.track, { seed: 1, cars: 1, vehicles: [entrant.car.vehicle] });
    this.scene.add(this.fleet.group);
  }

  private clear(): void {
    if (!this.fleet) return;
    this.scene.remove(this.fleet.group);
    this.fleet.dispose();
    this.fleet = null;
  }

  private pose(heading: number, dt: number, calm: boolean): void {
    if (!this.fleet || !this.race) return;
    const [car] = this.race.cars;
    const pose: CarPose = { x: 0, y: car.y, z: 0, vx: 0, vy: 0, vz: 0, heading };
    this.fleet.group.position.y = -car.y;
    this.fleet.update([pose], this.race, [IDLE_INPUT], dt, calm);
  }

  update(dt: number, calm: boolean): void {
    if (!calm) this.turn += dt * TURN_RATE;
    this.pose(calm ? FIRST_TURN : this.turn, dt, calm);
  }

  render(renderer: WebGLRenderer, width: number, height: number, frame: Frame): void {
    const { camera } = this;
    const pixels = Math.max(1, Math.min(frame.width, frame.height * 1.25));
    const distance = (MODEL_RADIUS * height) / (Math.tan((FIELD_OF_VIEW * Math.PI) / 360) * pixels);
    camera.aspect = width / height;
    camera.position.set(-Math.cos(TILT) * distance, MODEL_MIDDLE + Math.sin(TILT) * distance, 0);
    camera.far = distance + 60;
    camera.lookAt(0, MODEL_MIDDLE, 0);
    const middle = { x: frame.x + frame.width / 2, y: frame.y + frame.height / 2 };
    camera.setViewOffset(width, height, width / 2 - middle.x, height / 2 - middle.y, width, height);
    camera.updateProjectionMatrix();
    this.scene.background = this.backdrop;
    this.floor.visible = true;
    renderer.toneMappingExposure = 1;
    renderer.render(this.scene, camera);
  }

  portrait(renderer: WebGLRenderer, entrant: Entrant, canvas: HTMLCanvasElement): void {
    const context = canvas.getContext('2d');
    if (!context) return;
    const model = new CarFleet(this.track, [entrant], this.paint);
    model.setHeadlights(0);
    const { fleet, race } = this;
    if (fleet) fleet.group.visible = false;
    this.fleet = model;
    this.race = createRace(this.track, { seed: 1, cars: 1, vehicles: [entrant.car.vehicle] });
    this.scene.add(model.group);
    this.pose(UPRIGHT, 0, true);
    this.floor.visible = false;
    this.scene.background = null;
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(0, 0);
    renderer.clear();
    renderer.render(this.scene, this.above);
    const pixels = new Uint8Array(PORTRAIT_SIZE * PORTRAIT_SIZE * 4);
    renderer.readRenderTargetPixels(this.target, 0, 0, PORTRAIT_SIZE, PORTRAIT_SIZE, pixels);
    renderer.setRenderTarget(null);
    renderer.setClearColor(0, 1);
    this.clear();
    this.fleet = fleet;
    this.race = race;
    if (fleet) fleet.group.visible = true;
    drawUpsideDown(context, pixels);
  }
}

function drawUpsideDown(context: CanvasRenderingContext2D, pixels: Uint8Array): void {
  const image = context.createImageData(PORTRAIT_SIZE, PORTRAIT_SIZE);
  const row = PORTRAIT_SIZE * 4;
  for (let y = 0; y < PORTRAIT_SIZE; y++) {
    image.data.set(pixels.subarray(y * row, (y + 1) * row), (PORTRAIT_SIZE - 1 - y) * row);
  }
  context.putImageData(image, 0, 0);
}
