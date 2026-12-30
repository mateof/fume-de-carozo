import { clamp } from '../sim/math';
import type { CarInput, CarState, RaceState, SimEvent } from '../sim/types';
import { forwardSpeedOf, speedOf } from '../sim/vehicle';
import { engineNote, EngineVoice } from './engineSound';

const RIVAL_VOICES = 2;
const HEARING_DISTANCE = 42;

type NoiseBand = { type: BiquadFilterType; frequency: number; q: number };

interface NoiseLoop {
  gain: GainNode;
  filter: BiquadFilterNode;
}

interface Graph {
  context: AudioContext;
  master: GainNode;
  effects: GainNode;
  noise: AudioBuffer;
  player: EngineVoice;
  rivals: EngineVoice[];
  squeal: NoiseLoop;
  rush: NoiseLoop;
  rain: NoiseLoop;
  verge: NoiseLoop;
}

function noiseBuffer(context: AudioContext): AudioBuffer {
  const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function driveCurve(): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(257);
  for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh((i / 128 - 1) * 1.9);
  return curve;
}

export class GameAudio {
  private graph: Graph | null = null;
  private volume = 0.7;
  private muted = false;
  private failed = false;
  private away = false;
  private awake = true;

  unlock(): void {
    if (this.failed) return;
    if (!this.graph) {
      try {
        this.graph = this.build();
      } catch (error) {
        this.failed = true;
        console.warn('The sound could not start', error);
        return;
      }
      this.setLevel(this.volume, this.muted);
    }
    this.settle();
  }

  setAway(away: boolean): void {
    this.away = away;
    this.settle();
  }

  private get audible(): boolean {
    return this.graph !== null && !this.away && !this.muted;
  }

  private get playing(): boolean {
    return this.audible && this.graph?.context.state === 'running';
  }

  private settle(): void {
    if (!this.graph) return;
    const { context } = this.graph;
    if (this.audible) {
      if (this.awake && context.state === 'running') return;
      this.awake = true;
      context.resume().catch((error: unknown) => console.warn('The sound could not resume', error));
    } else if (this.awake) {
      this.awake = false;
      context.suspend().catch((error: unknown) => console.warn('The sound could not stop', error));
    }
  }

  private build(): Graph {
    const context = new AudioContext({ latencyHint: 'interactive' });
    const master = new GainNode(context, { gain: 0 });
    const limiter = new DynamicsCompressorNode(context, { threshold: -14, ratio: 8, attack: 0.004, release: 0.16 });
    master.connect(limiter).connect(context.destination);
    const effects = new GainNode(context, { gain: 1 });
    effects.connect(master);
    const noise = noiseBuffer(context);
    const curve = driveCurve();
    const loop = (band: NoiseBand): NoiseLoop => {
      const source = new AudioBufferSourceNode(context, { buffer: noise, loop: true });
      const filter = new BiquadFilterNode(context, { type: band.type, frequency: band.frequency, Q: band.q });
      const gain = new GainNode(context, { gain: 0 });
      source.connect(filter).connect(gain).connect(master);
      source.start(0, Math.random());
      return { gain, filter };
    };
    return {
      context,
      master,
      effects,
      noise,
      player: new EngineVoice(context, master, curve, 1),
      rivals: Array.from({ length: RIVAL_VOICES }, (_, i) => new EngineVoice(context, master, curve, 0.84 + i * 0.1)),
      squeal: loop({ type: 'bandpass', frequency: 1100, q: 5 }),
      rush: loop({ type: 'bandpass', frequency: 700, q: 0.8 }),
      rain: loop({ type: 'lowpass', frequency: 950, q: 0.3 }),
      verge: loop({ type: 'lowpass', frequency: 240, q: 1 }),
    };
  }

  setLevel(volume: number, muted: boolean): void {
    this.volume = volume;
    this.muted = muted;
    if (!this.graph) return;
    const { context, master } = this.graph;
    master.gain.setTargetAtTime(volume ** 1.5, context.currentTime, 0.04);
    this.settle();
  }

  update(state: RaceState, playerIndex: number, input: CarInput, active: boolean, bearing: number): void {
    if (!this.graph || !this.playing) return;
    const { context, player, rivals, squeal, rush, rain, verge } = this.graph;
    const now = context.currentTime;
    const set = (param: AudioParam, value: number, ease = 0.06): void => {
      param.setTargetAtTime(value, now, ease);
    };
    const car = state.cars[playerIndex];
    const speed = speedOf(car);
    const racing = active && car.holdTime <= 0;
    const waiting = state.phase === 'countdown';
    const revving = waiting ? input.throttle * 16 : Math.abs(forwardSpeedOf(car));
    const throttle = Math.max(input.throttle, car.turboActive ? 1 : 0);
    player.set(engineNote(revving, throttle, car.airborne), racing ? 0.19 : 0, throttle, 0);

    const near = active ? this.nearestRivals(state, playerIndex) : [];
    rivals.forEach((voice, index) => {
      const rival = near[index];
      if (!rival) {
        voice.set({ gear: 0, revs: 0.3 }, 0, 0, 0);
        return;
      }
      const angle = Math.atan2(rival.car.z - car.z, rival.car.x - car.x) - bearing;
      const loudness = (1 - rival.distance / HEARING_DISTANCE) ** 2 * 0.1;
      voice.set(engineNote(speedOf(rival.car), 0.8, rival.car.airborne), loudness, 0.8, Math.sin(angle) * 0.8);
    });

    const sliding = car.drift.direction !== 0 && !car.airborne && active;
    set(squeal.gain.gain, sliding ? 0.2 : car.oilTime > 0 && active ? 0.09 : 0, 0.04);
    set(squeal.filter.frequency, 820 + car.drift.angle * 620 + Math.min(car.drift.charge, 1.2) * 340);
    const boosting = (car.turboActive || car.boostTime > 0) && active;
    set(rush.gain.gain, active ? (boosting ? 0.34 : clamp(speed / 64, 0, 1) ** 2 * 0.1) : 0, boosting ? 0.03 : 0.16);
    set(rush.filter.frequency, boosting ? 1500 : 420 + speed * 7, 0.12);
    set(rain.gain.gain, active ? 0.05 : 0.025, 0.4);
    set(verge.gain.gain, car.onVerge && active && !car.airborne ? clamp(speed / 25, 0, 1) * 0.4 : 0);
  }

