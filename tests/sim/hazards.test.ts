import { describe, expect, it } from 'vitest';
import { angleDelta } from '../../src/sim/math';
import { obstacleLateral } from '../../src/sim/obstacles';
import { findWallContact } from '../../src/sim/track/corridor';
import { CAR, OIL } from '../../src/sim/tuning';
import type { SimEvent } from '../../src/sim/types';
import { speedOf } from '../../src/sim/vehicle';
import { stepRace } from '../../src/sim/race';
import { input, putCar, run, startedRace, track } from './helpers';

describe('walls', () => {
  it('bounce the car back without leaving it stuck', () => {
    const race = startedRace();
    const [car] = race.cars;
    putCar(car, 40, 5, 40, 0.9);
    const hits: SimEvent[] = [];
    run(race, 0.5, () => input({ throttle: 1 }), (events) =>
      hits.push(...events.filter((event) => event.type === 'wall')),
    );
    expect(hits.length).toBeGreaterThan(0);
    run(race, 1.5, () => input({ throttle: 1 }));
    expect(speedOf(car)).toBeGreaterThan(15);
    expect(car.stuckTime).toBe(0);
  });

  it('contain a car that is thrown at them from every point of the track', () => {
    for (let distance = 0; distance < track.main.length; distance += 23) {
      const race = startedRace();
      const [car] = race.cars;
      putCar(car, distance, 0, 60, distance % 2 === 0 ? 1.2 : -1.2);
      run(race, 1.2, () => input({ throttle: 1 }));
      const contact = findWallContact(track, car.x, car.z, CAR.circleRadius, null);
      expect(contact === null || contact.depth < 0.6).toBe(true);
      expect(Number.isFinite(car.x + car.y + car.z)).toBe(true);
    }
  });
});

describe('cars', () => {
  it('push each other apart and share the speed of the hit', () => {
    const race = startedRace(2);
    const [front, back] = race.cars;
    putCar(front, 40, 0, 10);
    putCar(back, 34, 0, 40);
    for (let i = 0; i < 20; i++) stepRace(track, race, [input(), input()]);
    expect(speedOf(front)).toBeGreaterThan(speedOf(back));
    expect(Math.hypot(front.x - back.x, front.z - back.z)).toBeGreaterThan(CAR.circleRadius * 2);
  });
});

describe('oil', () => {
  it('takes the grip away for a moment, keeps the course and gives it back', () => {
    const [oil] = track.definition.oils;
    const race = startedRace();
    const [car] = race.cars;
    putCar(car, oil.distance - 6, oil.lateral, 40);
    const course = Math.atan2(car.vz, car.vx);
    run(race, 0.55, () => input({ throttle: 1, steer: -1 }));
    expect(car.oilTime).toBeGreaterThan(0);
    expect(Math.abs(angleDelta(course, Math.atan2(car.vz, car.vx)))).toBeLessThan(0.16);
    run(race, OIL.duration + 0.6, () => input({ throttle: 1 }));
    expect(car.oilTime).toBe(0);
    expect(Math.abs(angleDelta(Math.atan2(car.vz, car.vx), car.heading))).toBeLessThan(0.15);
  });
});

