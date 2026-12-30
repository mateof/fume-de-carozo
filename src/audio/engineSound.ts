import { clamp, lerp } from '../sim/math';
import type { VehicleId } from '../sim/vehicles';
import { ENGINE_SOUNDS, ENGINES } from './engines';

const FASTEST = 66;

const GEAR_TOPS = [13, 23, 33, 43, 52, 70];

export interface EngineNote {
  gear: number;
  revs: number;
}

export function engineNote(speed: number, throttle: number, airborne: boolean): EngineNote {
  const pace = Math.max(0, speed);
  const gear = GEAR_TOPS.findIndex((top) => pace < top);
  const index = gear === -1 ? GEAR_TOPS.length - 1 : gear;
  const from = index === 0 ? 0 : GEAR_TOPS[index - 1] * 0.72;
  const share = clamp((pace - from) / (GEAR_TOPS[index] - from), 0, 1);
  const base = index === 0 ? lerp(0.22, 1, share) : lerp(0.48, 1, share);
  const free = airborne && throttle > 0 ? 0.18 : 0;
  return { gear: index, revs: clamp(base + free + throttle * 0.04, 0.2, 1.15) };
}

export function noteOf(vehicle: VehicleId, speed: number, throttle: number, airborne: boolean): EngineNote {
  const { geared } = ENGINE_SOUNDS[ENGINES[vehicle].family];
  if (geared) return engineNote(speed, throttle, airborne);
  const free = airborne && throttle > 0 ? 0.12 : 0;
  return { gear: 0, revs: clamp(0.08 + Math.max(0, speed) / FASTEST + free + throttle * 0.04, 0.08, 1.15) };
}

export class EngineVoice {
  private readonly low: OscillatorNode;
  private readonly high: OscillatorNode;
  private readonly pulse: OscillatorNode;
  private readonly highGain: GainNode;
  private readonly pulseDepth: GainNode;
  private readonly beat: GainNode;
  private readonly filter: BiquadFilterNode;
  private readonly gain: GainNode;
  private readonly pan: StereoPannerNode;
  private vehicle: VehicleId | null = null;

  constructor(
    private readonly context: AudioContext,
    output: AudioNode,
    curve: Float32Array<ArrayBuffer>,
  ) {
    this.low = new OscillatorNode(context, { type: 'sawtooth', frequency: 50 });
    this.high = new OscillatorNode(context, { type: 'square', frequency: 101, detune: 7 });
    this.pulse = new OscillatorNode(context, { type: 'sawtooth', frequency: 12 });
    this.highGain = new GainNode(context, { gain: 0.32 });
    this.pulseDepth = new GainNode(context, { gain: 0 });
    this.beat = new GainNode(context, { gain: 1 });
    const drive = new WaveShaperNode(context, { curve });
    this.filter = new BiquadFilterNode(context, { type: 'lowpass', frequency: 500, Q: 2.2 });
    this.gain = new GainNode(context, { gain: 0 });
    this.pan = new StereoPannerNode(context);
    this.low.connect(drive);
    this.high.connect(this.highGain).connect(drive);
    this.pulse.connect(this.pulseDepth).connect(this.beat.gain);
    drive.connect(this.filter).connect(this.beat).connect(this.gain).connect(this.pan).connect(output);
    this.low.start();
    this.high.start();
    this.pulse.start();
  }

  become(vehicle: VehicleId): void {
    if (vehicle === this.vehicle) return;
    this.vehicle = vehicle;
    const sound = ENGINE_SOUNDS[ENGINES[vehicle].family];
    const now = this.context.currentTime;
    this.low.type = sound.low;
    this.high.type = sound.high;
    this.highGain.gain.setTargetAtTime(sound.highShare, now, 0.03);
    this.filter.Q.setTargetAtTime(sound.resonance, now, 0.03);
    this.pulseDepth.gain.setTargetAtTime(sound.pulse / 2, now, 0.03);
    this.beat.gain.setTargetAtTime(1 - sound.pulse / 2, now, 0.03);
  }

  set(note: EngineNote, volume: number, throttle: number, pan: number): void {
    const now = this.context.currentTime;
    const { family, pitch } = ENGINES[this.vehicle ?? 'lura'];
    const sound = ENGINE_SOUNDS[family];
    const frequency = lerp(sound.idle, sound.top, note.revs) * pitch;
    this.low.frequency.setTargetAtTime(frequency, now, 0.03);
    this.high.frequency.setTargetAtTime(frequency * sound.interval, now, 0.03);
    this.pulse.frequency.setTargetAtTime(frequency * sound.pulseRate, now, 0.03);
    const brightness = lerp(sound.darkest, sound.brightest, note.revs) * (0.65 + throttle * 0.5);
    this.filter.frequency.setTargetAtTime(brightness, now, 0.05);
    this.gain.gain.setTargetAtTime(volume * sound.loudness * (0.62 + throttle * 0.38), now, 0.05);
    this.pan.pan.setTargetAtTime(clamp(pan, -1, 1), now, 0.05);
  }
}
