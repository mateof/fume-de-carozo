import {
  AdditiveBlending,
  DynamicDrawUsage,
  InstancedMesh,

  NormalBlending,
  PlaneGeometry,
  ShaderMaterial,
} from 'three';

const VERTEX = `
varying vec2 vUv;
varying float vStrength;
void main() {
  vUv = uv;
  vStrength = length(instanceMatrix[1].xyz);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
}`;

const SHADOW_FRAGMENT = `
varying vec2 vUv;
varying float vStrength;
void main() {
  float distance = length((vUv - 0.5) * 2.0);
  float flying = clamp(vStrength - 1.0, 0.0, 1.0);
  float shadow = (1.0 - smoothstep(0.35, mix(1.0, 0.72, flying), distance)) * 0.82 * min(vStrength, 1.0);
  float ring = (1.0 - smoothstep(0.02, 0.07, abs(distance - 0.88))) * flying;
  gl_FragColor = vec4(mix(vec3(0.0, 0.012, 0.018), vec3(1.0, 0.66, 0.1), ring), max(shadow, ring * 0.85));
}`;

const HEADLIGHT_FRAGMENT = `
uniform float power;
varying vec2 vUv;
varying float vStrength;
void main() {
  float along = vUv.x;
  float side = (vUv.y - 0.5) * 2.0;
  float spread = mix(0.2, 0.95, along);
  float left = 1.0 - smoothstep(0.0, spread * 0.75, abs(side - 0.16));
  float right = 1.0 - smoothstep(0.0, spread * 0.75, abs(side + 0.16));
  float fade = smoothstep(0.0, 0.07, along) * pow(max(1.0 - along, 0.0), 1.7);
  float light = (left * left + right * right) * fade;
  gl_FragColor = vec4(vec3(1.0, 0.9, 0.68) * light * 0.3 * vStrength * power, 1.0);
}`;

function instancedPlane(count: number, material: ShaderMaterial, order: number): InstancedMesh {
  const mesh = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material, count);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  return mesh;
}

export function createBlobShadows(count: number): InstancedMesh {
  return instancedPlane(
    count,
    new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: SHADOW_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: NormalBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    2,
  );
}

export function createHeadlights(count: number): InstancedMesh {
  return instancedPlane(
    count,
    new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: HEADLIGHT_FRAGMENT,
      uniforms: { power: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
    3,
  );
}
