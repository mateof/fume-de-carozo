import { MeshLambertMaterial, type Texture } from 'three';
import { capHaze, type SurfaceUniforms } from '../atmosphere/surface';
import { linearColor, PALETTE } from '../core/palette';
import type { RoadLook } from './worldPlan';

const VERTEX_HEAD = `
attribute vec4 lane;
attribute vec4 lampGlow;
attribute vec4 pavement;
varying vec4 vLane;
varying vec4 vLampGlow;
varying vec4 vPavement;
varying vec3 vRoadWorld;
`;

const FRAGMENT_HEAD = `
varying vec4 vLane;
varying vec4 vLampGlow;
varying vec4 vPavement;
varying vec3 vRoadWorld;
uniform sampler2D noiseMap;
uniform float time;
uniform float loopLength;
uniform vec3 portColor;
uniform vec3 starboardColor;
uniform vec3 asphaltColor;
uniform vec3 stoneColor;
uniform vec3 grassColor;
uniform vec3 maizeColor;
uniform vec3 foamColor;
uniform vec3 sandColor;
uniform vec3 dirtColor;
uniform vec3 woodColor;
uniform float lamps;
uniform float rails;
uniform float edges;
uniform float wet;
uniform float snow;
uniform float sand;
uniform float vergeWidth;
uniform float cobbles;

float band(float value, float center, float halfSize, float blur) {
  return 1.0 - smoothstep(halfSize - blur, halfSize + blur, abs(value - center));
}

float kernel(vec2 cell) {
  vec2 inner = abs(fract(cell) - 0.5);
  vec2 corner = max(inner - vec2(0.24), 0.0);
  return 1.0 - smoothstep(0.14, 0.22, length(corner));
}
`;

