import { clamp, lerp, smoothstep } from '../../sim/math';
import type { Track } from '../../sim/track/types';

export interface RoadProximity {
  clearance: number;
  y: number;
}

export const SEA_BED = -3;
const QUAY_EDGE = 8;

interface RoadDisc {
  x: number;
  y: number;
  z: number;
  reach: number;
}

function hash(x: number, z: number): number {
  const value = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function valueNoise(x: number, z: number): number {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const fx = smoothstep(0, 1, x - x0);
  const fz = smoothstep(0, 1, z - z0);
  return lerp(
    lerp(hash(x0, z0), hash(x0 + 1, z0), fx),
    lerp(hash(x0, z0 + 1), hash(x0 + 1, z0 + 1), fx),
    fz,
  );
}

function outsideBox(x: number, z: number, x0: number, x1: number, z0: number, z1: number): number {
  const dx = Math.max(x0 - x, x - x1);
  const dz = Math.max(z0 - z, z - z1);
  return dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz);
}

export class Landscape {
  private readonly discs: RoadDisc[];

  constructor(track: Track) {
    const { gap } = track.definition.shortcut;
    const main = track.main.samples.map((sample) => ({
      x: sample.x,
      y: sample.y,
      z: sample.z,
      reach: sample.halfWidth + track.main.verge,
    }));
    const branch = track.shortcut.samples
      .filter((_, index) => {
        const distance = index * track.shortcut.spacing;
        return distance <= gap.from - QUAY_EDGE || distance >= gap.to + QUAY_EDGE;
      })
      .map((sample) => ({
        x: sample.x,
        y: sample.y,
        z: sample.z,
        reach: sample.halfWidth + track.shortcut.verge,
      }));
    this.discs = [...main, ...branch];
  }

  proximity(x: number, z: number): RoadProximity {
    let clearance = Infinity;
    let y = 0;
    for (const disc of this.discs) {
      const distance = Math.hypot(disc.x - x, disc.z - z) - disc.reach;
      if (distance < clearance) {
        clearance = distance;
        y = disc.y;
      }
    }
    return { clearance, y };
  }

  wildness(x: number, z: number): number {
    return smoothstep(-24, -84, z + (valueNoise(x / 40, z / 40) - 0.5) * 30);
  }

  shore(x: number, z: number): number {
    const lagoon = (Math.hypot((x - 24) / 122, (z - 18) / 64) - 1) * 64;
    const basin = outsideBox(x, z, -274, -60, -6, 35);
    const slipway = outsideBox(x, z, -217, -184, 30, 47);
    const dock = Math.min(basin, slipway);
    const coast = Math.min(172 - z, 266 - x, z + 282, x + 352);
    const ragged = (valueNoise(x / 14, z / 14) - 0.5) * 12 * this.wildness(x, z);
    return Math.min(Math.min(lagoon, coast) + ragged, dock);
  }

  height(x: number, z: number, near = this.proximity(x, z)): number {
    const wild = this.wildness(x, z);
    const shore = this.shore(x, z);
    const hills = valueNoise(x / 46 + 9, z / 46) * 13 + valueNoise(x / 17, z / 17) * 3;
    const inland = lerp(1.8, 2 + hills, wild) * smoothstep(-4, lerp(1, 26, wild), shore);
    const natural = shore < 0 ? lerp(inland, SEA_BED, clamp(-shore / lerp(1.5, 9, wild), 0, 1)) : inland;
    const reach = lerp(5, 24, wild);
    return lerp(near.y - 0.4, natural, smoothstep(1.5, 1.5 + reach, near.clearance));
  }
}
