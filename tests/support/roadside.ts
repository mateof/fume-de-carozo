import { type Group, InstancedMesh, type Material, Matrix4, Mesh, type Object3D, Vector3 } from 'three';
import { RAILS } from '../../src/render/world/rails';
import { placeOnRoad, poseAt } from '../../src/sim/track/locate';
import type { Road, Track } from '../../src/sim/track/types';

const LOWEST = 0.3;
const HIGHEST = 3.4;
const TOLERANCE = 0.15;
const LONGEST_EDGE = 1;
const SEARCHED_NEARBY = 27;

function invades(road: Road, point: Vector3, hint: number | null): number | null {
  const place = placeOnRoad(road, point.x, point.z, hint);
  if (place.distance < 0 || place.distance > road.length) return null;
  const { y, halfWidth } = poseAt(road, place.distance);
  const rise = point.y - y;
  const inside = Math.abs(place.lateral) < halfWidth + road.verge - TOLERANCE;
  return inside && rise > LOWEST && rise < HIGHEST ? place.distance : null;
}

function matricesOf(mesh: Mesh): Matrix4[] {
  if (!(mesh instanceof InstancedMesh)) return [mesh.matrixWorld];
  return Array.from({ length: mesh.count }, (_, index) => {
    const matrix = new Matrix4();
    mesh.getMatrixAt(index, matrix);
    return matrix.premultiply(mesh.matrixWorld);
  });
}

function distanceTo({ samples, verge }: Road, index: number, { x, z }: Vector3): number {
  const { x: roadX, z: roadZ, halfWidth } = samples[index];
  return Math.hypot(roadX - x, roadZ - z) - halfWidth - verge;
}

function* pointsOf(mesh: Mesh, matrix: Matrix4): Generator<Vector3, void> {
  const position = mesh.geometry.getAttribute('position');
  const { index } = mesh.geometry;
  const count = index ? index.count : position.count;
  const corner = (at: number): Vector3 => new Vector3().fromBufferAttribute(position, index ? index.getX(at) : at).applyMatrix4(matrix);
  for (let at = 0; at < count; at += 3) {
    const [a, b, c] = [corner(at), corner(at + 1), corner(at + 2)];
    const steps = Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / LONGEST_EDGE);
    for (let i = 0; i <= steps; i++) {
      for (let j = 0; j <= steps - i; j++) {
        yield a.clone().multiplyScalar((steps - i - j) / steps).addScaledVector(b, i / steps).addScaledVector(c, j / steps);
      }
    }
  }
}

function invasionOf(track: Track, mesh: Mesh, matrix: Matrix4): string | null {
  mesh.geometry.computeBoundingSphere();
  const { center, radius } = mesh.geometry.boundingSphere!.clone().applyMatrix4(matrix);
  const roads = [track.main, track.shortcut]
    .map((road) => ({ road, place: placeOnRoad(road, center.x, center.z, null) }))
    .filter(({ road, place }) => distanceTo(road, place.index, center) < radius)
    .map(({ road, place }) => ({ road, hint: radius < SEARCHED_NEARBY ? place.index : null }));
  if (roads.length === 0) return null;
  for (const point of pointsOf(mesh, matrix)) {
    for (const { road, hint } of roads) {
      const distance = invades(road, point, hint);
      if (distance !== null) return `${road.name} ${Math.round(distance)} m`;
    }
  }
  return null;
}

export function invasionsOf(track: Track, world: Object3D, course: Group, materials: Material[]): string[] {
  world.updateMatrixWorld(true);
  const invasions: string[] = [];
  const visit = (item: Object3D): void => {
    if (item === course || item.name === RAILS) return;
    if (item instanceof Mesh && materials.includes(item.material as Material)) {
      for (const matrix of matricesOf(item)) {
        const invasion = invasionOf(track, item, matrix);
        if (invasion) invasions.push(invasion);
      }
    }
    item.children.forEach(visit);
  };
  visit(world);
  return invasions;
}
