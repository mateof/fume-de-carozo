import { type Material, MeshLambertMaterial, MeshStandardMaterial, type WebGLProgramParametersWithUniforms } from 'three';
import { capHaze } from '../atmosphere/surface';

export interface SolidUniforms {
  glowShare: { value: number };
  snow: { value: number };
  hazeLimit: { value: number };
}

export function createSolidUniforms(): SolidUniforms {
  return { glowShare: { value: 1 }, snow: { value: 0 }, hazeLimit: { value: 1 } };
}

const SNOW_CAP = `
#include <normal_fragment_maps>
float skyward = inverseTransformDirection(normal, viewMatrix).y;
float snowCap = snow * smoothstep(0.35, 0.8, skyward) * (1.0 - step(0.02, vGlow));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.56, 0.63, 0.68), snowCap);
`;

function addGlowAttribute(shader: WebGLProgramParametersWithUniforms, uniforms: SolidUniforms): void {
  shader.uniforms.glowShare = uniforms.glowShare;
  shader.uniforms.snow = uniforms.snow;
  capHaze(shader, uniforms.hazeLimit);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float glow;\nvarying float vGlow;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vGlow;\nuniform float glowShare;\nuniform float snow;')
    .replace('#include <normal_fragment_maps>', SNOW_CAP)
    .replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow * glowShare;',
    );
}

function withGlow<T extends Material>(material: T, key: string, uniforms: SolidUniforms): T {
  material.onBeforeCompile = (shader) => addGlowAttribute(shader, uniforms);
  material.customProgramCacheKey = () => key;
  return material;
}

export function createSolidMaterial(uniforms = createSolidUniforms()): MeshLambertMaterial {
  return withGlow(new MeshLambertMaterial({ vertexColors: true, flatShading: true }), 'solid-glow', uniforms);
}

export function createPaintMaterial(uniforms = createSolidUniforms()): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2 });
  return withGlow(material, 'paint-glow', uniforms);
}
