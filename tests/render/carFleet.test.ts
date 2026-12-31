import { BatchedMesh, BufferGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, type ShaderMaterial, Vector3 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type Entrant, PLAYER_ENTRANT } from '../../src/garage/appearance';
import { CarFleet } from '../../src/render/cars/CarFleet';
import { buildVehicle } from '../../src/render/cars/models';
import { createRunningShape } from '../../src/render/cars/models/runningShapes';
import { poseOf } from '../../src/render/cars/pose';
import { WATER_LEVEL } from '../../src/render/world/water';
import { createRace, IDLE_INPUT } from '../../src/sim/race';
import { DT, WATER_SURFACE } from '../../src/sim/tuning';
import type { CarInput, CarState } from '../../src/sim/types';
import { VEHICLES, type VehicleId } from '../../src/sim/vehicles';
import { track } from '../sim/helpers';

const entrant = (vehicle: VehicleId): Entrant => ({ ...PLAYER_ENTRANT, car: { ...PLAYER_ENTRANT.car, vehicle } });
const COW_BODIES = [0, 1];
const COW_HEADS = [2, 3];
const SLEEVES = 4;

class Stage {
  readonly fleet: CarFleet;
  readonly car: CarState;
  readonly mesh: BatchedMesh;
  private readonly race;
  private readonly ids: { body: number; parts: number[]; running: number[] };

  constructor(vehicle: VehicleId) {
    this.fleet = new CarFleet(track, [entrant(vehicle)], new MeshBasicMaterial());
    this.race = createRace(track, { seed: 1, cars: 1, vehicles: [vehicle] });
    this.car = this.race.cars[0];
    const mesh = this.fleet.group.children.find((child) => child instanceof BatchedMesh);
    if (!mesh) throw new Error('The fleet does not draw its vehicles');
    this.mesh = mesh;
    const { parts, running } = buildVehicle(entrant(vehicle));
    const ids = Array.from({ length: 1 + parts.length + running.length }, (_, id) => id);
    this.ids = { body: 0, parts: ids.slice(1, 1 + parts.length), running: ids.slice(1 + parts.length) };
  }

  play(seconds: number, input: Partial<CarInput> = {}, calm = false): void {
    for (let tick = 0; tick < seconds / DT; tick++) {
      this.fleet.update([poseOf(this.car)], this.race, [{ ...IDLE_INPUT, ...input }], DT, calm);
    }
  }

  private matrix(id: number): Matrix4 {
    return this.mesh.getMatrixAt(id, new Matrix4());
  }

  body(): Matrix4 {
    return this.matrix(this.ids.body);
  }

  part(index: number): Matrix4 {
    return this.matrix(this.ids.parts[index]);
  }

  running(index: number): Matrix4 {
    return this.matrix(this.ids.running[index]);
  }

  shows(part: number): boolean {
    return this.mesh.getVisibleAt(this.ids.parts[part]);
  }

  showsBody(): boolean {
    return this.mesh.getVisibleAt(this.ids.body);
  }
}

const heightOf = (matrix: Matrix4): number => new Vector3().setFromMatrixPosition(matrix).y;
const uprightness = (matrix: Matrix4): number => new Vector3(0, 1, 0).transformDirection(matrix).y;

function movesDuring(stage: Stage, part: () => Matrix4, calm: boolean): boolean {
  const relative = (): number[] => part().premultiply(stage.body().invert()).toArray();
  stage.play(0.5, { throttle: 1 }, calm);
  const before = relative();
  stage.play(0.13, { throttle: 1 }, calm);
  return relative().some((value, index) => Math.abs(value - before[index]) > 0.003);
}

function drive(stage: Stage, speed: number): void {
  stage.car.vx = Math.cos(stage.car.heading) * speed;
  stage.car.vz = Math.sin(stage.car.heading) * speed;
}

