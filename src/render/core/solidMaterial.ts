import { type Material, MeshLambertMaterial, MeshStandardMaterial, type WebGLProgramParametersWithUniforms } from 'three';

function addGlowAttribute(shader: WebGLProgramParametersWithUniforms): void {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float glow;\nvarying float vGlow;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vGlow;')
    .replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow;',
    );
}

function withGlow<T extends Material>(material: T, key: string): T {
  material.onBeforeCompile = addGlowAttribute;
  material.customProgramCacheKey = () => key;
  return material;
}

export function createSolidMaterial(): MeshLambertMaterial {
  return withGlow(new MeshLambertMaterial({ vertexColors: true, flatShading: true }), 'solid-glow');
}

export function createPaintMaterial(): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.25 });
  return withGlow(material, 'paint-glow');
}
