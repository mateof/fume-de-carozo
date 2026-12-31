import { type BufferGeometry, Euler, Group, InstancedMesh, type Material, Matrix4, Quaternion, Vector3 } from 'three';

export interface Spot {
  x: number;
  y: number;
  z: number;
  turn?: number;
  scale?: number;
  tilt?: number;
}

export function placeInstances(
  geometry: BufferGeometry,
  material: Material,
  spots: Spot[],
  castShadow = true,
): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, spots.length);
  const matrix = new Matrix4();
  spots.forEach((spot, index) => {
    const scale = spot.scale ?? 1;
    matrix.compose(
      new Vector3(spot.x, spot.y, spot.z),
      new Quaternion().setFromEuler(new Euler(spot.tilt ?? 0, spot.turn ?? 0, 0, 'YXZ')),
      new Vector3(scale, scale, scale),
    );
    mesh.setMatrixAt(index, matrix);
  });
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

const CHUNK_SIZE = 120;

export function placeInChunks(
  geometry: BufferGeometry,
  material: Material,
  spots: Spot[],
  castShadow = true,
  chunkSize = CHUNK_SIZE,
): Group {
  const chunks = new Map<string, Spot[]>();
  for (const spot of spots) {
    const key = `${Math.floor(spot.x / chunkSize)}:${Math.floor(spot.z / chunkSize)}`;
    const chunk = chunks.get(key);
    if (chunk) chunk.push(spot);
    else chunks.set(key, [spot]);
  }
  const group = new Group();
  for (const chunk of chunks.values()) group.add(placeInstances(geometry, material, chunk, castShadow));
  return group;
}
