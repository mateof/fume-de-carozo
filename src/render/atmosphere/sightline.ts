import { Vector2, Vector3 } from 'three';

export const HARD_TO_SEE_THROUGH = 0.2;

export interface SightUniforms {
  subject: { value: Vector3 };
  heading: { value: Vector2 };
}

export function createSightUniforms(): SightUniforms {
  return { subject: { value: new Vector3() }, heading: { value: new Vector2(1, 0) } };
}

export const SIGHTLINE = `
uniform vec3 subject;
uniform vec2 heading;
float veil(vec3 world, float opacity) {
  vec3 ray = world - cameraPosition;
  float reach = (subject.y - cameraPosition.y) / min(ray.y, -0.001);
  vec2 ground = cameraPosition.xz + ray.xz * reach - subject.xz;
  float along = clamp(dot(ground, heading), -2.5, 12.0);
  float away = length(ground - heading * along);
  return min(opacity, mix(${HARD_TO_SEE_THROUGH.toFixed(2)}, 1.0, smoothstep(3.0, 6.0, away)));
}
`;
