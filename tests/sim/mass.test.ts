import { describe, expect, it } from 'vitest';
import { collideCars } from '../../src/sim/collisions';
import { IMPACT } from '../../src/sim/tuning';
import type { VehicleId } from '../../src/sim/vehicles';
import { speedOf } from '../../src/sim/vehicle';
import { input, putCar, run, startedRace, track } from './helpers';

interface Hit {
  front: { shoved: number; gained: number };
  back: { shoved: number; gained: number };
}

function rearEnd(front: VehicleId, back: VehicleId): Hit {
  const race = startedRace(2, 1, { vehicles: [front, back] });
  const [first, second] = race.cars;
  putCar(first, 40, 0, 10);
  putCar(second, 36, 0, 30);
  const before = race.cars.map(({ x, z }) => ({ x, z }));
  collideCars(race);
  const change = (index: number): { shoved: number; gained: number } => {
    const car = race.cars[index];
    return {
      shoved: Math.hypot(car.x - before[index].x, car.z - before[index].z),
      gained: speedOf(car) - (index === 0 ? 10 : 30),
    };
  };
  return { front: change(0), back: change(1) };
}

describe('mass', () => {
  it.each<[VehicleId, VehicleId]>([
    ['lura', 'lura'],
    ['horreo', 'horreo'],
    ['carretilla', 'carretilla'],
  ])('shares a hit in halves between equals, %s against %s', (front, back) => {
    const hit = rearEnd(front, back);
    const half = ((1 + IMPACT.carBounce) * 20) / 2;
    expect(hit.front.gained).toBeCloseTo(half, 1);
    expect(hit.back.gained).toBeCloseTo(-half, 1);
    expect(hit.front.shoved).toBeCloseTo(hit.back.shoved, 6);
  });

  it('throws the light one farther than the heavy one, whoever hits', () => {
    const rammed = rearEnd('carretilla', 'horreo');
    expect(rammed.front.gained).toBeGreaterThan(-rammed.back.gained * 3.9);
    expect(rammed.front.shoved).toBeGreaterThan(rammed.back.shoved * 3.9);
    const ramming = rearEnd('horreo', 'carretilla');
    expect(-ramming.back.gained).toBeGreaterThan(ramming.front.gained * 3.9);
  });

  it('keeps the total push of the hit', () => {
    const { front, back } = rearEnd('carretilla', 'horreo');
    expect(front.gained * 0.55 + back.gained * 2.2).toBeCloseTo(0, 1);
  });

  it('makes a crate slow the wheelbarrow more than the granary', () => {
    const [crate] = track.definition.crates;
    const lost = (vehicle: VehicleId): number => {
      const race = startedRace(1, 1, { vehicles: [vehicle] });
      const [car] = race.cars;
      putCar(car, crate.distance - 4, crate.lateral, 40);
      let before = 40;
      let loss = 0;
      run(race, 0.2, () => {
        before = speedOf(car);
        return input({ throttle: 1 });
      }, (events) => {
        if (events.some((event) => event.type === 'crate')) loss = before - speedOf(car);
      });
      return loss;
    };
    expect(lost('horreo')).toBeGreaterThan(0);
    expect(lost('carretilla')).toBeGreaterThan(lost('horreo') * 3);
  });
});
