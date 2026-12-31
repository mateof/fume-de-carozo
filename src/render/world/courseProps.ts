import { type BufferGeometry, Color, Group, InstancedMesh, type Material, Matrix4, Mesh, MeshBasicMaterial, Quaternion, SphereGeometry, Vector3 } from 'three';
import { obstacleBody } from '../../sim/obstacles';
import { pointAt, roadOf } from '../../sim/track/locate';
import type { FixedObstacle, MovingObstacle, Track } from '../../sim/track/types';
import type { RaceState } from '../../sim/types';
import { placeInstances, type Spot } from '../core/instances';
import { linearColor, PALETTE } from '../core/palette';
import { bollard, crate, gantryFrame, graniteBlock, hangingBuoy, palletTruck, ramp, turboPaint } from './shapes/course';
import { reversingTruck, tyreStack } from './shapes/estate';
import { hangingPlatform } from './shapes/riverside';
import { grapeWagon } from './shapes/terraces';

const LIGHTS_PER_STEP = 4;
const LIGHT_STEPS = 3;
const CRATE_FLIGHT = 1.6;

const FIXED: Record<FixedObstacle['kind'], () => BufferGeometry> = { bollard, granite: graniteBlock, tyres: tyreStack };
const MOVERS: Record<MovingObstacle['kind'], () => BufferGeometry> = {
  buoy: hangingBuoy,
  forklift: palletTruck,
  truck: reversingTruck,
  wagon: grapeWagon,
  gondola: hangingPlatform,
};

interface FlyingCrate {
  age: number;
  velocity: Vector3;
  spin: Vector3;
}

function spotOn(track: Track, road: 'main' | 'shortcut', distance: number, lateral: number): Spot {
  const pose = pointAt(roadOf(track, road), distance, lateral);
  return { x: pose.x, y: pose.y, z: pose.z, turn: -Math.atan2(pose.tz, pose.tx) };
}

export class CourseProps {
  readonly group = new Group();
  private readonly movers: { mesh: Mesh; index: number }[] = [];
  private readonly crates: InstancedMesh;
  private readonly crateSpots: Spot[];
  private readonly flights: (FlyingCrate | null)[];
  private readonly lights: InstancedMesh;

  constructor(
    private readonly track: Track,
    material: Material,
  ) {
    const { definition } = track;
    for (const item of definition.ramps) {
      const spot = spotOn(track, item.road, item.distance, item.lateral);
      const mesh = new Mesh(ramp(item.length, item.height, item.width), material);
      mesh.position.set(spot.x, spot.y, spot.z);
      mesh.rotation.y = spot.turn ?? 0;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }
    const paint = [16, 44].map((distance) => spotOn(track, 'shortcut', distance, 0));
    this.group.add(placeInstances(turboPaint(), material, paint, false));

    for (const [kind, shape] of Object.entries(FIXED)) {
      const spots = definition.obstacles.flatMap((item) =>
        'lateral' in item && item.kind === kind ? [spotOn(track, item.road, item.distance, item.lateral)] : [],
      );
      if (spots.length > 0) this.group.add(placeInstances(shape(), material, spots));
    }
    definition.obstacles.forEach((item, index) => {
      if (!('period' in item)) return;
      const mesh = new Mesh(MOVERS[item.kind](), material);
      mesh.castShadow = true;
      this.movers.push({ mesh, index });
      this.group.add(mesh);
    });

    this.crateSpots = definition.crates.map((item) => spotOn(track, item.road, item.distance, item.lateral));
    this.crates = placeInstances(crate(), material, this.crateSpots);
    this.crates.frustumCulled = false;
    this.flights = this.crateSpots.map(() => null);
    this.group.add(this.crates);
    this.lights = this.addGantry(material);
  }

