import type { Track } from '../sim/track/types';

const PADDING = 14;

export interface TrackMap {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  ratio: number;
  at(x: number, z: number): [number, number];
}

export function createTrackMap(
  track: Track,
  width: number,
  canvas = document.createElement('canvas'),
  tallest = Infinity,
): TrackMap {
  const ratio = Math.min(window.devicePixelRatio, 2);
  const xs = track.main.samples.map((sample) => sample.x);
  const zs = track.main.samples.map((sample) => sample.z);
  const spanX = Math.max(...xs) - Math.min(...xs);
  const spanZ = Math.max(...zs) - Math.min(...zs);
  const scale = Math.min((width - PADDING * 2) / spanX, (tallest - PADDING * 2) / spanZ);
  const height = Math.round(spanZ * scale + PADDING * 2);
  const left = (width - spanX * scale) / 2;
  const at = (x: number, z: number): [number, number] => [
    (x - Math.min(...xs)) * scale + left,
    (z - Math.min(...zs)) * scale + PADDING,
  ];
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  const map = { canvas, width, height, ratio, at };
  drawRoads(track, map);
  return map;
}

function drawRoads(track: Track, { canvas, ratio, at }: TrackMap): void {
  const context = canvas.getContext('2d');
  if (!context) return;
  context.scale(ratio, ratio);
  context.lineJoin = 'round';
  context.lineCap = 'round';
  const trace = (points: { x: number; z: number }[], closed: boolean, color: string, width: number): void => {
    context.beginPath();
    points.forEach((point, index) => {
      const [x, y] = at(point.x, point.z);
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
  const [x, y] = at(start.x, start.z);
  context.fillStyle = '#ffc928';
  context.fillRect(x - 1.5, y - 6, 3, 12);
}
