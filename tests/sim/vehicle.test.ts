import { describe, expect, it } from 'vitest';
import { angleDelta } from '../../src/sim/math';
import { DRIFT, ENGINE, TURBO } from '../../src/sim/tuning';
import { forwardSpeedOf, speedOf } from '../../src/sim/vehicle';
import { poseAt } from '../../src/sim/track/locate';
import type { SimEvent } from '../../src/sim/types';
import { input, putCar, run, startedRace, track } from './helpers';

function headingError(car: { x: number; vx: number; vz: number; heading: number }): number {
  return Math.abs(angleDelta(Math.atan2(car.vz, car.vx), car.heading));
}

describe('driving', () => {
  it('reaches half of its top speed in under a second and tops out', () => {
    const race = startedRace();
    const [car] = race.cars;
    run(race, 0.9, () => input({ throttle: 1 }));
    expect(speedOf(car)).toBeGreaterThan(ENGINE.topSpeed / 2);
    run(race, 3, () => input({ throttle: 1 }));
    expect(speedOf(car)).toBeGreaterThan(ENGINE.topSpeed * 0.93);
    expect(speedOf(car)).toBeLessThanOrEqual(ENGINE.topSpeed);
  });

  it('answers to the steering within a tenth of a second', () => {
    const race = startedRace();
    const [car] = race.cars;
    putCar(car, 20, 0, 30);
    const before = car.heading;
    run(race, 0.1, () => input({ throttle: 1, steer: 1 }));
    expect(angleDelta(before, car.heading)).toBeGreaterThan(0.04);
  });

  it.each([0, 10.6])('never goes slower for pressing the throttle more, %d metres from the centre', (lateral) => {
    for (const speed of [12, 24, 36, 46, 48, 52, 63]) {
      const reached = [0, 0.25, 0.5, 0.75, 1].map((throttle) => {
        const race = startedRace();
        const [car] = race.cars;
        putCar(car, 20, lateral, speed);
        run(race, 0.5, () => input({ throttle }));
        return speedOf(car);
      });
      reached.slice(1).forEach((next, index) => expect(next).toBeGreaterThan(reached[index] - 0.01));
    }
  });

  it('brakes far more with the brake than by easing off the throttle', () => {
    const slowed = (partial: Parameters<typeof input>[0]): number => {
      const race = startedRace();
      const [car] = race.cars;
      putCar(car, 20, 0, 48);
      run(race, 0.5, () => input(partial));
      return speedOf(car);
    };
    expect(slowed({ throttle: 0.5 })).toBeGreaterThan(slowed({ brake: 1 }) + 15);
  });

  it('brakes to a stop in under a second and then reverses', () => {
    const race = startedRace();
    const [car] = race.cars;
    putCar(car, 20, 0, 45);
    run(race, 0.95, () => input({ brake: 1 }));
    expect(speedOf(car)).toBeLessThan(2);
    run(race, 1, () => input({ brake: 1 }));
    expect(forwardSpeedOf(car)).toBeLessThan(-8);
    expect(forwardSpeedOf(car)).toBeGreaterThan(-ENGINE.reverseTopSpeed - 0.01);
  });

  it('never spins out on asphalt, whatever the steering does without drifting', () => {
    const race = startedRace();
    const [car] = race.cars;
    putCar(car, 20, 0, 48);
    run(race, 3, (tick) => {
      if (speedOf(car) > 10) expect(headingError(car)).toBeLessThan(0.5);
      return input({ throttle: 1, steer: Math.floor(tick / 20) % 2 === 0 ? 1 : -1 });
    });
  });

  it('settles along the road when the player lets go of the steering, but not at full turn', () => {
    const settled = (steer: number): number => {
      const race = startedRace();
      const [car] = race.cars;
      putCar(car, 60, 0, 40, 0.3);
      const road = track.main.samples[30];
      run(race, 0.5, () => input({ throttle: 1, steer }));
      return Math.abs(angleDelta(Math.atan2(road.tz, road.tx), car.heading));
    };
    expect(settled(0)).toBeLessThan(0.2);
    expect(settled(1)).toBeGreaterThan(0.6);
  });

  it('loses speed on the verge', () => {
    const race = startedRace();
    const [car] = race.cars;
    putCar(car, 20, 10.6, 48);
    run(race, 1.5, () => input({ throttle: 1 }));
    expect(car.onVerge).toBe(true);
    expect(speedOf(car)).toBeLessThan(32);
  });
});