const SURFACE = `
float lateral = vLane.x;
float along = vLane.y;
float halfWidth = vLane.z;
float wild = vLane.w;
if (vLampGlow.a < 0.0) discard;
float aside = abs(lateral);
float blur = fwidth(lateral) + 0.02;
vec4 broad = texture2D(noiseMap, vRoadWorld.xz * 0.013);
vec4 middle = texture2D(noiseMap, vRoadWorld.xz * 0.06);
vec4 grit = texture2D(noiseMap, vRoadWorld.xz * 0.31);

float onRoad = 1.0 - smoothstep(halfWidth - blur, halfWidth + blur, aside);
vec3 tarmac = asphaltColor * (0.72 + 0.5 * grit.g + 0.9 * (broad.r - 0.5) + 0.5 * (middle.b - 0.5));
vec2 patchCell = vec2(floor(lateral / 3.7), floor(along / 13.0));
float patched = step(0.83, fract(sin(dot(patchCell, vec2(41.3, 17.9))) * 951.13));
vec2 patchSpot = abs(fract(vec2(lateral / 3.7, along / 13.0)) - 0.5);
float patchEdge = 1.0 - smoothstep(0.4, 0.43, max(patchSpot.x, patchSpot.y));
tarmac *= 1.0 - patched * patchEdge * 0.3 * (1.0 - cobbles);
float course = floor(along * 1.15);
vec2 sett = vec2(lateral * 1.5 + mod(course, 2.0) * 0.5, along * 1.15);
vec2 settEdge = abs(fract(sett) - 0.5);
float settTone = fract(sin(dot(vec2(floor(sett.x), course), vec2(12.98, 78.23))) * 437.58);
float settSeam = smoothstep(0.34, 0.48, max(settEdge.x, settEdge.y));
float settSharp = 1.0 - smoothstep(0.25, 0.7, fwidth(along * 1.15));
tarmac *= mix(1.0, mix(0.9, (0.78 + 0.4 * settTone) * (1.0 - settSeam * 0.5), settSharp), cobbles);
float worn = band(aside, halfWidth * 0.42, 1.3, 1.0) * 0.12;
tarmac *= 1.0 - worn;

vec2 slab = vec2(lateral * 0.62, along * 0.42 + floor(lateral * 0.62) * 0.37);
vec2 joint = abs(fract(slab) - 0.5);
float seam = smoothstep(0.44, 0.49, max(joint.x, joint.y));
vec3 stone = stoneColor * (0.72 + 0.4 * fract(sin(dot(floor(slab), vec2(12.98, 78.23))) * 437.58) + 0.2 * grit.g);
stone *= 1.0 - seam * 0.45;
vec3 dirt = grassColor * (0.6 + 0.9 * middle.b + 0.35 * grit.g);
vec3 verge = mix(stone, dirt, smoothstep(0.35, 0.65, wild + (middle.r - 0.5) * 0.5));

vec3 surface = mix(verge, tarmac, onRoad);
vec4 laid = smoothstep(vec4(0.35), vec4(0.65), vPavement + (middle.r - 0.5) * 0.5 * step(vec4(0.001), vPavement));
float loose = max(max(laid.x, laid.y), max(laid.z, laid.w));
float wheelRuts = band(aside, halfWidth * 0.42, halfWidth * 0.16, 0.7) * (0.6 + 0.4 * sin(lateral * 7.0 + middle.b * 5.0));
vec3 soil = dirtColor * (0.5 + 0.75 * middle.b + 0.5 * grit.g + 0.5 * (broad.r - 0.5)) * (1.0 - wheelRuts * 0.34);
surface = mix(surface, soil, laid.x);
vec3 ripples = sandColor * (0.72 + 0.3 * smoothstep(-0.4, 0.6, sin(along * 2.6 + middle.r * 7.0)) + 0.2 * grit.g);
surface = mix(surface, ripples, laid.y);
float scored = band(fract((lateral + along) / 3.2), 0.5, 0.05, 0.03);
surface = mix(surface, mix(vec3(0.2, 0.36, 0.44) * (0.8 + 0.5 * middle.b), foamColor * 0.8, scored), laid.z);
float plank = abs(fract(along * 1.6) - 0.5);
vec3 boards = woodColor * (0.7 + 0.5 * fract(sin(floor(along * 1.6) * 91.7) * 437.5) + 0.25 * grit.g) * (1.0 - smoothstep(0.42, 0.48, plank) * 0.6);
surface = mix(surface, boards, laid.w);
float edgeLine = band(aside, halfWidth - 0.42, 0.13, blur);
float edgeRhythm = lateral < 0.0 ? step(0.42, fract(along / 3.4)) : 1.0;
surface = mix(surface, foamColor * 0.62, edgeLine * edgeRhythm * (0.55 + 0.4 * grit.g));
float centerDash = band(lateral, 0.0, 0.09, blur) * step(0.7, fract(along / 9.0));
surface = mix(surface, foamColor * 0.42, centerDash * onRoad * (1.0 - loose));

float fromStart = along > loopLength * 0.5 ? along - loopLength : along;
float startLine = step(-1.6, fromStart) * step(fromStart, 1.6) * onRoad;
vec2 cobCell = vec2(lateral * 1.25, (fromStart + 1.6) * 1.25);
float cob = kernel(cobCell) * step(0.5, fract((floor(cobCell.x) + floor(cobCell.y)) * 0.5 + 0.25));
surface = mix(surface, mix(asphaltColor * 0.4, maizeColor * 0.9, cob), startLine);

float ruts = band(aside, halfWidth * 0.4, halfWidth * 0.24, 0.9);
float drift = smoothstep(0.25, 0.75, broad.r * 0.7 + middle.b * 0.5);
float settled = snow * mix(1.0, (1.0 - ruts * 0.94) * mix(0.12, 0.32, drift), onRoad) * (1.0 - startLine);
surface = mix(surface, vec3(0.52, 0.6, 0.66) * (0.86 + 0.2 * grit.g), settled);
surface = mix(surface, asphaltColor * 0.5, snow * ruts * onRoad * (1.0 - startLine) * (1.0 - centerDash) * 0.7);
float tongue = texture2D(noiseMap, vec2(along * 0.021, lateral * 0.008 + along * 0.006)).r;
float blown = sand * smoothstep(0.52, 0.66, tongue + (aside / halfWidth - 0.75) * 0.34) * (0.7 + 0.3 * sin(along * 5.0 + middle.r * 14.0));
surface = mix(surface, sandColor * (0.8 + 0.35 * grit.g), blown * mix(0.75, 0.4, onRoad) * (1.0 - startLine));
surface *= 1.0 - edges * onRoad * 0.4;
float kerb = band(aside, halfWidth + vergeWidth - 0.36, 0.36, blur) * edges;
surface = mix(surface, vec3(0.006, 0.012, 0.016), kerb);
float paintedLine = band(aside, halfWidth - 0.42, 0.24, blur) * edgeRhythm * edges;
surface = mix(surface, asphaltColor * 0.3, band(aside, halfWidth - 0.42, 0.52, blur) * max(max(snow, sand), loose) * onRoad);
surface = mix(surface, foamColor, paintedLine);
diffuseColor.rgb = surface;

float damp = smoothstep(0.5, 0.72, broad.b * 0.8 + middle.r * 0.22) * onRoad * (1.0 - loose) * min(wet, 1.0);
float sheen = (mix(0.12, 0.3, onRoad) + damp * 0.16) * wet;
diffuseColor.rgb *= 1.0 - damp * 0.16;
diffuseColor.rgb *= 1.0 - max(wet - 1.0, 0.0) * 0.3 * onRoad;
float ripple = 0.75 + 0.5 * texture2D(noiseMap, vRoadWorld.xz * 0.21 + vec2(time * 0.09, -time * 0.07)).g;
`;

