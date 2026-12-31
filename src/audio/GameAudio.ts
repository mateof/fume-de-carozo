import { clamp } from '../sim/math';
import type { Track } from '../sim/track/types';
import type { CarInput, CarState, RaceState, SimEvent } from '../sim/types';
import { forwardSpeedOf, speedOf } from '../sim/vehicle';
import { ambienceAt, WeatherNoises } from './ambience';
import { CourseNoises, isOnLooseGround } from './courseNoises';
import { EngineVoice, noteOf } from './engineSound';
import type { HissOptions, Instrument, ToneOptions } from './sounds';
import { axleStrain, VehicleNoises } from './vehicleNoises';

const RIVAL_VOICES = 2;
const HEARING_DISTANCE = 42;
const NOISE_SECONDS = 2;
const LONGEST_STEP = 0.1;
const CLEAN_LEVEL = 0.8;

type NoiseBand = { type: BiquadFilterType; frequency: number; q: number };

interface NoiseLoop {
  gain: GainNode;
  filter: BiquadFilterNode;
}

interface Graph {
  context: AudioContext;
  master: GainNode;
  effects: GainNode;
  air: BiquadFilterNode;
  axle: NoiseLoop & { note: OscillatorNode };
  noise: AudioBuffer;
  player: EngineVoice;
  rivals: EngineVoice[];
  squeal: NoiseLoop;
  rush: NoiseLoop;
  rain: NoiseLoop;
  verge: NoiseLoop;
  wind: NoiseLoop;
  crunch: NoiseLoop;
}

function noiseBuffer(context: AudioContext): AudioBuffer {
  const buffer = context.createBuffer(1, context.sampleRate * NOISE_SECONDS, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function driveCurve(): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(257);
  for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh((i / 128 - 1) * 1.9);
  return curve;
}

export function ceilingCurve(): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(1025);
  for (let i = 0; i < curve.length; i++) {
    const level = i / 512 - 1;
    const over = Math.max(0, Math.abs(level) - CLEAN_LEVEL);
    curve[i] = Math.sign(level) * (Math.min(Math.abs(level), CLEAN_LEVEL) + over * 0.7);
  }
  return curve;
}

