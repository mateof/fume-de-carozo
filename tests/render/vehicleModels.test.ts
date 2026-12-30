import { Box3, type BufferGeometry, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { type Entrant, PLAYER_ENTRANT, RIVAL_ENTRANTS } from '../../src/garage/appearance';
import { buildVehicle } from '../../src/render/cars/models';
import { NUMBER_RADIUS } from '../../src/render/cars/models/modelParts';
import { createRunningShape, RUNNING_SHAPES } from '../../src/render/cars/models/runningShapes';
import type { Motion, VehicleModel } from '../../src/render/cars/models/vehicleModel';
import { CAR } from '../../src/sim/tuning';
import { VEHICLES, type VehicleId } from '../../src/sim/vehicles';

const FOOTPRINT = {
  length: (CAR.circleOffset + CAR.circleRadius) * 2,
  width: CAR.circleRadius * 2,
};
const STILL: Motion = {
  time: 0,
  gait: 0,
  stride: 0,
  hop: 0,
  steer: 0,
  drift: 0,
  turbo: 0,
  throttle: 0,
  braking: 0,
  air: 0,
  shake: 0,
};

const triangles = (geometry: BufferGeometry): number => geometry.getAttribute('position').count / 3;

const dressed = (vehicle: VehicleId, look: Entrant = PLAYER_ENTRANT): Entrant => ({
  ...look,
  car: { ...look.car, vehicle },
});

function outlineOf(model: VehicleModel): Box3 {
  const box = new Box3().setFromBufferAttribute(model.body.getAttribute('position') as never);
  const matrices: Matrix4[] = [];
  const grow = (geometry: BufferGeometry, matrix: Matrix4): void => {
    box.union(new Box3().setFromBufferAttribute(geometry.clone().applyMatrix4(matrix).getAttribute('position') as never));
  };
  for (const part of model.parts) {
    const { move = [0, 0, 0], turn = [0, 0, 0], scale = [1, 1, 1] } = part.pose(STILL);
    const matrix = new Matrix4().compose(
      new Vector3(...part.at).add(new Vector3(...move)),
      new Quaternion().setFromEuler(new Euler(...turn)),
      new Vector3(...scale),
    );
    if (part.on !== undefined) matrix.premultiply(matrices[part.on]);
    matrices.push(matrix);
    if (!part.onlyAfloat) grow(part.geometry, matrix);
  }
  for (const { shape, at, size, on } of model.running) {
    const matrix = new Matrix4().compose(new Vector3(...at), new Quaternion(), new Vector3(...size));
    if (on !== undefined) matrix.premultiply(matrices[on]);
    grow(createRunningShape(shape), matrix);
  }
  return box;
}

describe.each(VEHICLES)('the model of %s', (vehicle) => {
  const model = buildVehicle(dressed(vehicle));
  const outline = outlineOf(model);

  it('fills the footprint that collides without sticking out of it', () => {
    const size = outline.getSize(new Vector3());
    expect(outline.max.x).toBeLessThanOrEqual(FOOTPRINT.length / 2 + 0.01);
    expect(outline.min.x).toBeGreaterThanOrEqual(-FOOTPRINT.length / 2 - 0.01);
    expect(Math.max(outline.max.z, -outline.min.z)).toBeLessThanOrEqual(FOOTPRINT.width / 2 + 0.01);
    expect(size.x).toBeGreaterThanOrEqual(3.8);
    expect(size.z).toBeGreaterThanOrEqual(1.8);
  });

  it('stands on the ground', () => {
    expect(Math.abs(outline.min.y)).toBeLessThan(0.06);
  });

  it('stays within the triangles it can spend, whatever it wears', () => {
    for (const look of [PLAYER_ENTRANT, ...RIVAL_ENTRANTS]) {
      const { body, parts } = buildVehicle(dressed(vehicle, look));
      const total = [body, ...parts.map(({ geometry }) => geometry)].reduce((sum, item) => sum + triangles(item), 0);
      expect(total).toBeLessThanOrEqual(4500);
    }
  });

  it('carries its lights, flames and tyre smoke at the back of its outline', () => {
    const inside = outline.clone().expandByScalar(0.12);
    for (const tail of model.tails) expect(inside.containsPoint(new Vector3(...tail))).toBe(true);
    for (const point of [...model.tails, ...model.exhaust, ...model.smoke]) expect(point[0]).toBeLessThan(-0.5);
    expect(model.tails[0][2]).toBe(-model.tails[1][2]);
    expect(model.exhaust.length).toBeGreaterThan(0);
  });

  it('has at most four pieces that move on the road, and parents come before children', () => {
    expect(model.parts.filter(({ onlyAfloat }) => !onlyAfloat).length).toBeLessThanOrEqual(4);
    model.parts.forEach(({ on }, index) => {
      if (on !== undefined) expect(on).toBeLessThan(index);
    });
    for (const { on } of model.running) if (on !== undefined) expect(on).toBeLessThan(model.parts.length);
  });
});

describe('vehicle models', () => {
  it('draw every wheel and leg with at most three hundred triangles', () => {
    for (const shape of RUNNING_SHAPES) expect(triangles(createRunningShape(shape))).toBeLessThanOrEqual(300);
  });

  it('show the number on a disc of at least eighty centimetres', () => {
    expect(NUMBER_RADIUS * 2).toBeGreaterThanOrEqual(0.8);
  });

  it('do not share an outline: every vehicle has its own wheels, pieces or proportions', () => {
    const prints = VEHICLES.map((vehicle) => {
      const model = buildVehicle(dressed(vehicle));
      return JSON.stringify([model.running.map(({ shape, at }) => [shape, at]), model.parts.length]);
    });
    expect(new Set(prints).size).toBe(VEHICLES.length);
  });
});