const GLOW = `
float toPort = halfWidth + 3.6 + lateral;
float toStarboard = halfWidth + 3.6 - lateral;
vec3 rail = (portColor * exp(-toPort * 0.5) + starboardColor * exp(-toStarboard * 0.5)) * rails;
vec3 lamp = vLampGlow.rgb * lamps;
totalEmissiveRadiance += diffuseColor.rgb * (rail * 1.7 + lamp * 1.75);
totalEmissiveRadiance += (rail * 0.34 + lamp * 0.13) * sheen * ripple;
`;

export interface RoadMaterialOptions {
  noise: Texture;
  loopLength: number;
  verge: number;
  look: RoadLook;
  surface: SurfaceUniforms;
  hazeLimit: { value: number };
}

export function createRoadMaterial(options: RoadMaterialOptions): MeshLambertMaterial {
  const { noise, loopLength, verge, look, surface, hazeLimit } = options;
  const material = new MeshLambertMaterial();
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, surface, {
      vergeWidth: { value: verge },
      cobbles: { value: look.cobbles ?? 0 },
      loopLength: { value: loopLength },
      noiseMap: { value: noise },
      portColor: { value: linearColor(PALETTE.port) },
      starboardColor: { value: linearColor(PALETTE.starboard, 0.8) },
      asphaltColor: { value: linearColor(look.asphalt) },
      stoneColor: { value: linearColor(look.stone) },
      grassColor: { value: linearColor(look.grass) },
      maizeColor: { value: linearColor(PALETTE.maize) },
      foamColor: { value: linearColor(PALETTE.foam) },
      sandColor: { value: linearColor(0xb39a68) },
      dirtColor: { value: linearColor(look.dirt) },
      woodColor: { value: linearColor(PALETTE.wood) },
    });
    capHaze(shader, hazeLimit);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`)
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvLane = lane;\nvLampGlow = lampGlow;\nvPavement = pavement;\nvRoadWorld = (modelMatrix * vec4(position, 1.0)).xyz;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_HEAD}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${SURFACE}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${GLOW}`);
  };
  return material;
}
