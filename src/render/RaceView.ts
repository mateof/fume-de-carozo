import {
  AmbientLight,
  BoxGeometry,
  Color,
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
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { Entrant } from '../garage/appearance';
import type { Track } from '../sim/track/types';
import type { CarInput, RaceState, SimEvent } from '../sim/types';
import { CameraRig } from './CameraRig';
import { CarFleet } from './cars/CarFleet';
import type { CarPose } from './cars/pose';
import { linearColor, PALETTE } from './core/palette';
import { createPaintMaterial, createSolidMaterial } from './core/solidMaterial';
import { createNoiseTexture, createPuffTexture } from './core/textures';
import { RaceEffects } from './effects/RaceEffects';
import { Rain } from './effects/rain';
import { QUALITY_PRESETS, type QualityLevel } from './quality';
import { createLighthouseBeam } from './world/beam';
import { CourseProps } from './world/courseProps';
import { Landscape } from './world/landscape';
import { placeLamps } from './world/lamps';
import { createLightSmears, type LightSmears } from './world/lightSmears';
import { createOilSlicks } from './world/oilSlicks';
import { createRails } from './world/rails';
import { createRoadMesh } from './world/road';
import { createRoadMaterial } from './world/roadMaterial';
import { createScenery, LIGHTHOUSE_SPOT } from './world/scenery';
import { createTerrain } from './world/terrain';
import { createWater } from './world/water';

const MOON = new Vector3(-26, 44, -22);
const SHADOW_REACH = 44;

export interface RenderStats {
  calls: number;
  triangles: number;
}

export class RaceView {
  readonly rig = new CameraRig();
  fleet: CarFleet;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly moonlight = new DirectionalLight(0xa9d3e6, 1.5);
  private readonly composer: EffectComposer;
  private readonly bloom: UnrealBloomPass;
  private readonly effects: RaceEffects;
  private readonly props: CourseProps;
  private readonly rain = new Rain();
  private readonly beam = createLighthouseBeam();
  private readonly smears: LightSmears;
  private readonly paint = createPaintMaterial();
  private readonly clocks: { value: number }[];
  private quality: QualityLevel = 'high';
  private width = 1;
  private height = 1;
  private time = 0;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly track: Track,
    entrants: Entrant[],
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.info.autoReset = false;

    this.scene.background = linearColor(PALETTE.fog, 0.8);
    this.scene.fog = new FogExp2(new Color(PALETTE.fog).multiplyScalar(0.8), 0.0056);
    this.scene.add(new HemisphereLight(0x8fc0cf, 0x22383a, 1.7), new AmbientLight(0x35545c, 0.55));
    this.moonlight.shadow.camera.left = -SHADOW_REACH;
    this.moonlight.shadow.camera.right = SHADOW_REACH;
    this.moonlight.shadow.camera.top = SHADOW_REACH;
    this.moonlight.shadow.camera.bottom = -SHADOW_REACH;
    this.moonlight.shadow.camera.near = 1;
    this.moonlight.shadow.camera.far = 150;
    this.moonlight.shadow.bias = -0.0006;
    this.moonlight.shadow.normalBias = 0.08;
    this.scene.add(this.moonlight, this.moonlight.target);

    const noise = createNoiseTexture();
    const solid = createSolidMaterial();
    const landscape = new Landscape(track);
    const lamps = placeLamps(track, landscape);
    const road = createRoadMaterial(noise, track.main.length);
    const water = createWater(noise, MOON);
    const slicks = createOilSlicks(track, noise);
    this.smears = createLightSmears(lamps, noise);
    this.props = new CourseProps(track, solid);
    this.clocks = [road.uniforms.time, water.material.uniforms.time, slicks.material.uniforms.time] as {
      value: number;
    }[];
    this.beam.position.set(LIGHTHOUSE_SPOT.x, landscape.height(LIGHTHOUSE_SPOT.x, LIGHTHOUSE_SPOT.z) + 17, LIGHTHOUSE_SPOT.z);
    this.scene.add(
      createTerrain(track, landscape, lamps, noise),
      createRoadMesh(track, track.main, landscape, lamps, road.material),
      createRoadMesh(track, track.shortcut, landscape, lamps, road.material),
      createRails(track, solid),
      water.mesh,
      slicks.mesh,
      createScenery(track, landscape, lamps, solid),
      this.props.group,
      this.smears.group,
      this.beam,
      this.rain.lines,
    );

    this.paint.envMap = this.createReflections();
    this.paint.envMapIntensity = 1.1;
    canvas.addEventListener('webglcontextrestored', () => {
      this.paint.envMap = this.createReflections();
    });
    this.fleet = new CarFleet(track, entrants, this.paint);
    this.effects = new RaceEffects(entrants.length, createPuffTexture());
    this.scene.add(this.fleet.group, this.effects.group);

    const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, target);
    this.bloom = new UnrealBloomPass(new Vector2(1, 1), 0.36, 0.5, 1);
    this.composer.addPass(new RenderPass(this.scene, this.rig.camera));
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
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
    this.rain.setDensity(preset.rain);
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

  changeEntrants(entrants: Entrant[]): void {
    this.scene.remove(this.fleet.group);
    this.fleet.dispose();
    this.fleet = new CarFleet(this.track, entrants, this.paint);
    this.scene.add(this.fleet.group);
  }

  handleEvents(events: SimEvent[], state: RaceState): void {
    for (const event of events) this.effects.handle(event, this.fleet, this.props, state);
  }

  showCountdown(lit: number, go: boolean): void {
    this.props.showCountdown(lit, go);
  }

  resetEffects(): void {
    this.effects.reset();
  }

  update(poses: CarPose[], state: RaceState, inputs: CarInput[], raceTime: number, dt: number): void {
    this.time += dt;
    for (const clock of this.clocks) clock.value = this.time;
    this.fleet.update(poses, state, inputs, dt, this.rig.settings.calm);
    this.props.update(state, raceTime, dt);
    const pixelScale = this.pixelScale();
    this.effects.update(this.fleet, state, dt, pixelScale);
    this.smears.update(this.time, pixelScale);
    this.beam.rotation.y = this.time * 0.55;
  }

  private pixelScale(): number {
    const { camera } = this.rig;
    const pixels = this.height * this.renderer.getPixelRatio();
    return pixels / (2 * Math.tan((camera.fov * Math.PI) / 360));
  }

  render(): RenderStats {
    const { focus, camera } = this.rig;
    this.moonlight.target.position.copy(focus);
    this.moonlight.position.copy(focus).add(MOON);
    this.rain.update(this.time, focus);
    this.renderer.info.reset();
    if (QUALITY_PRESETS[this.quality].bloom) this.composer.render();
    else this.renderer.render(this.scene, camera);
    const { calls, triangles } = this.renderer.info.render;
    return { calls, triangles };
  }
}
