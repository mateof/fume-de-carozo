import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshLambertMaterial, type Texture } from 'three';
import { clamp, lerp, smoothstep } from '../../sim/math';
import type { Track } from '../../sim/track/types';
import { PALETTE } from '../core/palette';
import type { Landscape } from './landscape';
import { type Lamp, lampLightAt } from './lamps';

const CELL = 3;
const MARGIN = 74;

function groundColor(landscape: Landscape, x: number, y: number, z: number, target: Color): Color {
  const wild = landscape.wildness(x, z);
    const dry = new Color(PALETTE.concrete).lerp(new Color(PALETTE.grass), wild);
  const wet = new Color(PALETTE.graniteDark).lerp(new Color(PALETTE.sand), wild);
  return target.copy(wet).lerp(dry, smoothstep(0.4, 1.8 + wild, y));
}

const VERTEX_HEAD = `
attribute float wild;
varying float vWild;
varying vec3 vGroundWorld;
`;

const FRAGMENT_HEAD = `
uniform sampler2D noiseMap;
varying float vWild;
varying vec3 vGroundWorld;
`;

const GROUND = `
vec2 spot = vGroundWorld.xz;
vec4 broadGround = texture2D(noiseMap, spot * 0.011);
vec4 middleGround = texture2D(noiseMap, spot * 0.052);
vec4 fineGround = texture2D(noiseMap, spot * 0.27);
vec2 slabGround = abs(fract(spot / 6.0) - 0.5);
float seamGround = smoothstep(0.485, 0.495, max(slabGround.x, slabGround.y));
float slabTone = fract(sin(dot(floor(spot / 6.0), vec2(12.98, 78.23))) * 437.58);
float quay = (0.62 + slabTone * 0.32 + fineGround.g * 0.34) * (1.0 - seamGround * 0.5);
float pool = smoothstep(0.52, 0.66, broadGround.b * 0.7 + middleGround.r * 0.35);
quay *= 1.0 - pool * 0.42;
float meadow = 0.5 + middleGround.b * 0.62 + fineGround.g * 0.5 + (broadGround.r - 0.5) * 0.7;
float wildMix = smoothstep(0.32, 0.62, vWild + (middleGround.r - 0.5) * 0.5);
diffuseColor.rgb *= mix(quay, meadow, wildMix);
diffuseColor.rgb += vec3(0.006, 0.03, 0.036) * pool * (1.0 - wildMix) * fineGround.b;
`;

function createGroundMaterial(noise: Texture): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.noiseMap = { value: noise };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`)
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvWild = wild;\nvGroundWorld = (modelMatrix * vec4(position, 1.0)).xyz;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_HEAD}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${GROUND}`);
  };
  return material;
}

export function createTerrain(track: Track, landscape: Landscape, lamps: Lamp[], noise: Texture): Mesh {
  const xs = track.main.samples.map((sample) => sample.x);
  const zs = track.main.samples.map((sample) => sample.z);
  const x0 = Math.min(...xs) - MARGIN;
  const z0 = Math.min(...zs) - MARGIN;
  const columns = Math.ceil((Math.max(...xs) + MARGIN - x0) / CELL) + 1;
  const rows = Math.ceil((Math.max(...zs) + MARGIN - z0) / CELL) + 1;
  const positions = new Float32Array(columns * rows * 3);
  const colors = new Float32Array(columns * rows * 3);
  const wilds = new Float32Array(columns * rows);
  const color = new Color();
  const light = new Color();
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const index = (row * columns + column) * 3;
      const x = x0 + column * CELL;
      const z = z0 + row * CELL;
      const near = landscape.proximity(x, z);
      const y = landscape.height(x, z, near);
      groundColor(landscape, x, y, z, color);
      lampLightAt(lamps, x, z, light);
      const shade = lerp(0.62, 1, clamp(near.clearance / 6, 0, 1));
      positions.set([x, y, z], index);
      wilds[index / 3] = landscape.wildness(x, z);
      colors.set(
        [color.r * (shade + light.r * 5), color.g * (shade + light.g * 5), color.b * (shade + light.b * 5)],
        index,
      );
    }
  }
  const indices: number[] = [];
  for (let row = 0; row < rows - 1; row++) {
    for (let column = 0; column < columns - 1; column++) {
      const a = row * columns + column;
      const b = a + 1;
      const c = a + columns;
      const d = c + 1;
      const highest = Math.max(positions[a * 3 + 1], positions[b * 3 + 1], positions[c * 3 + 1], positions[d * 3 + 1]);
      if (highest < -1.5) continue;
      if ((row + column) % 2 === 0) indices.push(a, c, b, b, c, d);
      else indices.push(a, c, d, a, d, b);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setAttribute('wild', new Float32BufferAttribute(wilds, 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry, createGroundMaterial(noise));
  mesh.receiveShadow = true;
  return mesh;
}
