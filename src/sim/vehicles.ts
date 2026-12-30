export const VEHICLES = [
  'lura',
  'centola',
  'tractor',
  'tractorino',
  'carretilla',
  'elevadora',
  'carro',
  'furgoneta',
  'dorna',
  'horreo',
  'motocarro',
  'pota',
] as const;

export type VehicleId = (typeof VEHICLES)[number];

export interface VehicleSpec {
  topSpeed: number;
  acceleration: number;
  turn: number;
  driftTurn: number;
  driftCharge: number;
  brake: number;
  turboSpeed: number;
  turboDrain: number;
  turboRecharge: number;
  offroad: number;
  mass: number;
  wetHold: number;
  snowHold: number;
}

const REFERENCE: VehicleSpec = {
  topSpeed: 1,
  acceleration: 1,
  turn: 1,
  driftTurn: 1,
  driftCharge: 1,
  brake: 1,
  turboSpeed: 1,
  turboDrain: 1,
  turboRecharge: 1,
  offroad: 1,
  mass: 1,
  wetHold: 1,
  snowHold: 1,
};

export const VEHICLE_SPECS: Record<VehicleId, VehicleSpec> = {
  lura: REFERENCE,
  centola: { ...REFERENCE, topSpeed: 1.035, acceleration: 0.8, turboSpeed: 0.94, turboDrain: 1.1, mass: 1.1 },
  tractor: { ...REFERENCE, topSpeed: 0.975, acceleration: 1.45, turn: 0.94, driftTurn: 0.94, offroad: 1.5, mass: 1.7, snowHold: 2 },
  tractorino: { ...REFERENCE, topSpeed: 0.982, turn: 1.2, driftTurn: 1.15, brake: 1.15, turboSpeed: 0.97, turboDrain: 1.1, offroad: 1.2, mass: 0.85, snowHold: 1.4 },
  carretilla: { ...REFERENCE, topSpeed: 1.012, acceleration: 1.5, turn: 1.04, turboSpeed: 0.92, turboDrain: 1.2, mass: 0.55 },
  elevadora: { ...REFERENCE, topSpeed: 0.972, acceleration: 1.3, turn: 1.25, driftTurn: 1.25, brake: 1.2, turboSpeed: 0.98, turboDrain: 1.1, mass: 1.4, wetHold: 1.4 },
  carro: { ...REFERENCE, topSpeed: 0.974, acceleration: 0.8, turboSpeed: 1.06, turboDrain: 0.8, mass: 1.5 },
  furgoneta: { ...REFERENCE, topSpeed: 1.035, turn: 0.85, driftTurn: 0.88, brake: 0.85, mass: 1.3 },
  dorna: { ...REFERENCE, acceleration: 0.8, turn: 1.08, driftTurn: 1.05, wetHold: 2.2, mass: 0.95 },
  horreo: { ...REFERENCE, topSpeed: 1.015, acceleration: 0.65, turn: 0.91, driftTurn: 0.91, brake: 0.9, turboDrain: 0.7, mass: 2.2 },
  motocarro: { ...REFERENCE, topSpeed: 1.012, acceleration: 1.3, turn: 1.1, driftTurn: 1.08, turboSpeed: 0.93, turboDrain: 1.2, mass: 0.65 },
  pota: { ...REFERENCE, topSpeed: 0.992, turn: 0.9, driftTurn: 1.06, driftCharge: 1.3, turboSpeed: 1.04, turboDrain: 0.9, wetHold: 0.8 },
};