  private addGantry(material: Material): InstancedMesh {
    const pose = pointAt(this.track.main, 4, 0);
    const halfSpan = pose.halfWidth + this.track.main.verge + 1.4;
    const frame = new Mesh(gantryFrame(halfSpan), material);
    frame.position.set(pose.x, pose.y, pose.z);
    frame.rotation.y = -Math.atan2(pose.tz, pose.tx);
    const count = LIGHTS_PER_STEP * LIGHT_STEPS;
    const lights = new InstancedMesh(new SphereGeometry(0.52, 12, 8), new MeshBasicMaterial(), count);
    for (let i = 0; i < count; i++) {
      const group = Math.floor(i / LIGHTS_PER_STEP);
      const inside = i % LIGHTS_PER_STEP;
      const z = (group - 1) * 5.4 + (inside % 2 === 0 ? -0.62 : 0.62);
      const y = 8.3 + (inside < 2 ? 0 : 1.12);
      lights.setMatrixAt(i, new Matrix4().makeTranslation(-0.75, y, z));
      lights.setColorAt(i, linearColor(PALETTE.graniteDark));
    }
    frame.add(lights);
    this.group.add(frame);
    return lights;
  }

  showCountdown(lit: number, go: boolean): void {
    const on = go ? linearColor(PALETTE.starboard, 3.2) : linearColor(PALETTE.maize, 2.8);
    const off = new Color(0x16262b);
    for (let i = 0; i < this.lights.count; i++) {
      const group = Math.floor(i / LIGHTS_PER_STEP);
      this.lights.setColorAt(i, go || group < lit ? on : off);
    }
    if (this.lights.instanceColor) this.lights.instanceColor.needsUpdate = true;
  }

  throwCrate(index: number, vx: number, vz: number): void {
    const jitter = Math.sin(index * 12.9) * 4;
    this.flights[index] = {
      age: 0,
      velocity: new Vector3(vx * 0.62 - vz * 0.03 * jitter, 7.5 + Math.abs(jitter), vz * 0.62 + vx * 0.03 * jitter),
      spin: new Vector3(jitter * 2, 5, 7),
    };
  }

  update(state: RaceState, time: number, dt: number): void {
    for (const { mesh, index } of this.movers) {
      const item = this.track.definition.obstacles[index];
      const body = obstacleBody(this.track, item, time);
      mesh.position.set(body.x, body.y, body.z);
      if (item.kind === 'buoy') {
        mesh.rotation.z = Math.sin(time * 2.1) * 0.14;
        mesh.rotation.y += dt * 0.8;
      } else if (item.kind === 'truck') {
        mesh.rotation.y = -Math.atan2(body.tailZ, body.tailX);
      } else if (Math.hypot(body.vx, body.vz) > 0.3) {
        mesh.rotation.y = -Math.atan2(body.vz, body.vx);
      }
    }
    const matrix = new Matrix4();
    const rotation = new Quaternion();
    this.crateSpots.forEach((spot, index) => {
      const flight = this.flights[index];
      const hidden = state.crates[index].hiddenFor > 0;
      if (flight) {
        flight.age += dt;
        if (flight.age > CRATE_FLIGHT) this.flights[index] = null;
        const { age, velocity, spin } = flight;
        const y = spot.y + velocity.y * age - 13 * age * age;
        rotation.setFromAxisAngle(spin.clone().normalize(), age * 9);
        const size = y < spot.y - 0.5 ? 0.0001 : 1;
        matrix.compose(
          new Vector3(spot.x + velocity.x * age, y + 0.3, spot.z + velocity.z * age),
          rotation,
          new Vector3(size, size, size),
        );
      } else {
        const size = hidden ? 0.0001 : 1;
        rotation.setFromAxisAngle(new Vector3(0, 1, 0), (spot.turn ?? 0) + index);
        matrix.compose(new Vector3(spot.x, spot.y, spot.z), rotation, new Vector3(size, size, size));
      }
      this.crates.setMatrixAt(index, matrix);
    });
    this.crates.instanceMatrix.needsUpdate = true;
  }
}