describe('CarFleet', () => {
  afterEach(() => vi.restoreAllMocks());

  it('frees every geometry, material and instance it created when the entrants change', () => {
    const alive = new Set<object>();
    const setAttribute = BufferGeometry.prototype.setAttribute;
    vi.spyOn(BufferGeometry.prototype, 'setAttribute').mockImplementation(function (this: BufferGeometry, ...args) {
      if (!alive.has(this)) {
        alive.add(this);
        this.addEventListener('dispose', () => alive.delete(this));
      }
      return setAttribute.apply(this, args);
    });
    const paint = new MeshBasicMaterial();
    const paintFreed = vi.fn();
    paint.addEventListener('dispose', paintFreed);
    const fleet = new CarFleet(track, VEHICLES.map(entrant), paint);
    const used = fleet.group.children.map((child) => (child as InstancedMesh).geometry);
    const freed = vi.fn();
    for (const child of fleet.group.children) {
      const mesh = child as InstancedMesh;
      mesh.geometry.addEventListener('dispose', freed);
      if (mesh instanceof InstancedMesh) (mesh.material as MeshBasicMaterial).addEventListener('dispose', freed);
    }
    expect(used.every((geometry) => alive.has(geometry))).toBe(true);
    fleet.dispose();
    expect(used.some((geometry) => alive.has(geometry))).toBe(false);
    expect(freed).toHaveBeenCalledTimes(new Set(used).size + used.length - 1);
    expect(paintFreed).not.toHaveBeenCalled();
  });

  it('shares its lights and shadows with other fleets and frees them with the last one', () => {
    const fleets = [0, 1].map(() => new CarFleet(track, [entrant('lura')], new MeshBasicMaterial()));
    const [first, second] = fleets.map(({ group }) => group.children.filter((child) => child instanceof InstancedMesh));
    expect(first).toHaveLength(3);
    expect(second.map(({ material }) => material)).toEqual(first.map(({ material }) => material));
    const freed = vi.fn();
    const shared = new Set(first.flatMap(({ geometry, material }) => [geometry, material as MeshBasicMaterial]));
    for (const part of shared) (part as BufferGeometry).addEventListener('dispose', freed);
    fleets[0].dispose();
    expect(freed).not.toHaveBeenCalled();
    fleets[1].dispose();
    expect(freed).toHaveBeenCalledTimes(shared.size);
  });

  it('does not turn off the headlights of the race when another fleet needs none', () => {
    const [race, garage] = [0, 1].map(() => new CarFleet(track, [entrant('lura')], new MeshBasicMaterial()));
    race.setHeadlights(0.7);
    garage.setHeadlights(0);
    const lights = ({ group }: CarFleet) => group.children.filter((child) => child instanceof InstancedMesh)[2];
    expect((lights(race).material as ShaderMaterial).uniforms.power.value).toBe(0.7);
    expect([lights(race).visible, lights(garage).visible]).toEqual([true, false]);
    race.dispose();
    garage.dispose();
  });

  it('keeps the vehicles of a race within forty-five thousand triangles', () => {
    const totals = VEHICLES.map((vehicle) => {
      const { body, parts, running } = buildVehicle(entrant(vehicle));
      const geometries = [body, ...parts.map(({ geometry }) => geometry), ...running.map(({ shape }) => createRunningShape(shape))];
      return geometries.reduce((sum, geometry) => sum + geometry.getAttribute('position').count / 3, 0);
    });
    const heaviestEight = [...totals].sort((a, b) => b - a).slice(0, 8);
    expect(heaviestEight.reduce((sum, total) => sum + total, 0)).toBeLessThanOrEqual(45_000);
  });

  it('hides the whole vehicle while it blinks after a rescue', () => {
    const stage = new Stage('tractor');
    stage.car.ghostTime = 0.15;
    stage.play(DT);
    expect(stage.showsBody()).toBe(false);
    stage.car.ghostTime = 0;
    stage.play(DT);
    expect(stage.showsBody()).toBe(true);
  });
});

describe('the cows of the cart', () => {
  it('shake their heads after a crash and go on galloping, always upright', () => {
    const stage = new Stage('carro');
    drive(stage, 30);
    stage.play(1);
    const headTurn = (): number => {
      const head = stage.part(COW_HEADS[0]).premultiply(stage.part(COW_BODIES[0]).invert());
      const ahead = new Vector3(1, 0, 0).transformDirection(head);
      return Math.abs(Math.atan2(ahead.z, ahead.x));
    };
    expect(headTurn()).toBeLessThan(0.02);
    stage.fleet.shakeHead(0);
    let widest = 0;
    for (let i = 0; i < 48; i++) {
      stage.play(DT);
      widest = Math.max(widest, headTurn());
      for (const cow of COW_BODIES) expect(uprightness(stage.part(cow))).toBeGreaterThan(0.95);
    }
    expect(widest).toBeGreaterThan(0.3);
    stage.play(0.1);
    expect(headTurn()).toBeLessThan(0.02);
    expect(movesDuring(stage, () => stage.part(COW_BODIES[0]), false)).toBe(true);
  });

  it('float level with their heads out and their sleeves on while the cart sinks', () => {
    const stage = new Stage('carro');
    stage.play(DT);
    expect(stage.shows(SLEEVES)).toBe(false);
    stage.car.sinkTime = 0.05;
    stage.car.ghostTime = 0.05;
    stage.car.y = WATER_SURFACE - 1.36;
    stage.play(0.5);
    expect(heightOf(stage.body())).toBeLessThan(WATER_SURFACE - 1);
    stage.car.sinkTime = 0.15;
    stage.car.ghostTime = 0.15;
    stage.play(DT);
    expect(stage.showsBody()).toBe(false);
    for (const head of COW_HEADS) {
      expect(heightOf(stage.part(head))).toBeGreaterThan(WATER_LEVEL + 0.2);
      expect(stage.shows(head)).toBe(true);
    }
    for (const cow of COW_BODIES) expect(uprightness(stage.part(cow))).toBeGreaterThan(0.95);
    expect(stage.shows(SLEEVES)).toBe(true);
  });
});

describe('reduced motion', () => {
  const CARGO = 0;

  it('stops the cargo that bounces for fun', () => {
    for (const calm of [false, true]) {
      const stage = new Stage('motocarro');
      drive(stage, 34);
      expect(movesDuring(stage, () => stage.part(CARGO), calm)).toBe(!calm);
    }
  });

  it('keeps the gallop and the wheels', () => {
    const stage = new Stage('carro');
    drive(stage, 34);
    const wheel = 0;
    const leg = 2;
    expect(movesDuring(stage, () => stage.part(COW_BODIES[0]), true)).toBe(true);
    expect(movesDuring(stage, () => stage.running(wheel), true)).toBe(true);
    expect(movesDuring(stage, () => stage.running(leg), true)).toBe(true);
  });
});
