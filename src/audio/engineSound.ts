import { clamp, lerp } from '../sim/math';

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

export class EngineVoice {
  private readonly low: OscillatorNode;
  private readonly high: OscillatorNode;
  private readonly filter: BiquadFilterNode;
  private readonly gain: GainNode;
  private readonly pan: StereoPannerNode;

  constructor(
    private readonly context: AudioContext,
    output: AudioNode,
    curve: Float32Array<ArrayBuffer>,
    private readonly pitch: number,
  ) {
    this.low = new OscillatorNode(context, { type: 'sawtooth', frequency: 50 });
    this.high = new OscillatorNode(context, { type: 'square', frequency: 101, detune: 7 });
    const highGain = new GainNode(context, { gain: 0.32 });
    const drive = new WaveShaperNode(context, { curve });
    this.filter = new BiquadFilterNode(context, { type: 'lowpass', frequency: 500, Q: 2.2 });
    this.gain = new GainNode(context, { gain: 0 });
    this.pan = new StereoPannerNode(context);
    this.low.connect(drive);
    this.high.connect(highGain).connect(drive);
    drive.connect(this.filter).connect(this.gain).connect(this.pan).connect(output);
    this.low.start();
    this.high.start();
  }

  set(note: EngineNote, volume: number, throttle: number, pan: number): void {
    const now = this.context.currentTime;
    const frequency = lerp(46, 172, note.revs) * this.pitch;
    this.low.frequency.setTargetAtTime(frequency, now, 0.03);
    this.high.frequency.setTargetAtTime(frequency * 1.5, now, 0.03);
    this.filter.frequency.setTargetAtTime(lerp(320, 1500, note.revs) * (0.65 + throttle * 0.5), now, 0.05);
    this.gain.gain.setTargetAtTime(volume * (0.62 + throttle * 0.38), now, 0.05);
    this.pan.pan.setTargetAtTime(clamp(pan, -1, 1), now, 0.05);
  }
}
