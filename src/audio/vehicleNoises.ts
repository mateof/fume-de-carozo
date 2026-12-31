import { clamp } from '../sim/math';
import type { CarState } from '../sim/types';
import { forwardSpeedOf, speedOf } from '../sim/vehicle';
import type { Instrument } from './sounds';

const GALLOP = [
  { at: 0, pitch: 104, volume: 0.26 },
  { at: 0.17, pitch: 122, volume: 0.3 },
  { at: 0.36, pitch: 88, volume: 0.42 },
];
const QUICKEST_STRIDE = 2.7;

export function stridesPerSecond(speed: number): number {
  return speed < 0.6 ? 0 : clamp(speed * 0.14, 0.9, QUICKEST_STRIDE);
}

export function axleStrain(car: CarState): number {
  if (car.vehicle !== 'carro' || car.airborne || car.holdTime > 0 || car.sinkTime > 0) return 0;
  const speed = speedOf(car);
  const cornering = clamp((Math.abs(car.yawRate) * speed - 9) / 22, 0, 1);
  const drifting = car.drift.direction !== 0 ? 0.8 : 0;
  return speed < 6 ? 0 : Math.max(cornering, drifting, car.turboActive ? 1 : 0);
}

export class VehicleNoises {
  private stride = 0;
  private wait = 0;
  private boosting = false;

  constructor(private readonly instrument: Instrument) {}

  update(car: CarState, throttle: number, loudness: number, dt: number): void {
    const turbo = car.turboActive && !this.boosting;
    this.boosting = car.turboActive;
    this.wait -= dt;
    if (loudness <= 0 || car.sinkTime > 0 || car.holdTime > 0) return;
    const working = Math.max(Math.abs(car.yawRate) * speedOf(car) > 12 ? 1 : 0, car.drift.direction !== 0 ? 1 : 0);
    if (car.vehicle === 'carro') this.gallop(car, loudness, dt);
    else if (car.vehicle === 'elevadora') this.reverseBeep(car, loudness);
    else if (car.vehicle === 'horreo' && working > 0) this.creak(loudness);
    else if (car.vehicle === 'dorna' && (working > 0 || car.turboActive)) this.flap(loudness);
    else if (car.vehicle === 'pota') this.boil(throttle, turbo, loudness);
  }

  private due(seconds: number): boolean {
    if (this.wait > 0) return false;
    this.wait = seconds * (0.75 + Math.random() * 0.5);
    return true;
  }

  private gallop(car: CarState, loudness: number, dt: number): void {
    const rate = car.airborne ? 0 : stridesPerSecond(speedOf(car));
    const before = this.stride;
    this.stride += rate * dt;
    const round = Math.floor(before);
    for (const turn of [round, round + 1]) {
      for (const { at, pitch, volume } of GALLOP) {
        const moment = turn + at;
        if (moment < before || moment >= this.stride) continue;
        this.instrument.tone({ from: pitch, to: pitch * 0.5, length: 0.1, volume: volume * loudness, type: 'sine' });
        this.instrument.hiss({ from: 1300, to: 420, length: 0.05, volume: volume * loudness * 0.4 });
      }
    }
  }

  private reverseBeep(car: CarState, loudness: number): void {
    if (forwardSpeedOf(car) > -1 || !this.due(0.8)) return;
    this.instrument.tone({ from: 1020, length: 0.32, volume: 0.09 * loudness, type: 'square' });
  }

  private creak(loudness: number): void {
    if (!this.due(0.9)) return;
    const pitch = 150 + Math.random() * 90;
    this.instrument.tone({ from: pitch, to: pitch * 1.5, length: 0.16, volume: 0.07 * loudness, type: 'sawtooth' });
    this.instrument.tone({ from: pitch * 1.4, to: pitch * 0.9, length: 0.2, volume: 0.05 * loudness, type: 'sawtooth', delay: 0.14 });
  }

  private flap(loudness: number): void {
    if (!this.due(0.42)) return;
    this.instrument.hiss({ from: 520, to: 160, length: 0.16, volume: 0.36 * loudness, q: 0.7 });
  }

  private boil(throttle: number, turbo: boolean, loudness: number): void {
    if (turbo) {
      this.instrument.tone({ from: 1180, to: 940, length: 0.3, volume: 0.12 * loudness, type: 'triangle' });
      this.instrument.tone({ from: 1730, to: 1500, length: 0.18, volume: 0.08 * loudness, type: 'triangle', delay: 0.1 });
    }
    if (!this.due(0.26 - throttle * 0.14)) return;
    const pitch = 170 + Math.random() * 190;
    this.instrument.tone({ from: pitch, to: pitch * 2.1, length: 0.07, volume: 0.12 * loudness, type: 'sine' });
  }
}
