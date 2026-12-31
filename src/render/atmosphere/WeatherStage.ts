import { Group } from 'three';
import { type GustForecast, firstGustDirection, forecastGust } from '../../atmosphere/gusts';
import { angleDelta, decay } from '../../sim/math';
import type { RaceConditions, RaceState } from '../../sim/types';
import type { CameraRig } from '../CameraRig';
import { Flakes } from '../effects/flakes';
import { GustStreaks } from '../effects/gustStreaks';
import { Rain } from '../effects/rain';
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
  forecast: GustForecast = { coming: 0, blowing: 0, direction: 0 };
  direction = 0;
  private brightness = 1;
  private time = 0;

  constructor() {
    this.group.add(this.rain.lines, this.flakes.points, this.streaks.mesh);
  }

  setDensity(density: number): void {
    this.rain.setDensity(density);
    this.flakes.setDensity(density);
  }

  apply(look: Atmosphere, { windSeed }: RaceConditions, calm: boolean): void {
    const share = calm ? CALM_SHARE : 1;
    const speed = calm ? CALM_SPEED : 1;
    this.brightness = look.airlight;
    this.direction = firstGustDirection(windSeed);
    this.rain.setLook(look.rain, share, speed);
    this.flakes.setKind(look.flakes, look.airlight, share, speed);
    this.streaks.setShare(share);
    this.streaks.clear();
  }

  update(state: RaceState, { focus, subject, heading, settings }: CameraRig, dt: number, pixelScale: number): void {
    const { calm } = settings;
    this.time += dt;
    this.sight.subject.value.copy(subject);
    this.sight.heading.value.copy(heading);
    const forecast = forecastGust(state.conditions, state.tick);
    this.forecast = forecast;
    this.turnTowards(forecast, dt);
    const breeze = { x: Math.cos(this.direction), z: Math.sin(this.direction), strength: forecast.blowing };
    this.rain.update(this.time, focus);
    this.flakes.update(focus, breeze, dt, pixelScale);
    this.streaks.update(forecast, this.direction, focus, this.brightness, calm ? dt * CALM_SPEED : dt);
  }

  private turnTowards({ coming, direction }: GustForecast, dt: number): void {
    if (coming <= 0) return;
    this.direction += angleDelta(this.direction, direction) * (1 - decay(VEER_RATE, dt));
  }
}
