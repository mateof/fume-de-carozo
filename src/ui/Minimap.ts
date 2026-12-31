import type { Entrant } from '../garage/appearance';
import { cssPaint } from '../garage/paints';
import type { Track } from '../sim/track/types';
import type { CarState } from '../sim/types';
import { element } from './dom';
import { createTrackMap, type TrackMap } from './trackMap';

const SIZE = 168;

export class Minimap {
  readonly canvas = element('canvas', { class: 'minimap', 'aria-hidden': 'true' });
  private track!: Track;
  private map!: TrackMap;

  constructor(
    track: Track,
    public entrants: readonly Entrant[],
    private readonly playerIndex: number,
  ) {
    this.follow(track);
  }

  follow(track: Track): void {
    if (track === this.track) return;
    this.track = track;
    this.map = createTrackMap(track, SIZE);
    this.canvas.width = this.map.canvas.width;
    this.canvas.height = this.map.canvas.height;
    this.canvas.style.aspectRatio = `${SIZE} / ${this.map.height}`;
  }

  draw(cars: CarState[]): void {
    const context = this.canvas.getContext('2d');
    if (!context) return;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    context.drawImage(this.map.canvas, 0, 0);
    context.scale(this.map.ratio, this.map.ratio);
    cars.forEach((car, index) => {
      if (index === this.playerIndex) return;
      const [x, y] = this.map.at(car.x, car.z);
      context.beginPath();
      context.arc(x, y, 3.1, 0, Math.PI * 2);
      context.fillStyle = cssPaint(this.entrants[index].car.paint);
      context.fill();
      context.lineWidth = 1.2;
      context.strokeStyle = '#06151a';
      context.stroke();
    });
    const player = cars[this.playerIndex];
    const [x, y] = this.map.at(player.x, player.z);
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
