import { describe, expect, it } from 'vitest';
import { ENGINE_SOUNDS, ENGINES } from '../../src/audio/engines';
import { noteOf } from '../../src/audio/engineSound';
import type { HissOptions, ToneOptions } from '../../src/audio/sounds';
import { axleStrain, stridesPerSecond, VehicleNoises } from '../../src/audio/vehicleNoises';
import { createRace } from '../../src/sim/race';
import { buildTrack } from '../../src/sim/track/buildTrack';
import { peiraoVello } from '../../src/sim/track/peiraoVello';
import type { CarState } from '../../src/sim/types';
import { VEHICLES, type VehicleId } from '../../src/sim/vehicles';

const track = buildTrack(peiraoVello);

function carOf(vehicle: VehicleId, speed: number, changes: Partial<CarState> = {}): CarState {
  const [car] = createRace(track, { seed: 1, cars: 1, vehicles: [vehicle] }).cars;
  Object.assign(car, { vx: Math.cos(car.heading) * speed, vz: Math.sin(car.heading) * speed, holdTime: 0 }, changes);
  return car;
}

function listen(car: CarState, seconds: number): { tones: ToneOptions[]; hisses: HissOptions[] } {
  const tones: ToneOptions[] = [];
  const hisses: HissOptions[] = [];
  const noises = new VehicleNoises({ tone: (tone) => tones.push(tone), hiss: (hiss) => hisses.push(hiss) });
  for (let time = 0; time < seconds; time += 1 / 60) noises.update(car, 1, 1, 1 / 60);
  return { tones, hisses };
}

describe('engine sounds', () => {
  it('give the six families and the cows to the twelve vehicles', () => {
    const families = new Set(VEHICLES.map((vehicle) => ENGINES[vehicle].family));
    expect([...families].sort()).toEqual(Object.keys(ENGINE_SOUNDS).sort());
  });

  it('go up smoothly without gears in the electric forklift', () => {
    let previous = 0;
    for (let speed = 0; speed <= 60; speed += 1) {
      const { gear, revs } = noteOf('elevadora', speed, 1, false);
      expect(gear).toBe(0);
      expect(revs).toBeGreaterThan(previous);
      previous = revs;
    }
  });

  it('leave the cows without an engine and make them gallop in three beats', () => {
    expect(ENGINE_SOUNDS[ENGINES.carro.family].loudness).toBe(0);
    const { tones } = listen(carOf('carro', 40), 10);
    expect(Math.abs(tones.length - stridesPerSecond(40) * 10 * 3)).toBeLessThanOrEqual(3);
    expect(listen(carOf('carro', 0), 3).tones).toHaveLength(0);
    expect(listen(carOf('carro', 40, { airborne: true }), 3).tones).toHaveLength(0);
  });

  it('make the axle of the cart sing only in corners and with turbo', () => {
    expect(axleStrain(carOf('carro', 40))).toBe(0);
    expect(axleStrain(carOf('carro', 40, { yawRate: 0.7 }))).toBeGreaterThan(0.3);
    expect(axleStrain(carOf('carro', 40, { turboActive: true }))).toBe(1);
    expect(axleStrain(carOf('tractor', 40, { turboActive: true }))).toBe(0);
  });

  it('beep in the electric forklift only while it reverses', () => {
    expect(listen(carOf('elevadora', 30), 4).tones).toHaveLength(0);
    expect(listen(carOf('elevadora', -6), 4).tones.length).toBeGreaterThan(2);
  });

  it('stay silent while a car waits to be put back on the road', () => {
    for (const vehicle of VEHICLES) {
      const { tones, hisses } = listen(carOf(vehicle, 40, { yawRate: 1, holdTime: 1 }), 3);
      expect(tones.length + hisses.length, vehicle).toBe(0);
    }
  });
});