describe('obstacles', () => {
  it('stop a car that hits a granite block and can be jumped over', () => {
    const granite = track.definition.obstacles[0];
    if (!('lateral' in granite)) throw new Error('the first obstacle must be fixed');
    const race = startedRace();
    const [car] = race.cars;
    putCar(car, granite.distance - 8, granite.lateral, 40);
    run(race, 0.3, () => input({ throttle: 1 }));
    expect(speedOf(car)).toBeLessThan(34);
    putCar(car, granite.distance - 8, granite.lateral, 40);
    car.y += 3;
    car.airborne = true;
    run(race, 0.3, () => input({ throttle: 1 }));
    expect(speedOf(car)).toBeCloseTo(40, 0);
  });

  it('move from side to side with a fixed period', () => {
    const buoy = track.definition.obstacles.find((item) => item.kind === 'buoy');
    if (!buoy || !('period' in buoy)) throw new Error('the track needs a moving buoy');
    expect(obstacleLateral(buoy, 0)).toBeCloseTo(buoy.fromLateral, 5);
    expect(obstacleLateral(buoy, buoy.period / 2)).toBeCloseTo(buoy.toLateral, 5);
    expect(obstacleLateral(buoy, buoy.period)).toBeCloseTo(buoy.fromLateral, 5);
  });

  it('let crates fly away, slow the car a little and come back later', () => {
    const [crate] = track.definition.crates;
    const race = startedRace();
    const [car] = race.cars;
    putCar(car, crate.distance - 6, crate.lateral, 40);
    run(race, 0.2, () => input({ throttle: 1 }));
    expect(race.crates[0].hiddenFor).toBeGreaterThan(0);
    expect(speedOf(car)).toBeGreaterThan(28);
    run(race, 11, () => input({ throttle: 1 }));
    expect(race.crates[0].hiddenFor).toBe(0);
  });
});

describe('rescue', () => {
  it('puts the car back on the road facing forward and without gaining ground', () => {
    const race = startedRace();
    const [car] = race.cars;
    putCar(car, 120, 10, 0, 2.5);
    run(race, 0.1, () => input());
    const before = car.progress;
    run(race, 1 / 60, () => input({ rescue: true }));
    expect(Math.abs(car.place.lateral)).toBeLessThan(0.5);
    expect(car.progress).toBeLessThanOrEqual(before + 0.5);
    run(race, 0.7, () => input());
    expect(speedOf(car)).toBeGreaterThan(8);
    expect(car.wrongWay).toBe(false);
  });

  it('leaves room to cross the next gate after driving back more than half a lap', () => {
    const race = startedRace();
    const [car] = race.cars;
    run(race, 2, () => input({ throttle: 1 }));
    expect(car.nextGate).toBe(1);
    const reached = car.progress;
    for (let distance = 1600; distance >= 500; distance -= 100) {
      putCar(car, distance, 0, 20, Math.PI);
      run(race, 1 / 60, () => input());
      expect(car.progress).toBeLessThanOrEqual(reached);
    }
    run(race, 1 / 60, () => input({ rescue: true }));
    expect(car.progress).toBeLessThanOrEqual(reached);
    run(race, 5.5, () => input({ throttle: 1 }));
    expect(car.nextGate).toBeGreaterThan(1);
  });

  it('leaves room before a gate that the car was about to cross', () => {
    const race = startedRace();
    const [car] = race.cars;
    run(race, 2, () => input({ throttle: 1 }));
    const [, gate] = track.definition.gates;
    putCar(car, gate - 0.4, 0, 0);
    run(race, 1 / 60, () => input());
    run(race, 1 / 60, () => input({ rescue: true }));
    expect(car.place.distance).toBeLessThan(gate - 3);
    expect(car.place.distance).toBeGreaterThan(gate - 12);
    run(race, 1.5, () => input({ throttle: 1 }));
    expect(car.nextGate).toBe(2);
  });

  it('counts the next lap normally after a whole lap driven backwards', () => {
    const race = startedRace();
    const [car] = race.cars;
    run(race, 2, () => input({ throttle: 1 }));
    for (let distance = 1600; distance >= 100; distance -= 100) {
      putCar(car, distance, 0, 20, Math.PI);
      run(race, 1 / 60, () => input());
    }
    putCar(car, 150, 0, 40);
    run(race, 1, () => input({ throttle: 1 }));
    expect(car.nextGate).toBe(2);
    expect(car.progress).toBeCloseTo(car.place.distance, 0);
  });

  it('comes by itself when the car cannot move', () => {
    const race = startedRace();
    const [car] = race.cars;
    const seen: SimEvent[] = [];
    run(
      race,
      3.2,
      () => {
        putCar(car, 60, 0, 0);
        return input({ throttle: 1 });
      },
      (events) => seen.push(...events.filter((event) => event.type === 'rescue')),
    );
    expect(seen.length).toBeGreaterThan(0);
  });
});
