import { Color } from 'three';
import { smoothstep, wrap } from '../../sim/math';
import { pointAt } from '../../sim/track/locate';
import type { Track } from '../../sim/track/types';
import type { Landscape } from './landscape';
import type { LampLook } from './worldPlan';

export interface Lamp {
  x: number;
  y: number;
  z: number;
  lightX: number;
  lightZ: number;
  turn: number;
  height: number;
  color: Color;
  reach: number;
}

const ARM = 3.2;

export function placeLamps(track: Track, landscape: Landscape, look: LampLook): Lamp[] {
  const { main, definition } = track;
  const lamps: Lamp[] = [];
  const count = Math.floor(main.length / look.every);
  for (let i = 0; i < count; i++) {
    const distance = 12 + (i * main.length) / count;
    const side = i % 2 === 0 ? 1 : -1;
    const pose = pointAt(main, distance, 0);
    const lateral = side * (pose.halfWidth + main.verge + 1.1);
    const spot = pointAt(main, distance, lateral);
    if (landscape.proximity(spot.x, spot.z).clearance < 0.6) continue;
    const { shortcut } = definition;
    if (Math.abs(wrap(distance - shortcut.leavesAt, main.length)) < 14) continue;
    const wild = landscape.wildness(spot.x, spot.z);
    const light = pointAt(main, distance, lateral - side * ARM);
    lamps.push({
      x: spot.x,
      y: pose.y,
      z: spot.z,
      lightX: light.x,
      lightZ: light.z,
      turn: Math.atan2(-(light.z - spot.z), light.x - spot.x),
      height: 8.2,
      color: new Color(look.built).lerp(new Color(look.wild), wild * look.wildShare),
      reach: 20,
    });
  }
  return lamps;
}

export function lampLightAt(lamps: Lamp[], x: number, z: number, target: Color): Color {
  target.setRGB(0, 0, 0);
  for (const lamp of lamps) {
    const distance = Math.hypot(lamp.lightX - x, lamp.lightZ - z);
    if (distance > lamp.reach) continue;
    const strength = smoothstep(lamp.reach, 0, distance) ** 1.6;
    target.r += lamp.color.r * strength;
    target.g += lamp.color.g * strength;
    target.b += lamp.color.b * strength;
  }
  return target;
}
