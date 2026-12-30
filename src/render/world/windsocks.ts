import { DynamicDrawUsage, Euler, Group, InstancedMesh, type Material, Matrix4, Quaternion, Vector3 } from 'three';
import type { GustForecast } from '../../atmosphere/gusts';
import { decay, lerp } from '../../sim/math';
import { pointAt } from '../../sim/track/locate';
import type { Track } from '../../sim/track/types';
import { placeInstances, type Spot } from '../core/instances';
import type { Landscape } from './landscape';
import { windsockCloth, windsockPole } from './shapes/course';

const EVERY = 120;
const TOP = 5.3;
const HANGING = -1.3;

function placePoles(track: Track, landscape: Landscape): Spot[] {
  const { main } = track;
  const count = Math.floor(main.length / EVERY);
  return Array.from({ length: count }, (_, index) => {
    const distance = 40 + (index * main.length) / count;
    const { halfWidth } = pointAt(main, distance, 0);
    return [1, -1].map((side) => pointAt(main, distance, side * (halfWidth + main.verge + 2.6)));
  }).flatMap((sides) => sides.filter(({ x, z }) => landscape.proximity(x, z).clearance > 1.4).slice(0, 1));
}

export class Windsocks {
  readonly group = new Group();
  private readonly spots: Spot[];
  private readonly cloths: InstancedMesh;
  private tension = 0;
  private time = 0;

  constructor(track: Track, landscape: Landscape, marks: Material) {
    this.spots = placePoles(track, landscape);
    this.cloths = new InstancedMesh(windsockCloth(), marks, this.spots.length);
    this.cloths.instanceMatrix.setUsage(DynamicDrawUsage);
    this.cloths.frustumCulled = false;
    this.cloths.castShadow = true;
    this.group.add(placeInstances(windsockPole(), marks, this.spots), this.cloths);
    this.group.visible = false;
  }

  update({ coming }: GustForecast, direction: number, calm: boolean, dt: number): void {
    this.time += dt;
    this.tension = lerp(coming > 0 ? 1 : 0.12, this.tension, decay(calm ? 9 : 5, dt));
    const matrix = new Matrix4();
    const size = new Vector3(1, 1, 1);
    this.spots.forEach(({ x, y, z }, index) => {
      const flutter = calm ? 0 : Math.sin(this.time * (5 + this.tension * 9) + index * 2) * 0.07;
      const pitch = lerp(HANGING, -0.04, this.tension) + flutter;
      const turn = new Quaternion().setFromEuler(new Euler(0, -direction + flutter, pitch, 'YXZ'));
      this.cloths.setMatrixAt(index, matrix.compose(new Vector3(x, y + TOP, z), turn, size));
    });
    this.cloths.instanceMatrix.needsUpdate = true;
  }
}
