import {
  AmbientLight,
  BoxGeometry,
  type Color,
  DirectionalLight,
  FogExp2,
  HalfFloatType,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  PMREMGenerator,
  Scene,
  Vector2,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { HourId } from '../atmosphere/hours';
import { flashAt } from '../atmosphere/lightning';
import type { Entrant } from '../garage/appearance';
import { isInPuddle } from '../sim/puddles';
import type { Track, TrackId } from '../sim/track/types';
import { DT } from '../sim/tuning';
import type { CarInput, RaceConditions, RaceState, SimEvent } from '../sim/types';
import { WEATHER_SPECS } from '../sim/weather';
import { type Atmosphere, atmosphereOf, lampsAt } from './atmosphere/looks';
import { createSurfaceUniforms } from './atmosphere/surface';
import { WeatherStage } from './atmosphere/WeatherStage';
import { CameraRig } from './CameraRig';
import { CarFleet } from './cars/CarFleet';
import type { CarPose } from './cars/pose';
import { linearColor, PALETTE } from './core/palette';
import { createPaintMaterial, createSolidMaterial, createSolidUniforms } from './core/solidMaterial';
import { createNoiseTexture, createPuffTexture } from './core/textures';
import { RaceEffects } from './effects/RaceEffects';
import { type Frame, Showroom } from './garage/Showroom';
import { QUALITY_PRESETS, type QualityLevel } from './quality';
import { type SharedLooks, World } from './world/World';

const SHADOW_REACH = 44;
const SPLASH_EVERY = 0.14;
const SPOT_HEIGHT = 2.6;
const FLASH_COLOR = linearColor(0xb8cbe6, 0.55);

export interface RenderStats {
  calls: number;
  triangles: number;
}

export class RaceView {
  readonly rig = new CameraRig();
  fleet: CarFleet;
  readonly showroom: Showroom;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly moonlight = new DirectionalLight();
  private readonly skylight = new HemisphereLight();
  private readonly fill = new AmbientLight(0x35545c);
  private readonly fog = new FogExp2(0);
  private readonly surface = createSurfaceUniforms();
  private readonly sceneryLook = createSolidUniforms();
  private readonly markLook = createSolidUniforms();
  private readonly lampLook = createSolidUniforms();
  private readonly paintLook = createSolidUniforms();
  private readonly composer: EffectComposer;
  private readonly bloom: UnrealBloomPass;
  private readonly effects: RaceEffects;
  private readonly weather = new WeatherStage();
  private readonly looks: SharedLooks;
  private world: World;
  private readonly paint = createPaintMaterial(this.paintLook);
  private quality: QualityLevel = 'high';
  private width = 1;
  private height = 1;
  private time = 0;
  private hour: HourId = 'night';
  private atmosphere: Atmosphere = atmosphereOf('night', 'drizzle');
  private applied = '';
  private readonly splashWait: number[];

  constructor(
    canvas: HTMLCanvasElement,
    track: Track,
    entrants: Entrant[],
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.info.autoReset = false;

    this.scene.fog = this.fog;
    this.scene.add(this.skylight, this.fill);
    this.moonlight.shadow.camera.left = -SHADOW_REACH;
    this.moonlight.shadow.camera.right = SHADOW_REACH;
    this.moonlight.shadow.camera.top = SHADOW_REACH;
    this.moonlight.shadow.camera.bottom = -SHADOW_REACH;
    this.moonlight.shadow.camera.near = 1;
    this.moonlight.shadow.camera.far = 150;
    this.moonlight.shadow.bias = -0.0006;
    this.moonlight.shadow.normalBias = 0.08;
    this.scene.add(this.moonlight, this.moonlight.target);

    this.looks = {
      noise: createNoiseTexture(),
      solid: createSolidMaterial(this.sceneryLook),
      marks: createSolidMaterial(this.markLook),
      lamp: createSolidMaterial(this.lampLook),
      surface: this.surface,
      hazeLimit: this.markLook.hazeLimit,
    };
    this.world = World.build(track, this.looks);
    this.scene.add(this.world.group, this.weather.group);

    this.showroom = new Showroom(track);
    this.reflect();
    canvas.addEventListener('webglcontextrestored', () => this.reflect());
    this.fleet = new CarFleet(track, entrants, this.paint);
    this.effects = new RaceEffects(entrants.length, createPuffTexture());
    this.splashWait = entrants.map(() => 0);
    this.scene.add(this.fleet.group, this.effects.group);

    const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, target);
    this.bloom = new UnrealBloomPass(new Vector2(1, 1), 0.36, 0.5, 1);
    this.composer.addPass(new RenderPass(this.scene, this.rig.camera));
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  private reflect(): void {
    const reflections = this.createReflections();
    this.paint.envMap = reflections;
    this.showroom.reflections = reflections;
  }

  private createReflections() {
    const room = new Scene();
    room.background = linearColor(0x16343d);
    const panel = (size: [number, number, number], at: [number, number, number], color: Color): void => {
      const mesh = new Mesh(new BoxGeometry(...size), new MeshBasicMaterial({ color }));
      mesh.position.set(...at);
      room.add(mesh);
    };
    panel([3, 0.2, 12], [-3, 9, 0], linearColor(0xcdeefa, 3.4));
    panel([1.2, 0.2, 12], [5, 8, 2], linearColor(PALETTE.sodium, 5));
    panel([0.3, 1, 14], [0, 1, -10], linearColor(PALETTE.port, 3));
    panel([0.3, 1, 14], [0, 1, 10], linearColor(PALETTE.starboard, 2));
    panel([24, 0.2, 24], [0, -6, 0], linearColor(0x0a1a1e));
    const generator = new PMREMGenerator(this.renderer);
    const { texture } = generator.fromScene(room, 0.03);
    generator.dispose();
    return texture;
  }

  get contextLost(): boolean {
    return this.renderer.getContext().isContextLost();
  }

  setQuality(level: QualityLevel): void {
    this.quality = level;
    const preset = QUALITY_PRESETS[level];
    this.renderer.shadowMap.enabled = preset.shadowSize > 0;
    this.moonlight.castShadow = preset.shadowSize > 0;
    if (preset.shadowSize > 0 && this.moonlight.shadow.mapSize.x !== preset.shadowSize) {
      this.moonlight.shadow.mapSize.set(preset.shadowSize, preset.shadowSize);
      this.moonlight.shadow.map?.dispose();
      this.moonlight.shadow.map = null;
    }
    this.composer.renderTarget1.samples = preset.samples;
    this.composer.renderTarget2.samples = preset.samples;
    this.effects.setShare(preset.effects);
    this.weather.setDensity(preset.rain);
    this.resize(this.width, this.height);
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    const ratio = Math.min(window.devicePixelRatio, QUALITY_PRESETS[this.quality].pixelRatio);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.width, this.height, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(this.width, this.height);
    this.bloom.setSize((this.width * ratio) / 2, (this.height * ratio) / 2);
    this.rig.resize(this.width, this.height);
  }

  setHour(hour: HourId): void {
    this.hour = hour;
  }

  private follow(conditions: RaceConditions): void {
    const { calm } = this.rig.settings;
    const wanted = [this.hour, conditions.weather, conditions.windSeed, calm].join();
    if (wanted === this.applied) return;
    this.applied = wanted;
    this.atmosphere = this.world.adapt(atmosphereOf(this.hour, conditions.weather));
    const look = this.atmosphere;
    this.renderer.toneMappingExposure = look.exposure;
    this.scene.background = look.haze.clone();
    this.fog.density = look.hazeDensity;
    this.skylight.color.copy(look.skyLight);
    this.skylight.groundColor.copy(look.groundLight);
    this.fill.intensity = look.ambient;
    this.moonlight.color.copy(look.sun);
    this.paint.envMapIntensity = look.reflections;
    this.bloom.strength = look.bloom;
    this.surface.rails.value = look.signs;
    this.surface.edges.value = look.edges;
    this.surface.wet.value = look.wet;
    this.surface.snow.value = look.snow;
    this.surface.sand.value = look.sand;
    this.sceneryLook.glowShare.value = look.windows;
    this.sceneryLook.snow.value = look.snow;
    this.markLook.glowShare.value = look.signs;
    this.markLook.hazeLimit.value = look.hazeOnRoad;
    this.paintLook.glowShare.value = look.signs;
    this.paintLook.hazeLimit.value = look.hazeOnRoad;
    this.world.apply(look, conditions);
    this.fleet.setHeadlights(look.headlights);
    this.effects.setGround(look);
    this.weather.apply(look, conditions, calm);
  }

  private shine(state: RaceState): void {
    const { conditions, tick, time } = state;
    const look = this.atmosphere;
    const stormy = conditions.weather === 'storm' && !this.rig.settings.calm;
    const flash = stormy ? flashAt(conditions.windSeed, tick * DT) : 0;
    this.skylight.intensity = look.fill * (1 + flash * 0.7);
    this.moonlight.intensity = look.sunPower * (1 + flash * 0.5);
    this.fog.color.copy(look.haze).lerp(FLASH_COLOR, flash * 0.35);
    (this.scene.background as Color).copy(this.fog.color);
    const lamps = lampsAt(look, time);
    this.surface.lamps.value = lamps;
    this.lampLook.glowShare.value = lamps;
    this.world.shine(lamps, look);
  }

  private splashThroughPuddles(state: RaceState, dt: number): void {
    if (!WEATHER_SPECS[state.conditions.weather].puddles) return;
    state.cars.forEach((car, index) => {
      this.splashWait[index] -= dt;
      if (this.splashWait[index] > 0 || car.airborne || !isInPuddle(this.world.track, car)) return;
      this.splashWait[index] = SPLASH_EVERY;
      this.effects.splash(index, this.fleet);
    });
  }

  get trackId(): TrackId {
    return this.world.track.definition.id;
  }

  *prepareTrack(track: Track): Generator<number, void> {
    const world = yield* World.assemble(track, this.looks);
    const previous = this.world;
    this.scene.add(world.group);
    previous.group.removeFromParent();
    this.world = world;
    this.applied = '';
    this.fleet.changeTrack(track);
    this.resetEffects();
    previous.dispose();
    try {
      this.renderer.compile(this.scene, this.rig.camera);
    } catch (error) {
      console.warn('The track will be compiled as it is drawn', error);
    }
  }

  changeEntrants(entrants: Entrant[]): void {
    this.scene.remove(this.fleet.group);
    this.fleet.dispose();
    this.fleet = new CarFleet(this.world.track, entrants, this.paint);
    this.fleet.setHeadlights(this.atmosphere.headlights);
    this.scene.add(this.fleet.group);
  }

  handleEvents(events: SimEvent[], state: RaceState): void {
    for (const event of events) this.effects.handle(event, this.fleet, this.world.props, state);
  }

  showCountdown(lit: number, go: boolean): void {
    this.world.props.showCountdown(lit, go);
  }

  resetEffects(): void {
    this.effects.reset();
  }

  update(poses: CarPose[], state: RaceState, inputs: CarInput[], raceTime: number, dt: number): void {
    this.time += dt;
    this.follow(state.conditions);
    this.shine(state);
    this.surface.time.value = this.time;
    this.fleet.update(poses, state, inputs, dt, this.rig.settings.calm);
    const pixelScale = this.pixelScale();
    const { calm } = this.rig.settings;
    this.weather.update(state, this.rig, dt, pixelScale);
    this.world.update(state, raceTime, this.time, dt, pixelScale, calm);
    this.world.updateWeather(this.weather.forecast, this.weather.direction, calm, dt);
    this.splashThroughPuddles(state, dt);
    this.effects.update(this.world.track, this.fleet, state, dt, pixelScale);
  }

  renderShowroom(frame: Frame): void {
    this.showroom.render(this.renderer, this.width, this.height, frame);
    this.applied = '';
  }

  drawPortrait(entrant: Entrant, canvas: HTMLCanvasElement): void {
    this.showroom.portrait(this.renderer, entrant, canvas);
  }

  spotAbove(car: number): { x: number; y: number } {
    return this.rig.project(this.fleet.visuals[car], SPOT_HEIGHT);
  }

  private pixelScale(): number {
    const { camera } = this.rig;
    const pixels = this.height * this.renderer.getPixelRatio();
    return pixels / (2 * Math.tan((camera.fov * Math.PI) / 360));
  }

  render(): RenderStats {
    const { focus, camera } = this.rig;
    this.moonlight.target.position.copy(focus);
    this.moonlight.position.set(...this.atmosphere.sunFrom).add(focus);
    this.renderer.info.reset();
    if (QUALITY_PRESETS[this.quality].bloom) this.composer.render();
    else this.renderer.render(this.scene, camera);
    const { calls, triangles } = this.renderer.info.render;
    return { calls, triangles };
  }
}
