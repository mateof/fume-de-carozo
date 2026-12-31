import { lerp, smoothstep } from '../../sim/math';

export const SEA_BED = -3;

export interface RoadProximity {
  clearance: number;
  y: number;
  x: number;
  z: number;
}

export interface SettledPoint {
  x: number;
  z: number;
  near: RoadProximity;
}

export interface Relief {
  wildness(x: number, z: number): number;
  shore(x: number, z: number): number;
  bank?(x: number, z: number): number;
  natural(x: number, z: number, wild: number, shore: number, near: RoadProximity): number;
  settle?(x: number, z: number, near: RoadProximity): SettledPoint;
}

function hash(x: number, z: number): number {
  const value = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

export function valueNoise(x: number, z: number): number {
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

export function outsideBox(x: number, z: number, x0: number, x1: number, z0: number, z1: number): number {
  const dx = Math.max(x0 - x, x - x1);
  const dz = Math.max(z0 - z, z - z1);
  return dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz);
}
