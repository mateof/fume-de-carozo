import type { Entrant } from '../../../garage/appearance';
import type { VehicleId } from '../../../sim/vehicles';
import { carretilla } from './carretilla';
import { carro } from './carro';
import { centola } from './centola';
import { dorna } from './dorna';
import { elevadora } from './elevadora';
import { furgoneta } from './furgoneta';
import { horreo } from './horreo';
import { lura } from './lura';
import { motocarro } from './motocarro';
import { pota } from './pota';
import { tractor } from './tractor';
import { tractorino } from './tractorino';
import type { VehicleBuilder, VehicleModel } from './vehicleModel';

const BUILDERS: Record<VehicleId, VehicleBuilder> = {
  lura,
  centola,
  tractor,
  tractorino,
  carretilla,
  elevadora,
  carro,
  furgoneta,
  dorna,
  horreo,
  motocarro,
  pota,
};

export function buildVehicle(entrant: Entrant): VehicleModel {
  return BUILDERS[entrant.car.vehicle](entrant);
}