export class GameAudio implements Instrument {
  private graph: Graph | null = null;
  private volume = 0.7;
  private muted = false;
  private failed = false;
  private away = false;
  private awake = true;
  private heardAt = 0;
  private readonly weather = new WeatherNoises(this);
  private readonly course = new CourseNoises(this);
  private readonly playerNoises = new VehicleNoises(this);
  private readonly rivalNoises = new WeakMap<CarState, VehicleNoises>();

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
    const air = new BiquadFilterNode(context, { type: 'lowpass', frequency: 20000, Q: 0.4 });
    const ceiling = new WaveShaperNode(context, { curve: ceilingCurve() });
    master.connect(air).connect(limiter).connect(ceiling).connect(context.destination);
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
    const axleNote = new OscillatorNode(context, { type: 'sawtooth', frequency: 540 });
    const axleFilter = new BiquadFilterNode(context, { type: 'bandpass', frequency: 1080, Q: 6 });
    const axleGain = new GainNode(context, { gain: 0 });
    axleNote.connect(axleFilter).connect(axleGain).connect(master);
    axleNote.start();
    return {
      context,
      master,
      air,
      axle: { note: axleNote, filter: axleFilter, gain: axleGain },
      effects,
      noise,
      player: new EngineVoice(context, master, curve),
      rivals: Array.from({ length: RIVAL_VOICES }, () => new EngineVoice(context, master, curve)),
      squeal: loop({ type: 'bandpass', frequency: 1100, q: 5 }),
      rush: loop({ type: 'bandpass', frequency: 700, q: 0.8 }),
      rain: loop({ type: 'lowpass', frequency: 950, q: 0.3 }),
      verge: loop({ type: 'lowpass', frequency: 240, q: 1 }),
      wind: loop({ type: 'bandpass', frequency: 520, q: 7 }),
      crunch: loop({ type: 'bandpass', frequency: 1900, q: 1.4 }),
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

  update(
    track: Track,
    state: RaceState,
    playerIndex: number,
    input: CarInput,
    active: boolean,
    bearing: number,
  ): void {
    if (!this.graph || !this.playing) return;
    const { context, player, rivals, squeal, rush, rain, verge, wind, crunch, air, axle } = this.graph;
    const now = context.currentTime;
    const elapsed = clamp(now - this.heardAt, 0, LONGEST_STEP);
    this.heardAt = now;
    const set = (param: AudioParam, value: number, ease = 0.06): void => {
      param.setTargetAtTime(value, now, ease);
    };
    const car = state.cars[playerIndex];
    const speed = speedOf(car);
    const racing = active && car.holdTime <= 0;
    const waiting = state.phase === 'countdown';
    const revving = waiting ? input.throttle * 16 : Math.abs(forwardSpeedOf(car));
    const throttle = Math.max(input.throttle, car.turboActive ? 1 : 0);
    player.become(car.vehicle);
    player.set(noteOf(car.vehicle, revving, throttle, car.airborne), racing ? 0.19 : 0, throttle, 0);

    this.playerNoises.update(car, throttle, racing ? 1 : 0, elapsed);
    let strain = racing ? axleStrain(car) : 0;

    const near = active ? this.nearestRivals(state, playerIndex) : [];
    rivals.forEach((voice, index) => {
      const rival = near[index];
      if (!rival) {
        voice.set({ gear: 0, revs: 0.3 }, 0, 0, 0);
        return;
      }
      const { vehicle, airborne } = rival.car;
      const angle = Math.atan2(rival.car.z - car.z, rival.car.x - car.x) - bearing;
      const loudness = (1 - rival.distance / HEARING_DISTANCE) ** 2 * 0.1;
      voice.become(vehicle);
      voice.set(noteOf(vehicle, speedOf(rival.car), 0.8, airborne), loudness, 0.8, Math.sin(angle) * 0.8);
      const closeness = loudness * 5;
      this.noisesOf(rival.car).update(rival.car, 0.8, closeness, elapsed);
      strain = Math.max(strain, axleStrain(rival.car) * closeness);
    });
    set(axle.gain.gain, strain * 0.05, 0.09);
    set(axle.note.frequency, 500 + speed * 2.4 + strain * 60 + Math.sin(now * 5.3) * 16, 0.05);

    const sliding = car.drift.direction !== 0 && !car.airborne && active;
    set(squeal.gain.gain, sliding ? 0.2 : car.oilTime > 0 && active ? 0.09 : 0, 0.04);
    set(squeal.filter.frequency, 820 + car.drift.angle * 620 + Math.min(car.drift.charge, 1.2) * 340);
    const boosting = (car.turboActive || car.boostTime > 0) && active;
    set(rush.gain.gain, active ? (boosting ? 0.34 : clamp(speed / 64, 0, 1) ** 2 * 0.1) : 0, boosting ? 0.03 : 0.16);
    set(rush.filter.frequency, boosting ? 1500 : 420 + speed * 7, 0.12);
    const ambience = ambienceAt(state, speed);
    set(rain.gain.gain, active ? ambience.bed : ambience.bedAway, 0.4);
    set(rain.filter.frequency, ambience.bedPitch, 0.4);
    set(wind.gain.gain, active ? ambience.wind : ambience.wind * 0.4, 0.2);
    set(wind.filter.frequency, ambience.windPitch, 0.25);
    set(crunch.gain.gain, active && !car.airborne ? ambience.crunch : 0);
    set(air.frequency, ambience.openness, 0.4);
    if (active) {
      this.weather.update(track, state, car, speed);
      this.course.update(state, car);
    }
    set(verge.gain.gain, active && isOnLooseGround(state, car) ? clamp(speed / 25, 0, 1) * 0.4 : 0);
  }

  private noisesOf(rival: CarState): VehicleNoises {
    const known = this.rivalNoises.get(rival);
    if (known) return known;
    const noises = new VehicleNoises(this);
    this.rivalNoises.set(rival, noises);
    return noises;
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

  tone(options: ToneOptions): void {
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
    oscillator.onended = () => gain.disconnect();
    oscillator.start(start);
    oscillator.stop(start + length + 0.02);
  }

  hiss(options: HissOptions): void {
    if (!this.graph || !this.playing) return;
    const { context, effects, noise } = this.graph;
    const { from, to, length, volume, q = 0.9, type = 'bandpass', delay = 0 } = options;
    const start = context.currentTime + delay;
    const source = new AudioBufferSourceNode(context, { buffer: noise, loop: length > NOISE_SECONDS / 2 });
    const filter = new BiquadFilterNode(context, { type, frequency: from, Q: q });
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + length);
    const gain = new GainNode(context, { gain: volume });
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + length);
    source.connect(filter).connect(gain).connect(effects);
    source.onended = () => gain.disconnect();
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