describe('drift', () => {
  it('needs speed, steering and its own button', () => {
    const race = startedRace();
    const [car] = race.cars;
    putCar(car, 20, 0, 10);
    run(race, 0.1, () => input({ steer: 1, drift: true }));
    expect(car.drift.direction).toBe(0);
    putCar(car, 20, 0, 40);
    run(race, 0.1, () => input({ throttle: 1, drift: true }));
    expect(car.drift.direction).toBe(0);
    run(race, 0.1, () => input({ throttle: 1, steer: -1, drift: true }));
    expect(car.drift.direction).toBe(-1);
  });

  it('holds a bounded slide whose angle and radius follow the steering', () => {
    const slide = (steer: number): { angle: number; turned: number } => {
      const race = startedRace();
      const [car] = race.cars;
      putCar(car, 120, 7, 40);
      run(race, 0.15, () => input({ throttle: 1, steer: -1, drift: true }));
      const before = Math.atan2(car.vz, car.vx);
      run(race, 0.45, () => input({ throttle: 1, steer, drift: true }));
      return { angle: headingError(car), turned: Math.abs(angleDelta(before, Math.atan2(car.vz, car.vx))) };
    };
    const tight = slide(-1);
    const wide = slide(1);
    expect(tight.angle).toBeGreaterThan(wide.angle + 0.1);
    expect(tight.turned).toBeGreaterThan(wide.turned * 2);
    expect(tight.angle).toBeLessThan(0.8);
  });

  it('straightens by itself in less than half a second after release', () => {
    const race = startedRace();
    const [car] = race.cars;
    putCar(car, 680, 3, 38);
    run(race, 0.8, () => input({ throttle: 1, steer: -0.4, drift: true }));
    expect(headingError(car)).toBeGreaterThan(0.35);
    run(race, 0.45, () => input({ throttle: 1 }));
    expect(headingError(car)).toBeLessThan(0.08);
  });

  it('turns tighter than gripping at the same speed', () => {
    const turned = (drift: boolean): number => {
      const race = startedRace();
      const [car] = race.cars;
      putCar(car, 250, 0, 45);
      const before = Math.atan2(car.vz, car.vx);
      run(race, 0.7, () => input({ throttle: 1, steer: -1, drift }));
      return Math.abs(angleDelta(before, Math.atan2(car.vz, car.vx)));
    };
    expect(turned(true)).toBeGreaterThan(turned(false) * 1.5);
  });

  it('rewards a held slide with a boost and rewards a short one with nothing', () => {
    const boostsAfter = (seconds: number, charged = 0): SimEvent[] => {
      const race = startedRace();
      const [car] = race.cars;
      putCar(car, 680, 3, 38);
      const boosts: SimEvent[] = [];
      const keep = (events: SimEvent[]): void => {
        boosts.push(...events.filter((event) => event.type === 'driftBoost'));
      };
      run(race, seconds, () => input({ throttle: 1, steer: -0.4, drift: true }), keep);
      car.drift.charge = Math.max(car.drift.charge, charged);
      run(race, 0.05, () => input({ throttle: 1 }), keep);
      return boosts;
    };
    expect(boostsAfter(0.3)).toHaveLength(0);
    expect(boostsAfter(1.1)).toMatchObject([{ level: 1 }]);
    expect(boostsAfter(1.1, DRIFT.secondCharge)).toMatchObject([{ level: 2 }]);
  });

  it('does not make zigzagging on a straight worth it', () => {
    const covered = (zigzag: boolean): number => {
      const race = startedRace();
      const [car] = race.cars;
      putCar(car, 1640, 0, 48);
      const from = car.progress;
      run(race, 3.4, (tick) => {
        const side = Math.floor(tick / 45) % 2 === 0 ? 1 : -1;
        return input({ throttle: 1, steer: zigzag ? side : 0, drift: zigzag && tick % 45 < 43 });
      });
      return car.progress - from;
    };
    expect(covered(true)).toBeLessThan(covered(false) + 2);
  });
});

