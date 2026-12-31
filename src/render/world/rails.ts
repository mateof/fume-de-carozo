import { BufferGeometry, Float32BufferAttribute, type Material, Mesh } from 'three';
import { isOverWater } from '../../sim/track/ground';
import { placeOnRoad, placeOnShortcut, pointAt } from '../../sim/track/locate';
import type { Road, Track } from '../../sim/track/types';
import { linearColor, PALETTE } from '../core/palette';

export const RAILS = 'rails';

const WALL_HEIGHT = 0.62;
const WALL_WIDTH = 0.42;
const TUBE_RISE = 0.2;
const TUBE_WIDTH = 0.26;
const TUBE_GLOW = 1.35;
const PORT_DASH = 4;

interface Strip {
  positions: number[];
  colors: number[];
  glows: number[];
}

function openAt(track: Track, road: Road, x: number, z: number): boolean {
  if (road === track.main) {
    const place = placeOnShortcut(track, x, z);
    if (!place || isOverWater(track, place)) return false;
    const sample = track.shortcut.samples[place.index];
    return Math.abs(place.lateral) < sample.halfWidth + track.shortcut.verge - 0.05;
  }
  const place = placeOnRoad(track.main, x, z, null);
  const sample = track.main.samples[place.index];
  return Math.abs(place.lateral) < sample.halfWidth + track.main.verge - 0.05;
}

function addQuad(strip: Strip, corners: number[][], color: { r: number; g: number; b: number }, glow: number): void {
  for (const index of [0, 1, 2, 2, 1, 3]) {
    strip.positions.push(...corners[index]);
    strip.colors.push(color.r, color.g, color.b);
    strip.glows.push(glow);
  }
}

function addRail(track: Track, road: Road, side: 1 | -1, strip: Strip): void {
  const concrete = linearColor(PALETTE.granite, 0.9);
  const tube = linearColor(side < 0 ? PALETTE.port : PALETTE.starboard);
  const count = road.closed ? road.samples.length : road.samples.length - 1;
  for (let i = 0; i < count; i++) {
    const from = i * road.spacing;
    const to = from + road.spacing;
    const inner = (distance: number, offset: number, rise: number): number[] => {
      const { halfWidth } = pointAt(road, distance, 0);
      const spot = pointAt(road, distance, side * (halfWidth + road.verge + offset));
      return [spot.x, spot.y + rise, spot.z];
    };
    const [x, , z] = inner(from + road.spacing / 2, 0, 0);
    const water = road.name === 'shortcut' && isOverWater(track, { road: 'shortcut', index: i, distance: from + 1, lateral: 0 });
    if (water || openAt(track, road, x, z)) continue;

    const profile = [
      [0, -0.3],
      [0, WALL_HEIGHT],
      [WALL_WIDTH, WALL_HEIGHT],
      [WALL_WIDTH, -1.5],
    ];
    const lit = side > 0 || i % PORT_DASH !== 0;
    const tubeProfile = [
      [0.02, WALL_HEIGHT + 0.02],
      [0.02, WALL_HEIGHT + TUBE_RISE],
      [TUBE_WIDTH, WALL_HEIGHT + TUBE_RISE],
      [TUBE_WIDTH, WALL_HEIGHT + 0.02],
    ];
    const extrude = (points: number[][], color: typeof tube, glow: number): void => {
      for (let edge = 0; edge < points.length - 1; edge++) {
        const [startOffset, startRise] = points[edge];
        const [endOffset, endRise] = points[edge + 1];
        const corners = [
          inner(from, startOffset, startRise),
          inner(to, startOffset, startRise),
          inner(from, endOffset, endRise),
          inner(to, endOffset, endRise),
        ];
        addQuad(strip, side > 0 ? [corners[1], corners[0], corners[3], corners[2]] : corners, color, glow);
      }
    };
    extrude(profile, concrete, 0);
    if (lit) extrude(tubeProfile, tube, TUBE_GLOW);
  }
}

export function createRails(track: Track, material: Material): Mesh {
  const strip: Strip = { positions: [], colors: [], glows: [] };
  for (const road of [track.main, track.shortcut]) {
    addRail(track, road, -1, strip);
    addRail(track, road, 1, strip);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(strip.positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(strip.colors, 3));
  geometry.setAttribute('glow', new Float32BufferAttribute(strip.glows, 1));
  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry, material);
  mesh.name = RAILS;
  mesh.receiveShadow = true;
  return mesh;
}
