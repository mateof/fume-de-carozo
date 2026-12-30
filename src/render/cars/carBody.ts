import { BufferGeometry, Float32BufferAttribute } from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BodyShape, StripeStyle } from '../../garage/appearance';

export interface BodyPlan {
  stations: Station[];
  cockpit: number;
  fenderReach: number;
  frontWheel: number;
  rearWheel: number;
  wheelTrack: number;
  wing: { x: number; width: number; height: number; depth: number };
}

interface Station {
  x: number;
  width: number;
  bottom: number;
  shoulder: number;
  topWidth: number;
  top: number;
}

const station = (
  x: number,
  width: number,
  bottom: number,
  shoulder: number,
  topWidth: number,
  top: number,
): Station => ({ x, width, bottom, shoulder, topWidth, top });

export const BODY_PLANS: Record<BodyShape, BodyPlan> = {
  gamela: {
    stations: [
      station(-2.12, 0.78, 0.34, 0.66, 0.62, 0.78),
      station(-1.7, 0.92, 0.24, 0.74, 0.76, 0.9),
      station(-0.7, 0.9, 0.2, 0.74, 0.72, 0.94),
      station(0.3, 0.84, 0.2, 0.68, 0.66, 0.86),
      station(1.3, 0.88, 0.22, 0.6, 0.68, 0.72),
      station(1.95, 0.8, 0.28, 0.5, 0.6, 0.58),
      station(2.14, 0.66, 0.34, 0.44, 0.5, 0.48),
    ],
    cockpit: -0.42,
    fenderReach: 0.3,
    frontWheel: 1.28,
    rearWheel: -1.32,
    wheelTrack: 0.9,
    wing: { x: -2.02, width: 1.9, height: 1.12, depth: 0.42 },
  },
  lura: {
    stations: [
      station(-2.14, 0.5, 0.4, 0.68, 0.36, 0.82),
      station(-1.6, 0.76, 0.24, 0.72, 0.54, 0.96),
      station(-0.7, 0.8, 0.2, 0.68, 0.56, 0.96),
      station(0.2, 0.68, 0.2, 0.6, 0.48, 0.82),
      station(1.2, 0.54, 0.22, 0.54, 0.38, 0.68),
      station(1.9, 0.4, 0.28, 0.46, 0.26, 0.54),
      station(2.24, 0.2, 0.36, 0.42, 0.12, 0.45),
    ],
    cockpit: -0.55,
    fenderReach: 0.34,
    frontWheel: 1.3,
    rearWheel: -1.34,
    wheelTrack: 0.9,
    wing: { x: -2.08, width: 1.72, height: 1.2, depth: 0.36 },
  },
  centola: {
    stations: [
      station(-2.04, 0.7, 0.36, 0.72, 0.5, 0.86),
      station(-1.5, 0.98, 0.24, 0.8, 0.74, 1),
      station(-0.6, 0.94, 0.2, 0.76, 0.66, 1),
      station(0.3, 0.86, 0.2, 0.68, 0.62, 0.86),
      station(1.15, 0.96, 0.22, 0.64, 0.66, 0.74),
      station(1.75, 0.86, 0.28, 0.52, 0.56, 0.6),
      station(2.06, 0.5, 0.34, 0.44, 0.36, 0.48),
    ],
    cockpit: -0.36,
    fenderReach: 0.38,
    frontWheel: 1.2,
    rearWheel: -1.26,
    wheelTrack: 0.94,
    wing: { x: -1.94, width: 1.5, height: 1.24, depth: 0.5 },
  },
};

const RINGS = 26;
const CREASE = 0.7;

function sampleStation(stations: Station[], share: number): Station {
  const position = share * (stations.length - 1);
  const index = Math.min(Math.floor(position), stations.length - 2);
  const t = position - index;
  const at = (offset: number): Station => stations[Math.min(Math.max(index + offset, 0), stations.length - 1)];
  const curve = (key: keyof Station): number => {
    const [a, b, c, d] = [at(-1)[key], at(0)[key], at(1)[key], at(2)[key]];
    return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  };
  return station(curve('x'), curve('width'), curve('bottom'), curve('shoulder'), curve('topWidth'), curve('top'));
}

function profile(s: Station): [y: number, z: number][] {
  const crown = s.top + 0.035;
  const right: [number, number][] = [
    [s.bottom, s.width * 0.86],
    [s.bottom + 0.1, s.width],
    [s.shoulder, s.width],
    [(s.shoulder + s.top) / 2 + 0.05, (s.width + s.topWidth) / 2 + 0.05],
    [s.top, s.topWidth],
    [s.top + 0.02, s.topWidth * 0.62],
    [crown, s.topWidth * 0.3],
    [crown, 0],
  ];
  const left = right.slice(0, -1).map(([y, z]): [number, number] => [y, -z]);
  return [...left, ...right.reverse()];
}

const CENTER_PANELS = new Set([6, 7]);
const DOUBLE_PANELS = new Set([5, 8]);

export function stripePanels(style: StripeStyle): (ring: number, panel: number) => boolean {
  if (style === 'center') return (_, panel) => CENTER_PANELS.has(panel);
  if (style === 'double') return (_, panel) => DOUBLE_PANELS.has(panel);
  if (style === 'cob') return (ring, panel) => panel >= 4 && panel <= 9 && (ring + panel) % 2 === 0;
  return () => false;
}

export function loftBody(plan: BodyPlan, paint: (ring: number, panel: number) => [number, number, number]): BufferGeometry {
  const rings = Array.from({ length: RINGS + 1 }, (_, i) => {
    const s = sampleStation(plan.stations, i / RINGS);
    return profile(s).map(([y, z]) => [s.x, y, z]);
  });
  const positions: number[] = [];
  const colors: number[] = [];
  const add = (points: number[][], color: [number, number, number]): void => {
    for (const point of points) {
      positions.push(...point);
      colors.push(...color);
    }
  };
  const panels = rings[0].length - 1;
  for (let ring = 0; ring < RINGS; ring++) {
    for (let panel = 0; panel < panels; panel++) {
      const a = rings[ring][panel];
      const b = rings[ring][panel + 1];
      const c = rings[ring + 1][panel];
      const d = rings[ring + 1][panel + 1];
      add([a, b, c, c, b, d], paint(ring, panel));
    }
  }
  for (const [ring, flip] of [[0, true], [RINGS, false]] as const) {
    const cap = rings[ring];
    for (let i = 1; i < cap.length - 1; i++) {
      const triangle = flip ? [cap[0], cap[i + 1], cap[i]] : [cap[0], cap[i], cap[i + 1]];
      add(triangle, paint(ring, 0));
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setAttribute('glow', new Float32BufferAttribute(new Float32Array(positions.length / 3), 1));
  return toCreasedNormals(geometry, CREASE);
}
