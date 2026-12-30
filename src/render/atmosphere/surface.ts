import type { WebGLProgramParametersWithUniforms } from 'three';

export interface SurfaceUniforms {
  time: { value: number };
  lamps: { value: number };
  rails: { value: number };
  edges: { value: number };
  wet: { value: number };
  snow: { value: number };
  sand: { value: number };
}

export function createSurfaceUniforms(): SurfaceUniforms {
  return {
    time: { value: 0 },
    lamps: { value: 1 },
    rails: { value: 1 },
    edges: { value: 0 },
    wet: { value: 1 },
    snow: { value: 0 },
    sand: { value: 0 },
  };
}

const CAPPED_FOG = `
#ifdef USE_FOG
  float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, min(fogFactor, hazeLimit));
#endif
`;

export function capHaze(shader: WebGLProgramParametersWithUniforms, limit: { value: number }): void {
  shader.uniforms.hazeLimit = limit;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float hazeLimit;')
    .replace('#include <fog_fragment>', CAPPED_FOG);
}
