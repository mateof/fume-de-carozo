import { Color, Group, type Material, type Texture } from 'three';
import type { GustForecast } from '../../atmosphere/gusts';
import type { Track } from '../../sim/track/types';
import type { RaceConditions } from '../../sim/types';
import { WEATHER_SPECS } from '../../sim/weather';
import type { Atmosphere } from '../atmosphere/looks';
import { linearColor, PALETTE } from '../core/palette';
import type { Landscape } from './landscape';
import { createMistBanks, type MistBanks } from './mistBanks';
import { createPuddles, type Puddles } from './puddles';
import { Windsocks } from './windsocks';

export class WeatherMarks {
  readonly group = new Group();
  private readonly puddles: Puddles;
  private readonly mist: MistBanks;
  private readonly windsocks: Windsocks;
  private time = 0;
  private slowTime = 0;

  constructor(track: Track, landscape: Landscape, noise: Texture, marks: Material) {
    this.puddles = createPuddles(track, noise, marks);
    this.mist = createMistBanks(track, landscape, noise);
    this.windsocks = new Windsocks(track, landscape, marks);
    this.group.add(this.puddles.group, this.mist.mesh, this.windsocks.group);
  }

  apply(look: Atmosphere, { weather }: RaceConditions): void {
    const spec = WEATHER_SPECS[weather];
    this.windsocks.group.visible = spec.gust > 0;
    const sky = look.haze.clone().multiplyScalar(1.2).add(look.glint.clone().multiplyScalar(0.25));
    this.puddles.show(spec.puddles, sky, linearColor(PALETTE.foam, 0.6 + look.airlight * 0.4));
    this.mist.show(look.mist > 0, look.haze.clone().lerp(new Color(0xffffff), 0.18 * look.airlight));
  }

  update(forecast: GustForecast, direction: number, calm: boolean, dt: number): void {
    this.time += dt;
    if (!calm) this.slowTime += dt;
    if (this.puddles.group.visible) this.puddles.update(this.time, calm);
    if (this.mist.mesh.visible) this.mist.update(this.slowTime);
    if (this.windsocks.group.visible) this.windsocks.update(forecast, direction, calm, dt);
  }
}
