import { lerp, smoothstep } from '../../sim/math';
import type { Track } from '../../sim/track/types';
import type { Relief, RoadProximity, SettledPoint } from './relief';

const QUAY_EDGE = 8;
const CELL = 16;

interface RoadDisc {
  x: number;
  y: number;
  z: number;
  reach: number;
}

class DiscGrid {
  private readonly x0: number;
  private readonly z0: number;
  private readonly columns: number;
  private readonly rows: number;
  private readonly cells: number[][];
  private readonly widest: number;

  constructor(private readonly discs: RoadDisc[]) {
    const xs = discs.map(({ x }) => x);
    const zs = discs.map(({ z }) => z);
    this.x0 = Math.min(...xs);
    this.z0 = Math.min(...zs);
    this.columns = Math.floor((Math.max(...xs) - this.x0) / CELL) + 1;
    this.rows = Math.floor((Math.max(...zs) - this.z0) / CELL) + 1;
    this.widest = Math.max(...discs.map(({ reach }) => reach));
    this.cells = Array.from({ length: this.columns * this.rows }, () => []);
    discs.forEach(({ x, z }, index) => this.cells[this.rowOf(z) * this.columns + this.columnOf(x)].push(index));
  }

  private columnOf(x: number): number {
    return Math.floor((x - this.x0) / CELL);
  }

  private rowOf(z: number): number {
    return Math.floor((z - this.z0) / CELL);
  }

  nearest(x: number, z: number): RoadProximity {
    const column = this.columnOf(x);
    const row = this.rowOf(z);
    const firstRing = Math.max(0, -column, column - this.columns + 1, -row, row - this.rows + 1);
    const lastRing = Math.max(column, this.columns - 1 - column, row, this.rows - 1 - row);
    let clearance = Infinity;
    let nearest = -1;
    for (let ring = firstRing; ring <= lastRing; ring++) {
      if ((ring - 1) * CELL - this.widest > clearance) break;
      this.visitRing(column, row, ring, (index) => {
        const disc = this.discs[index];
        const distance = Math.hypot(disc.x - x, disc.z - z) - disc.reach;
        if (distance < clearance || (distance === clearance && index < nearest)) {
          clearance = distance;
          nearest = index;
        }
      });
    }
    const { x: roadX, y, z: roadZ } = this.discs[nearest];
    return { clearance, y, x: roadX, z: roadZ };
  }

  private visitRing(column: number, row: number, ring: number, visit: (disc: number) => void): void {
    const top = Math.max(row - ring, 0);
    const bottom = Math.min(row + ring, this.rows - 1);
    for (let at = top; at <= bottom; at++) {
      const whole = Math.abs(at - row) === ring;
      const step = whole || ring === 0 ? 1 : ring * 2;
      for (let across = column - ring; across <= column + ring; across += step) {
        if (across < 0 || across >= this.columns) continue;
        for (const disc of this.cells[at * this.columns + across]) visit(disc);
      }
    }
  }
}

export class Landscape {
  private readonly grid: DiscGrid;

  constructor(
    track: Track,
    private readonly relief: Relief,
  ) {
    const { gap } = track.definition.shortcut;
    const main = track.main.samples.map((sample) => ({
      x: sample.x,
      y: sample.y,
      z: sample.z,
      reach: sample.halfWidth + track.main.verge,
    }));
    const branch = track.shortcut.samples
      .filter((_, index) => {
        const distance = index * track.shortcut.spacing;
        return distance <= gap.from - QUAY_EDGE || distance >= gap.to + QUAY_EDGE;
      })
      .map((sample) => ({
        x: sample.x,
        y: sample.y,
        z: sample.z,
        reach: sample.halfWidth + track.shortcut.verge,
      }));
    this.grid = new DiscGrid([...main, ...branch]);
  }

  proximity(x: number, z: number): RoadProximity {
    return this.grid.nearest(x, z);
  }

  wildness(x: number, z: number): number {
    return this.relief.wildness(x, z);
  }

  shore(x: number, z: number): number {
    return this.relief.shore(x, z);
  }

  settle(x: number, z: number): SettledPoint {
    const near = this.proximity(x, z);
    return this.relief.settle?.(x, z, near) ?? { x, z, near };
  }

  height(x: number, z: number, near = this.proximity(x, z)): number {
    const wild = this.wildness(x, z);
    const natural = this.relief.natural(x, z, wild, this.shore(x, z), near);
    const reach = this.relief.bank?.(x, z) ?? lerp(5, 24, wild);
    return lerp(near.y - 0.4, natural, smoothstep(1.5, 1.5 + reach, near.clearance));
  }
}
