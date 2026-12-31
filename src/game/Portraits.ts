import type { Entrant } from '../garage/appearance';
import { type VehicleId, VEHICLES } from '../sim/vehicles';

type Draw = (entrant: Entrant, canvas: HTMLCanvasElement) => void;

const lookOf = ({ car, driver }: Entrant): string => JSON.stringify([{ ...car, vehicle: '' }, { ...driver, name: '' }]);

export class Portraits {
  private readonly pending = new Set<VehicleId>();
  private look = '';
  private chosen = '';

  constructor(
    private readonly draw: Draw,
    private readonly menu: HTMLCanvasElement,
    private readonly strip: Record<VehicleId, HTMLCanvasElement>,
  ) {}

  drawChosen(entrant: Entrant): void {
    const chosen = entrant.car.vehicle + lookOf(entrant);
    if (chosen === this.chosen) return;
    this.chosen = chosen;
    this.draw(entrant, this.menu);
  }

  drawNext(entrant: Entrant): void {
    const look = lookOf(entrant);
    if (look !== this.look) {
      this.look = look;
      VEHICLES.forEach((vehicle) => this.pending.add(vehicle));
    }
    const [next] = this.pending;
    if (next === undefined) return;
    this.pending.delete(next);
    this.draw({ ...entrant, car: { ...entrant.car, vehicle: next } }, this.strip[next]);
  }
}
