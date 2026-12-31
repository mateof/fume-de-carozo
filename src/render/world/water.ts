import { Color, Mesh, PlaneGeometry, ShaderMaterial, type Texture, UniformsLib, UniformsUtils, Vector3 } from 'three';
import { linearColor, PALETTE } from '../core/palette';
import type { WaterArea } from './worldPlan';

export const WATER_LEVEL = 0;

const VERTEX = `
varying vec3 vWorld;
#include <fog_pars_vertex>
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAGMENT = `
uniform float time;
uniform sampler2D noiseMap;
uniform vec3 deepColor;
uniform vec3 crestColor;
uniform vec3 moonDirection;
uniform vec3 glintColor;
uniform float foam;
varying vec3 vWorld;
#include <fog_pars_fragment>
void main() {
  vec2 p = vWorld.xz;
  float a = texture2D(noiseMap, p * 0.018 + vec2(time * 0.006, time * 0.004)).r;
  float b = texture2D(noiseMap, p * 0.052 + vec2(-time * 0.011, time * 0.008)).b;
  float c = texture2D(noiseMap, p * 0.17 + vec2(time * 0.02, -time * 0.017)).g;
  vec3 normal = normalize(vec3((a - 0.5) * 0.9 + (c - 0.5) * 0.55, 1.0, (b - 0.5) * 0.9 + (c - 0.5) * 0.4));
  vec3 view = normalize(cameraPosition - vWorld);
  vec3 halfway = normalize(view + moonDirection);
  float glint = pow(max(dot(normal, halfway), 0.0), 90.0);
  float crest = smoothstep(0.56, 0.72, a * 0.5 + b * 0.5);
  float line = smoothstep(0.47, 0.5, b) * (1.0 - smoothstep(0.5, 0.53, b));
  vec3 color = mix(deepColor, crestColor, crest * 0.55 + line * 0.16);
  float whitecap = smoothstep(0.6, 0.74, a * 0.45 + c * 0.55) * foam;
  color = mix(color, crestColor * 1.6 + 0.12, whitecap * 0.7);
  color += glintColor * glint;
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export function createWater(noise: Texture, { x, z, width, depth }: WaterArea): { mesh: Mesh; material: ShaderMaterial } {
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    fog: true,
    uniforms: UniformsUtils.merge([
      UniformsLib.fog,
      {
        time: { value: 0 },
        noiseMap: { value: null },
        deepColor: { value: linearColor(PALETTE.sea, 0.75) },
        crestColor: { value: linearColor(0x1c6066) },
        glintColor: { value: new Color() },
        foam: { value: 0 },
        moonDirection: { value: new Vector3(0, 1, 0) },
      },
    ]),
  });
  material.uniforms.noiseMap.value = noise;
  const mesh = new Mesh(new PlaneGeometry(width, depth).rotateX(-Math.PI / 2), material);
  mesh.position.set(x + width / 2, WATER_LEVEL, z + depth / 2);
  return { mesh, material };
}
