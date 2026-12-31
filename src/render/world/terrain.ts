import { BufferGeometry, Color, Float32BufferAttribute, type Group, Mesh, MeshLambertMaterial, type Texture } from 'three';
import { clamp, lerp, smoothstep } from '../../sim/math';
import type { Track } from '../../sim/track/types';
import type { SurfaceUniforms } from '../atmosphere/surface';
import type { Landscape } from './landscape';
import { type Lamp, lampLightAt } from './lamps';
import type { GroundLook, WorldPlan } from './worldPlan';

const CELL = 3;
const ROWS_PER_STEP = 12;
const PLAIN = { size: 1500, level: -0.3 };

export interface TerrainOptions {
  track: Track;
  landscape: Landscape;
  plan: WorldPlan;
  lamps: Lamp[];
  noise: Texture;
  surface: SurfaceUniforms;
}

function groundColor(look: GroundLook, wild: number, y: number, target: Color): Color {
  const dry = look.built.clone().lerp(look.wild, wild);
  return target.copy(look.builtShore).lerp(look.wildShore, wild).lerp(dry, smoothstep(0.4, 1.8 + wild, y));
}

const VERTEX_HEAD = `
attribute float wild;
attribute vec3 lampLight;
uniform float lamps;
varying float vWild;
varying vec3 vGroundWorld;
`;

const FRAGMENT_HEAD = `
uniform sampler2D noiseMap;
uniform float wet;
uniform float snow;
uniform float sand;
uniform float surf;
uniform float time;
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
float pool = smoothstep(0.52, 0.66, broadGround.b * 0.7 + middleGround.r * 0.35) * min(wet, 1.0);
quay *= 1.0 - pool * 0.42;
float meadow = 0.5 + middleGround.b * 0.62 + fineGround.g * 0.5 + (broadGround.r - 0.5) * 0.7;
float wildMix = smoothstep(0.32, 0.62, vWild + (middleGround.r - 0.5) * 0.5);
diffuseColor.rgb *= mix(quay, meadow, wildMix);
diffuseColor.rgb += vec3(0.006, 0.03, 0.036) * pool * (1.0 - wildMix) * fineGround.b;
float snowed = snow * smoothstep(0.12, 0.4, vGroundWorld.y * 0.4 + middleGround.r * 0.3);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.58, 0.64) * (0.82 + 0.22 * middleGround.b), snowed * 0.94);
float dune = sand * smoothstep(0.46, 0.7, broadGround.r * 0.75 + middleGround.b * 0.4);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.25, 0.13) * (0.75 + 0.4 * fineGround.g), dune * 0.6);
float swash = 0.55 + 0.4 * sin(time * 0.8 + broadGround.g * 19.0) + (middleGround.r - 0.5) * 1.3;
float lather = surf * (1.0 - smoothstep(swash - 0.14, swash + 0.05, vGroundWorld.y));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.78, 0.76) * (0.7 + 0.5 * fineGround.g), lather);
`;

function createGroundMaterial(noise: Texture, surface: SurfaceUniforms, { surf, terraced = false }: GroundLook): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true, flatShading: terraced });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, surface, { noiseMap: { value: noise }, surf: { value: surf } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`)
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvColor.rgb += lampLight * lamps;\nvWild = wild;\nvGroundWorld = (modelMatrix * vec4(position, 1.0)).xyz;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_HEAD}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${GROUND}`);
  };
  return material;
}

function plainAround(look: GroundLook, material: MeshLambertMaterial, x: number, z: number): Mesh {
  const geometry = new BufferGeometry();
  const { size, level } = PLAIN;
  const corners = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const { r, g, b } = look.wild;
  geometry.setAttribute('position', new Float32BufferAttribute(corners.flatMap(([across, down]) => [across * size, 0, down * size]), 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(corners.flatMap(() => [0, 1, 0]), 3));
  geometry.setAttribute('color', new Float32BufferAttribute(corners.flatMap(() => [r, g, b]), 3));
  geometry.setAttribute('lampLight', new Float32BufferAttribute(corners.flatMap(() => [0, 0, 0]), 3));
  geometry.setAttribute('wild', new Float32BufferAttribute(corners.map(() => 1), 1));
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, level, z);
  return mesh;
}

export function* createTerrain(group: Group, options: TerrainOptions): Generator<number, void> {
  const { track, landscape, plan, lamps, noise, surface } = options;
  const xs = track.main.samples.map((sample) => sample.x);
  const zs = track.main.samples.map((sample) => sample.z);
  const x0 = Math.min(...xs) - plan.margin;
  const z0 = Math.min(...zs) - plan.margin;
  const columns = Math.ceil((Math.max(...xs) + plan.margin - x0) / CELL) + 1;
  const rows = Math.ceil((Math.max(...zs) + plan.margin - z0) / CELL) + 1;
  const positions = new Float32Array(columns * rows * 3);
  const colors = new Float32Array(columns * rows * 3);
  const lit = new Float32Array(columns * rows * 3);
  const wilds = new Float32Array(columns * rows);
  const color = new Color();
  const light = new Color();
  for (let row = 0; row < rows; row++) {
    if (row % ROWS_PER_STEP === 0) yield row / rows;
    for (let column = 0; column < columns; column++) {
      const index = (row * columns + column) * 3;
      const { x, z, near } = landscape.settle(x0 + column * CELL, z0 + row * CELL);
      const y = landscape.height(x, z, near);
      const wild = landscape.wildness(x, z);
      groundColor(plan.ground, wild, y, color);
      lampLightAt(lamps, x, z, light);
      const shade = lerp(0.62, 1, clamp(near.clearance / 6, 0, 1));
      positions.set([x, y, z], index);
      wilds[index / 3] = wild;
      colors.set([color.r * shade, color.g * shade, color.b * shade], index);
      lit.set([color.r * light.r * 5, color.g * light.g * 5, color.b * light.b * 5], index);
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
  geometry.setAttribute('lampLight', new Float32BufferAttribute(lit, 3));
  geometry.setAttribute('wild', new Float32BufferAttribute(wilds, 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material = createGroundMaterial(noise, surface, plan.ground);
  const mesh = new Mesh(geometry, material);
  mesh.receiveShadow = true;
  group.add(mesh);
  if (plan.ground.plain) group.add(plainAround(plan.ground, material, x0, z0));
}
