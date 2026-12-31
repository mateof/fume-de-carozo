import { PLAYER_SLOT } from '../sim/ai/field';
import { type VehicleId, VEHICLES } from '../sim/vehicles';
import { type Entrant, PLAYER_ENTRANT, RIVAL_ENTRANTS } from './appearance';
import { lookAlike, PAINTS } from './paints';

const SPARE_NUMBER = 77;
const SPARE_PAINT = { paint: PAINTS.turquoise, stripePaint: PAINTS.black };

function makeRoom(rival: Entrant, player: Entrant, spare: VehicleId): Entrant {
  const car = { ...rival.car };
  if (car.vehicle === player.car.vehicle) car.vehicle = spare;
  if (car.number === player.car.number) car.number = SPARE_NUMBER;
  if (lookAlike(car.paint, player.car.paint)) Object.assign(car, SPARE_PAINT);
  return { ...rival, car };
}

export function gridWith(player: Entrant): Entrant[] {
  const taken = new Set([player, PLAYER_ENTRANT, ...RIVAL_ENTRANTS].map(({ car }) => car.vehicle));
  const spare = VEHICLES.find((vehicle) => !taken.has(vehicle)) ?? PLAYER_ENTRANT.car.vehicle;
  const grid = RIVAL_ENTRANTS.map((rival) => makeRoom(rival, player, spare));
  grid.splice(PLAYER_SLOT, 0, player);
  return grid;
}

export function vehiclesOf(entrants: readonly Entrant[]): VehicleId[] {
  return entrants.map(({ car }) => car.vehicle);
}
