import { PLAYER_SLOT } from '../sim/ai/field';
import type { VehicleId } from '../sim/vehicles';

export const STRIPES = ['none', 'center', 'double', 'cob'] as const;
export const HELMETS = ['plain', 'band', 'halves'] as const;

export type StripeStyle = (typeof STRIPES)[number];
export type HelmetStyle = (typeof HELMETS)[number];

export interface CarAppearance {
  vehicle: VehicleId;
  paint: number;
  stripe: StripeStyle;
  stripePaint: number;
  trim: number;
  number: number;
}

export interface DriverAppearance {
  name: string;
  helmet: HelmetStyle;
  helmetPaint: number;
  helmetAccent: number;
  suit: number;
}

export interface Entrant {
  car: CarAppearance;
  driver: DriverAppearance;
}

const INK = 0x10202a;
const FOAM = 0xf1f0e2;
const MAIZE = 0xffc31f;

export const PLAYER_ENTRANT: Entrant = {
  car: { vehicle: 'lura', paint: MAIZE, stripe: 'center', stripePaint: INK, trim: INK, number: 7 },
  driver: { name: '', helmet: 'band', helmetPaint: FOAM, helmetAccent: 0xff5a2a, suit: INK },
};

export const RIVAL_ENTRANTS: readonly Entrant[] = [
  {
    car: { vehicle: 'tractor', paint: 0xd8322f, stripe: 'double', stripePaint: FOAM, trim: INK, number: 12 },
    driver: { name: 'Uxía', helmet: 'plain', helmetPaint: 0xd8322f, helmetAccent: FOAM, suit: FOAM },
  },
  {
    car: { vehicle: 'centola', paint: 0x1f7fc4, stripe: 'center', stripePaint: FOAM, trim: INK, number: 23 },
    driver: { name: 'Breixo', helmet: 'halves', helmetPaint: FOAM, helmetAccent: 0x1f7fc4, suit: INK },
  },
  {
    car: { vehicle: 'dorna', paint: 0xf0ede0, stripe: 'double', stripePaint: 0x1b9a78, trim: 0x1b9a78, number: 4 },
    driver: { name: 'Sabela', helmet: 'band', helmetPaint: 0x1b9a78, helmetAccent: FOAM, suit: FOAM },
  },
  {
    car: { vehicle: 'carro', paint: 0x2a9d6e, stripe: 'none', stripePaint: FOAM, trim: FOAM, number: 31 },
    driver: { name: 'Roi', helmet: 'plain', helmetPaint: MAIZE, helmetAccent: INK, suit: INK },
  },
  {
    car: { vehicle: 'furgoneta', paint: 0xf07427, stripe: 'double', stripePaint: INK, trim: INK, number: 9 },
    driver: { name: 'Antía', helmet: 'halves', helmetPaint: INK, helmetAccent: 0xf07427, suit: FOAM },
  },
  {
    car: { vehicle: 'pota', paint: 0x7a4fc0, stripe: 'center', stripePaint: 0xf3b6d2, trim: INK, number: 18 },
    driver: { name: 'Brais', helmet: 'band', helmetPaint: 0xf3b6d2, helmetAccent: 0x7a4fc0, suit: INK },
  },
  {
    car: { vehicle: 'motocarro', paint: 0x27333b, stripe: 'cob', stripePaint: 0x5fe0d0, trim: 0x5fe0d0, number: 55 },
    driver: { name: 'Xiana', helmet: 'plain', helmetPaint: 0x5fe0d0, helmetAccent: INK, suit: INK },
  },
];

export const GRID_VEHICLES: readonly VehicleId[] = [
  ...RIVAL_ENTRANTS.slice(0, PLAYER_SLOT),
  PLAYER_ENTRANT,
  ...RIVAL_ENTRANTS.slice(PLAYER_SLOT),
].map(({ car }) => car.vehicle);
