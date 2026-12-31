import { type StreetCorner, streetsThrough } from './streets';
import type { TrackDefinition } from './types';

const SEAFRONT = { x: 0, z: 190, radius: 310, reach: 0.72, steps: 11 };
const GRID_AT = 3;

function seafront(): StreetCorner[] {
  const { x, z, radius, reach, steps } = SEAFRONT;
  return Array.from({ length: steps }, (_, step) => {
    const angle = reach * ((step * 2) / (steps - 1) - 1);
    return { x: x + Math.sin(angle) * radius, z: z - Math.cos(angle) * radius, y: 3, width: 16.5, radius: 0 };
  });
}

export const malecon: TrackDefinition = {
  id: 'malecon',
  laps: 3,
  verge: 2.8,
  points: streetsThrough([
    ...seafront().slice(GRID_AT),
    { x: 242, z: -14, y: 3, width: 15.5, radius: 38 },
    { x: 230, z: 54, y: 3, width: 15, radius: 38 },
    { x: 118, z: 48, y: 3, width: 14.5, radius: 34 },
    { x: 118, z: 136, y: 3, width: 14.5, radius: 43 },
    { x: -16, z: 136, y: 3, width: 14.5, radius: 43 },
    { x: -16, z: 48, y: 3, width: 14.5, radius: 34 },
    { x: -222, z: 66, y: 3, width: 15, radius: 42 },
    { x: -240, z: -20, y: 3, width: 15, radius: 46 },
    ...seafront().slice(0, GRID_AT),
  ]),
  gates: [0, 110, 220, 330, 450, 810, 900, 1000, 1100],
  shortcut: {
    leavesAt: 497,
    joinsAt: 791,
    verge: 1.2,
    points: [
      { x: 144, z: 45, y: 3, width: 9 },
      { x: 94, z: 44, y: 3, width: 8.5 },
      { x: 8, z: 44, y: 3, width: 8.5 },
      { x: -44, z: 46, y: 3, width: 10 },
    ],
    gap: { from: 69, to: 119 },
    minTurbo: 0.5,
    savingDistance: 700,
  },
  ramps: [
    { road: 'main', distance: 1100, length: 10, height: 1.2, lateral: 0, width: 14.5 },
    { road: 'shortcut', distance: 58.5, length: 10.5, height: 1.5, lateral: 0, width: 8.5 },
  ],
  oils: [
    { road: 'main', distance: 420, lateral: 3.4, radius: 2.5 },
    { road: 'main', distance: 636, lateral: -3.2, radius: 2.4 },
    { road: 'main', distance: 850, lateral: 3.2, radius: 2.4 },
    { road: 'main', distance: 965, lateral: -3.4, radius: 2.5 },
  ],
  puddles: [
    { road: 'main', distance: 18, lateral: 4.6, radius: 3 },
    { road: 'main', distance: 90, lateral: 4.6, radius: 3 },
    { road: 'main', distance: 250, lateral: 4.6, radius: 3 },
    { road: 'main', distance: 585, lateral: 3.4, radius: 2.6 },
    { road: 'main', distance: 700, lateral: -3.4, radius: 2.6 },
    { road: 'main', distance: 745, lateral: 3.4, radius: 2.6 },
    { road: 'main', distance: 925, lateral: 3.6, radius: 2.8 },
    { road: 'main', distance: 1035, lateral: -3.8, radius: 2.8 },
  ],
  patches: [
    { kind: 'wash', road: 'main', from: 32, to: 70, lateral: -3.4, width: 10, tide: { period: 9, phase: 0.1, wet: 3 } },
    { kind: 'wash', road: 'main', from: 110, to: 148, lateral: -3.4, width: 10, tide: { period: 9, phase: 0.27, wet: 3 } },
    { kind: 'wash', road: 'main', from: 190, to: 228, lateral: -3.4, width: 10, tide: { period: 9, phase: 0.44, wet: 3 } },
    { kind: 'wash', road: 'main', from: 270, to: 308, lateral: -3.4, width: 10, tide: { period: 9, phase: 0.61, wet: 3 } },
  ],
  obstacles: [
    { kind: 'granite', road: 'main', distance: 670, lateral: 3.8, radius: 1.3, height: 1.2 },
    { kind: 'granite', road: 'main', distance: 880, lateral: 3.8, radius: 1.3, height: 1.2 },
    { kind: 'bollard', road: 'main', distance: 470, lateral: -4.6, radius: 0.7, height: 1.1 },
    { kind: 'bollard', road: 'main', distance: 824, lateral: -4.6, radius: 0.7, height: 1.1 },
    { kind: 'bollard', road: 'main', distance: 1000, lateral: -4.8, radius: 0.7, height: 1.1 },
  ],
  crates: [
    { road: 'main', distance: 60, lateral: 3.6 },
    { road: 'main', distance: 62.5, lateral: 5 },
    { road: 'main', distance: 172, lateral: 4.4 },
    { road: 'main', distance: 174.5, lateral: 5.8 },
    { road: 'main', distance: 400, lateral: -3.2 },
    { road: 'main', distance: 402.5, lateral: -4.4 },
    { road: 'main', distance: 610, lateral: 3.2 },
    { road: 'main', distance: 612.5, lateral: 4.4 },
    { road: 'main', distance: 900, lateral: -3.4 },
    { road: 'main', distance: 902.5, lateral: -2 },
    { road: 'main', distance: 1070, lateral: 3.4 },
    { road: 'main', distance: 1072.5, lateral: 4.8 },
  ],
};
