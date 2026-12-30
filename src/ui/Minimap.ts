import type { Entrant } from '../garage/appearance';
import type { Track } from '../sim/track/types';
import type { CarState } from '../sim/types';
import { element } from './dom';

const SIZE = 168;
const PADDING = 14;

function cssColor(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

export class Minimap {
  readonly canvas = element('canvas', { class: 'minimap', 'aria-hidden': 'true' });
  private readonly base = document.createElement('canvas');
  private readonly scale: number;
  private readonly offsetX: number;
  private readonly offsetZ: number;
  private readonly ratio = Math.min(window.devicePixelRatio, 2);
  private readonly height: number;

  constructor(
    track: Track,
    private readonly entrants: Entrant[],
    private readonly playerIndex: number,
  ) {
    const xs = track.main.samples.map((sample) => sample.x);
    const zs = track.main.samples.map((sample) => sample.z);
    const spanX = Math.max(...xs) - Math.min(...xs);
    const spanZ = Math.max(...zs) - Math.min(...zs);
    this.scale = (SIZE - PADDING * 2) / spanX;
    this.height = Math.round(spanZ * this.scale + PADDING * 2);
    this.offsetX = PADDING - Math.min(...xs) * this.scale;
    this.offsetZ = PADDING - Math.min(...zs) * this.scale;
    for (const canvas of [this.canvas, this.base]) {
      canvas.width = SIZE * this.ratio;
      canvas.height = this.height * this.ratio;
    }
    this.canvas.style.aspectRatio = `${SIZE} / ${this.height}`;
    this.drawBase(track);
  }

  private at(x: number, z: number): [number, number] {
    return [x * this.scale + this.offsetX, z * this.scale + this.offsetZ];
  }

  private drawBase(track: Track): void {
    const context = this.base.getContext('2d');
    if (!context) return;
    context.scale(this.ratio, this.ratio);
    context.lineJoin = 'round';
    context.lineCap = 'round';
    const trace = (points: { x: number; z: number }[], closed: boolean, color: string, width: number): void => {
      context.beginPath();
      points.forEach((point, index) => {
        const [x, y] = this.at(point.x, point.z);
        if (index === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      });
      if (closed) context.closePath();
      context.strokeStyle = color;
      context.lineWidth = width;
      context.stroke();
    };
    trace(track.main.samples, true, 'rgba(3, 14, 18, 0.75)', 9);
    context.setLineDash([3, 4]);
    trace(track.shortcut.samples, false, 'rgba(255, 201, 40, 0.75)', 2);
    context.setLineDash([]);
    trace(track.main.samples, true, '#cfe0dc', 3.4);
    const start = track.main.samples[0];
    const [x, y] = this.at(start.x, start.z);
    context.fillStyle = '#ffc928';
    context.fillRect(x - 1.5, y - 6, 3, 12);
  }

  draw(cars: CarState[]): void {
    const context = this.canvas.getContext('2d');
    if (!context) return;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    context.drawImage(this.base, 0, 0);
    context.scale(this.ratio, this.ratio);
    cars.forEach((car, index) => {
      if (index === this.playerIndex) return;
      const [x, y] = this.at(car.x, car.z);
      context.beginPath();
      context.arc(x, y, 3.1, 0, Math.PI * 2);
      context.fillStyle = cssColor(this.entrants[index].car.paint);
      context.fill();
      context.lineWidth = 1.2;
      context.strokeStyle = '#06151a';
      context.stroke();
    });
    const player = cars[this.playerIndex];
    const [x, y] = this.at(player.x, player.z);
    context.translate(x, y);
    context.rotate(player.heading);
    context.beginPath();
    context.moveTo(8, 0);
    context.lineTo(-5.5, 5.4);
    context.lineTo(-2.6, 0);
    context.lineTo(-5.5, -5.4);
    context.closePath();
    context.fillStyle = '#ffc928';
    context.strokeStyle = '#06151a';
    context.lineWidth = 1.8;
    context.stroke();
    context.fill();
  }
}
