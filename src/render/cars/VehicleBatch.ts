import { BatchedMesh, type BufferGeometry, type Material, type Matrix4 } from 'three';
import type { MovingPart, RunningPart, VehicleModel } from './models/vehicleModel';
import { createRunningShape, type RunningShape } from './models/runningShapes';

export interface Drawn<T> {
  id: number;
  part: T;
}

export interface VehicleInstances {
  body: number;
  parts: Drawn<Omit<MovingPart, 'geometry'>>[];
  running: Drawn<RunningPart>[];
}

export class VehicleBatch {
  readonly mesh: BatchedMesh;
  readonly vehicles: VehicleInstances[];

  constructor(models: VehicleModel[], material: Material) {
    const shapes = new Map<RunningShape, BufferGeometry>();
    for (const { running } of models) {
      for (const { shape } of running) if (!shapes.has(shape)) shapes.set(shape, createRunningShape(shape));
    }
    const own = models.flatMap(({ body, parts }) => [body, ...parts.map(({ geometry }) => geometry)]);
    const vertices = [...own, ...shapes.values()].reduce((sum, { attributes }) => sum + attributes.position.count, 0);
    const instances = own.length + models.reduce((sum, { running }) => sum + running.length, 0);
    this.mesh = new BatchedMesh(instances, vertices, 0, material);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;

    const ids = new Map([...shapes].map(([shape, geometry]) => [shape, this.store(geometry)]));
    const place = (geometry: number | undefined): number => {
      if (geometry === undefined) throw new Error('The vehicle uses a shape that was not stored');
      return this.mesh.addInstance(geometry);
    };
    this.vehicles = models.map(({ body, parts, running }) => ({
      body: place(this.store(body)),
      parts: parts.map(({ geometry, ...part }) => ({ id: place(this.store(geometry)), part })),
      running: running.map((part) => ({ id: place(ids.get(part.shape)), part })),
    }));
  }

  private store(geometry: BufferGeometry): number {
    const id = this.mesh.addGeometry(geometry);
    geometry.dispose();
    return id;
  }

  draw(id: number, matrix: Matrix4, visible: boolean): void {
    this.mesh.setVisibleAt(id, visible);
    if (visible) this.mesh.setMatrixAt(id, matrix);
  }

  dispose(): void {
    this.mesh.dispose();
  }
}