describe('turbo', () => {
  it('goes past the normal top speed, drains and stops when empty', () => {
    const race = startedRace();
    const [car] = race.cars;
    putCar(car, 1610, 6, 46);
    car.turbo = 1;
    run(race, 1.5, () => input({ throttle: 1, turbo: true }));
    expect(speedOf(car)).toBeGreaterThan(ENGINE.topSpeed * 1.2);
    expect(car.turbo).toBeCloseTo(1 - TURBO.drain * 1.5, 1);
    run(race, 1.2, () => input({ throttle: 1, turbo: true }));
    expect(car.turboActive).toBe(false);
  });

  it('recharges with time and faster while drifting', () => {
    const recharged = (drift: boolean): number => {
      const race = startedRace();
      const [car] = race.cars;
      putCar(car, 612, 2, 36);
      car.turbo = 0;
      run(race, 0.8, () => input({ throttle: 1, steer: drift ? -1 : -0.3, drift }));
      return car.turbo;
    };
    expect(recharged(false)).toBeCloseTo(TURBO.recharge * 0.8, 2);
    expect(recharged(true)).toBeGreaterThan(recharged(false) * 3);
  });
});

describe('jumps', () => {
  it('flies off the ramp, keeps its course in the air and lands', () => {
    const race = startedRace();
    const [car] = race.cars;
    putCar(car, 80, 0, 47);
    let peak = 0;
    const seen: SimEvent['type'][] = [];
    let course: number | null = null;
    run(
      race,
      2,
      () => {
        peak = Math.max(peak, car.y - 2);
        if (car.airborne && car.airTime > 0.05) {
          const now = Math.atan2(car.vz, car.vx);
          course ??= now;
          expect(now).toBeCloseTo(course, 5);
        }
        return input({ throttle: 1, steer: car.airborne ? 1 : 0 });
      },
      (events) => seen.push(...events.map((event) => event.type)),
    );
    expect(peak).toBeGreaterThan(2);
    expect(seen).toContain('takeoff');
    expect(seen).toContain('landing');
  });

  const crossing = (entry: { speed: number; lateral: number; turbo: number }): SimEvent['type'][] => {
    const race = startedRace();
    const [car] = race.cars;
    putCar(car, 6, entry.lateral, entry.speed, 0, track.shortcut);
    car.turbo = entry.turbo;
    const seen: SimEvent['type'][] = [];
    run(
      race,
      4.4,
      () => input({ throttle: 1, turbo: entry.turbo > 0 }),
      (events) => seen.push(...events.map((event) => event.type)),
    );
    return seen;
  };
  const entries = [30, 40, 48].flatMap((speed) => [-2.5, -1, 0, 1, 2.5].map((lateral) => ({ speed, lateral })));

  it.each(entries)('falls in the water of the shortcut at full throttle without turbo, %o', (entry) => {
    expect(crossing({ ...entry, turbo: 0 })).toEqual(expect.arrayContaining(['splash', 'rescue']));
  });

  it.each(entries)('clears the water of the shortcut with less than half of the turbo, %o', (entry) => {
    expect(crossing({ ...entry, turbo: 0.4 })).not.toContain('splash');
  });

  it('stops a car that meets the high end of a ramp instead of throwing it into the air', () => {
    for (const ramp of track.definition.ramps.filter(({ road }) => road === 'main')) {
      const race = startedRace();
      const [car] = race.cars;
      putCar(car, ramp.distance + ramp.length + 12, ramp.lateral, 35, Math.PI);
      const hits: SimEvent[] = [];
      let highest = 0;
      run(
        race,
        1.2,
        () => {
          highest = Math.max(highest, car.y - poseAt(track.main, car.place.distance).y);
          return input({ throttle: 1 });
        },
        (events) => hits.push(...events.filter((event) => event.type === 'wall')),
      );
      expect(highest).toBeLessThan(0.1);
      expect(hits.length).toBeGreaterThan(0);
      expect(car.place.distance).toBeGreaterThan(ramp.distance + ramp.length);
    }
  });

  it('stops a car that crosses the road into the tall side of a ramp', () => {
    const [ramp] = track.definition.ramps;
    const race = startedRace();
    const [car] = race.cars;
    putCar(car, ramp.distance + ramp.length - 2, -7.5, 25, Math.PI / 2);
    let highest = 0;
    run(race, 0.6, () => {
      highest = Math.max(highest, car.y - poseAt(track.main, car.place.distance).y);
      return input({ throttle: 1 });
    });
    expect(highest).toBeLessThan(0.1);
  });
});