  private nearestRivals(state: RaceState, playerIndex: number): { car: CarState; distance: number }[] {
    const player = state.cars[playerIndex];
    return state.cars
      .filter((_, index) => index !== playerIndex)
      .map((car) => ({ car, distance: Math.hypot(car.x - player.x, car.z - player.z) }))
      .filter(({ distance }) => distance < HEARING_DISTANCE)
      .sort((a, b) => a.distance - b.distance)
      .slice(0, RIVAL_VOICES);
  }

  private tone(options: { from: number; to?: number; length: number; volume: number; type?: OscillatorType; delay?: number }): void {
    if (!this.graph || !this.playing) return;
    const { context, effects } = this.graph;
    const { from, to = from, length, volume, type = 'triangle', delay = 0 } = options;
    const start = context.currentTime + delay;
    const oscillator = new OscillatorNode(context, { type, frequency: from });
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, start + length);
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + length);
    oscillator.connect(gain).connect(effects);
    oscillator.start(start);
    oscillator.stop(start + length + 0.02);
  }

  private hiss(options: { from: number; to: number; length: number; volume: number; q?: number; type?: BiquadFilterType }): void {
    if (!this.graph || !this.playing) return;
    const { context, effects, noise } = this.graph;
    const { from, to, length, volume, q = 0.9, type = 'bandpass' } = options;
    const start = context.currentTime;
    const source = new AudioBufferSourceNode(context, { buffer: noise });
    const filter = new BiquadFilterNode(context, { type, frequency: from, Q: q });
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + length);
    const gain = new GainNode(context, { gain: volume });
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + length);
    source.connect(filter).connect(gain).connect(effects);
    source.start(start, Math.random(), length + 0.05);
  }

  private horn(note: number, length: number, volume: number): void {
    this.tone({ from: note, length, volume, type: 'sawtooth' });
    this.tone({ from: note * 1.503, length, volume: volume * 0.5, type: 'triangle' });
  }

  private impact(strength: number): void {
    const force = clamp(strength / 26, 0.12, 1);
    this.tone({ from: 130, to: 42, length: 0.24, volume: force * 0.7, type: 'sine' });
    this.hiss({ from: 2600, to: 380, length: 0.2 + force * 0.14, volume: force * 0.5 });
  }

  click(): void {
    this.tone({ from: 520, to: 780, length: 0.07, volume: 0.13 });
  }

  cheer(level: 1 | 2): void {
    const notes = level === 2 ? [392, 523, 784] : [392, 587];
    notes.forEach((note, index) => this.tone({ from: note, length: 0.2, volume: 0.17, delay: index * 0.055 }));
  }

  handle(events: SimEvent[], playerIndex: number): void {
    if (!this.playing) return;
    for (const event of events) {
      if (event.type === 'count') this.horn(174.6, 0.42, 0.24);
      else if (event.type === 'go') this.horn(349.2, 0.95, 0.3);
      else if (event.type === 'bump' && event.other === playerIndex) this.impact(event.strength);
      else if ('car' in event && event.car === playerIndex) this.handleOwn(event);
    }
  }

  private handleOwn(event: SimEvent): void {
    switch (event.type) {
      case 'wall':
      case 'bump':
      case 'obstacle':
        this.impact(event.strength);
        break;
      case 'crate':
        this.tone({ from: 310, to: 120, length: 0.13, volume: 0.35, type: 'square' });
        this.hiss({ from: 1900, to: 900, length: 0.16, volume: 0.34 });
        break;
      case 'oil':
        this.tone({ from: 260, to: 90, length: 0.5, volume: 0.28, type: 'sine' });
        this.hiss({ from: 700, to: 240, length: 0.5, volume: 0.3, q: 4 });
        break;
      case 'takeoff':
        this.hiss({ from: 380, to: 1700, length: 0.42, volume: 0.26 });
        break;
      case 'landing':
        this.tone({ from: 96, to: 38, length: 0.28, volume: clamp(event.strength / 14, 0.2, 0.9), type: 'sine' });
        this.hiss({ from: 900, to: 260, length: 0.26, volume: 0.3 });
        break;
      case 'splash':
        this.hiss({ from: 1500, to: 300, length: 0.9, volume: 0.75, q: 0.5 });
        break;
      case 'driftBoost':
        this.hiss({ from: 500, to: 2600, length: 0.36, volume: 0.4 });
        this.cheer(event.level);
        break;
      case 'turboStart':
        this.hiss({ from: 260, to: 3200, length: 0.55, volume: 0.55 });
        this.tone({ from: 90, to: 260, length: 0.45, volume: 0.24, type: 'sawtooth' });
        break;
      case 'rescue':
        this.tone({ from: 220, to: 440, length: 0.3, volume: 0.2 });
        break;
      case 'lap':
        this.cheer(event.best && event.lap > 1 ? 2 : 1);
        break;
      case 'finish':
        [392, 523, 659, 784].forEach((note, i) => this.tone({ from: note, length: 0.5, volume: 0.22, delay: i * 0.12 }));
        break;
      default:
        break;
    }
  }
}
