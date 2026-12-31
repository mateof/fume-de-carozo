import { BoxGeometry, type BufferGeometry, MeshBasicMaterial, PlaneGeometry, type ShaderMaterial } from 'three';
import { createHeadlightMaterial, createShadowMaterial } from './groundGlow';

export interface FleetParts {
  tail: BufferGeometry;
  ground: BufferGeometry;
  tailLight: MeshBasicMaterial;
  shadow: ShaderMaterial;
  headlight: ShaderMaterial;
}

let shared: FleetParts | null = null;
let borrowers = 0;

export function borrowFleetParts(): FleetParts {
  shared ??= {
    tail: new BoxGeometry(0.1, 0.16, 0.42),
    ground: new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    tailLight: new MeshBasicMaterial(),
    shadow: createShadowMaterial(),
    headlight: createHeadlightMaterial(),
  };
  borrowers += 1;
  return shared;
}

export function returnFleetParts(): void {
  borrowers -= 1;
  if (borrowers > 0 || !shared) return;
  for (const part of Object.values(shared)) part.dispose();
  shared = null;
}
