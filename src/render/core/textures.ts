import {
  CanvasTexture,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
  type Texture,
} from 'three';
import { nextRandom } from '../../sim/random';

const NOISE_SIZE = 256;

function tilingNoise(cells: number, seed: number): Float32Array {
  const random = { seed };
  const lattice = Array.from({ length: cells * cells }, () => nextRandom(random));
  const values = new Float32Array(NOISE_SIZE * NOISE_SIZE);
  const ease = (t: number): number => t * t * (3 - 2 * t);
  for (let y = 0; y < NOISE_SIZE; y++) {
    for (let x = 0; x < NOISE_SIZE; x++) {
      const u = (x / NOISE_SIZE) * cells;
      const v = (y / NOISE_SIZE) * cells;
      const x0 = Math.floor(u);
      const y0 = Math.floor(v);
      const x1 = (x0 + 1) % cells;
      const y1 = (y0 + 1) % cells;
      const fx = ease(u - x0);
      const fy = ease(v - y0);
      const top = lattice[y0 * cells + x0] * (1 - fx) + lattice[y0 * cells + x1] * fx;
      const bottom = lattice[y1 * cells + x0] * (1 - fx) + lattice[y1 * cells + x1] * fx;
      values[y * NOISE_SIZE + x] = top * (1 - fy) + bottom * fy;
    }
  }
  return values;
}

export function createNoiseTexture(): Texture {
  const broad = [tilingNoise(8, 1), tilingNoise(16, 2), tilingNoise(32, 3)];
  const fine = tilingNoise(128, 4);
  const other = [tilingNoise(12, 5), tilingNoise(24, 6)];
  const data = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 4);
  for (let i = 0; i < NOISE_SIZE * NOISE_SIZE; i++) {
    data[i * 4] = (broad[0][i] * 0.55 + broad[1][i] * 0.3 + broad[2][i] * 0.15) * 255;
    data[i * 4 + 1] = fine[i] * 255;
    data[i * 4 + 2] = (other[0][i] * 0.6 + other[1][i] * 0.4) * 255;
    data[i * 4 + 3] = 255;
  }
  const texture = new DataTexture(data, NOISE_SIZE, NOISE_SIZE, RGBAFormat);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export function createPuffTexture(): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d') as CanvasRenderingContext2D;
  const random = { seed: 9 };
  for (let i = 0; i < 26; i++) {
    const angle = nextRandom(random) * Math.PI * 2;
    const distance = Math.sqrt(nextRandom(random)) * 30;
    const radius = 14 + nextRandom(random) * 18;
    const x = 64 + Math.cos(angle) * distance;
    const y = 64 + Math.sin(angle) * distance;
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, 'rgba(255,255,255,0.2)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
  }
  return new CanvasTexture(canvas);
}
