import { Color, Group, type Material, type Texture } from 'three';
import { type GustForecast, firstGustDirection, forecastGust } from '../../atmosphere/gusts';
import { angleDelta, decay } from '../../sim/math';
import type { Track } from '../../sim/track/types';
import type { RaceConditions, RaceState } from '../../sim/types';
import { WEATHER_SPECS } from '../../sim/weather';
import type { CameraRig } from '../CameraRig';
import { linearColor, PALETTE } from '../core/palette';
import { Flakes } from '../effects/flakes';
import { GustStreaks } from '../effects/gustStreaks';
import { Rain } from '../effects/rain';
import type { Landscape } from '../world/landscape';
import { createMistBanks, type MistBanks } from '../world/mistBanks';
import { createPuddles, type Puddles } from '../world/puddles';
import { Windsocks } from '../world/windsocks';
import type { Atmosphere } from './looks';
import { createSightUniforms } from './sightline';

const CALM_SHARE = 0.3;
const CALM_SPEED = 0.5;
const VEER_RATE = 3;

export class WeatherStage {
  readonly group = new Group();
  private readonly sight = createSightUniforms();
  private readonly rain = new Rain();
  private readonly flakes = new Flakes(this.sight);
  private readonly streaks = new GustStreaks(this.sight);
  private readonly puddles: Puddles;
  private readonly mist: MistBanks;
  private readonly windsocks: Windsocks;
  private direction = 0;
  private brightness = 1;
  private time = 0;
  private slowTime = 0;

  constructor(track: Track, landscape: Landscape, noise: Texture, marks: Material) {
    this.puddles = createPuddles(track, noise, marks);
    this.mist = createMistBanks(track, landscape, noise);
    this.windsocks = new Windsocks(track, landscape, marks);
    this.group.add(
      this.rain.lines,
      this.flakes.points,
      this.streaks.mesh,
      this.puddles.group,
      this.mist.mesh,
      this.windsocks.group,
    );
  }

  setDensity(density: number): void {
    this.rain.setDensity(density);
    this.flakes.setDensity(density);
  }

  apply(look: Atmosphere, { weather, windSeed }: RaceConditions, calm: boolean): void {
    const spec = WEATHER_SPECS[weather];
    const share = calm ? CALM_SHARE : 1;
    const speed = calm ? CALM_SPEED : 1;
    this.brightness = look.airlight;
    this.direction = firstGustDirection(windSeed);
    this.rain.setLook(look.rain, share, speed);
    this.flakes.setKind(look.flakes, look.airlight, share, speed);
    this.streaks.setShare(share);
    this.streaks.clear();
    this.windsocks.group.visible = spec.gust > 0;
    const sky = look.haze.clone().multiplyScalar(1.2).add(look.glint.clone().multiplyScalar(0.25));
    this.puddles.show(spec.puddles, sky, linearColor(PALETTE.foam, 0.6 + look.airlight * 0.4));
    this.mist.show(look.mist > 0, look.haze.clone().lerp(new Color(0xffffff), 0.18 * look.airlight));
  }

  update(state: RaceState, { focus, subject, heading, settings }: CameraRig, dt: number, pixelScale: number): void {
    const { calm } = settings;
    this.time += dt;
    if (!calm) this.slowTime += dt;
    this.sight.subject.value.copy(subject);
    this.sight.heading.value.copy(heading);
    const forecast = forecastGust(state.conditions, state.tick);
    this.turnTowards(forecast, dt);
    const breeze = { x: Math.cos(this.direction), z: Math.sin(this.direction), strength: forecast.blowing };
    this.rain.update(this.time, focus);
    this.flakes.update(focus, breeze, dt, pixelScale);
    this.streaks.update(forecast, this.direction, focus, this.brightness, calm ? dt * CALM_SPEED : dt);
    if (this.puddles.group.visible) this.puddles.update(this.time, calm);
    if (this.mist.mesh.visible) this.mist.update(this.slowTime);
    if (this.windsocks.group.visible) this.windsocks.update(forecast, this.direction, calm, dt);
  }

  private turnTowards({ coming, direction }: GustForecast, dt: number): void {
    if (coming <= 0) return;
    this.direction += angleDelta(this.direction, direction) * (1 - decay(VEER_RATE, dt));
  }
}
