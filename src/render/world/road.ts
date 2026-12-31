import { BufferGeometry, Color, Float32BufferAttribute, Mesh, type Material } from 'three';
import { covers } from '../../sim/patches';
import { isOverWater } from '../../sim/track/ground';
import { placeOnRoad } from '../../sim/track/locate';
import type { PatchKind, Road, Track } from '../../sim/track/types';
import type { Landscape } from './landscape';
import { type Lamp, lampLightAt } from './lamps';

const COLUMNS = 12;
const SKIRT_DEPTH = 4.5;
const SHORTCUT_LIFT = 0.03;
const BRANCH_ALONG = 200;
const PAVEMENTS: readonly PatchKind[] = ['dirt', 'sand', 'ice', 'wood'];

function columnLaterals(halfWidth: number, verge: number): number[] {
  const edge = halfWidth + verge;
  const inner = Array.from({ length: COLUMNS + 1 }, (_, i) => -halfWidth + (i * halfWidth * 2) / COLUMNS);
  return [-edge, -edge, ...inner, edge, edge];
}

function visibleOnBranch(track: Track, x: number, z: number): number {
  const place = placeOnRoad(track.main, x, z, null);
  return Math.abs(place.lateral) - track.main.samples[place.index].halfWidth;
}

function pavementAt(track: Track, road: Road, distance: number, lateral: number): number[] {
  const spot = { road: road.name, distance, lateral };
  const patch = track.definition.patches.find((item) => covers(item, spot));
  return PAVEMENTS.map((kind) => (patch?.kind === kind ? 1 : 0));
}

export function createRoadMesh(
  track: Track,
  road: Road,
  landscape: Landscape,
  lamps: Lamp[],
  material: Material,
): Mesh {
  const positions: number[] = [];
  const normals: number[] = [];
  const lanes: number[] = [];
  const glows: number[] = [];
  const pavements: number[] = [];
  const indices: number[] = [];
  const light = new Color();
  const { samples, spacing, closed } = road;
  const rings = closed ? samples.length + 1 : samples.length;
  const branch = road === track.shortcut;
  const ringSize = COLUMNS + 5;

  for (let ring = 0; ring < rings; ring++) {
    const sample = samples[ring % samples.length];
    const along = ring * spacing + (branch ? BRANCH_ALONG : 0);
    columnLaterals(sample.halfWidth, road.verge).forEach((lateral, column) => {
      const skirt = column === 0 || column === ringSize - 1;
      const x = sample.x - sample.tz * lateral;
      const z = sample.z + sample.tx * lateral;
      positions.push(x, sample.y + (branch ? SHORTCUT_LIFT : 0) - (skirt ? SKIRT_DEPTH : 0), z);
      const side = column === 0 ? -1 : 1;
      normals.push(...(skirt ? [-sample.tz * side, 0.3, sample.tx * side] : [0, 1, 0]));
      lanes.push(lateral, along, sample.halfWidth, landscape.wildness(x, z));
      lampLightAt(lamps, x, z, light);
      const visible = branch ? visibleOnBranch(track, x, z) : 1;
      glows.push(light.r, light.g, light.b, visible);
      pavements.push(...pavementAt(track, road, ring * spacing, lateral));
    });
  }

  for (let ring = 0; ring < rings - 1; ring++) {
    const distance = (ring + 0.5) * spacing;
    if (branch && isOverWater(track, { road: 'shortcut', index: ring, distance, lateral: 0 })) continue;
    stitch(indices, ring * ringSize, (ring + 1) * ringSize, ringSize);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('lane', new Float32BufferAttribute(lanes, 4));
  geometry.setAttribute('lampGlow', new Float32BufferAttribute(glows, 4));
  geometry.setAttribute('pavement', new Float32BufferAttribute(pavements, 4));
  geometry.setIndex(indices);
  const mesh = new Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

function stitch(indices: number[], from: number, to: number, ringSize: number): void {
  for (let column = 0; column < ringSize - 1; column++) {
    const a = from + column;
    const b = from + column + 1;
    const c = to + column;
    const d = to + column + 1;
    indices.push(a, b, c, b, d, c);
  }
}
