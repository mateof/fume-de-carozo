import { BufferGeometry, DoubleSide, Float32BufferAttribute, Group, type Material, Mesh, ShaderMaterial, type Texture } from 'three';
import { pointAt, roadOf } from '../../sim/track/locate';
import type { PatchDefinition, Tide, Track } from '../../sim/track/types';
import { SWELL } from '../../sim/tuning';
import { placeInstances, type Spot } from '../core/instances';
import { surgePaint, surgeSign } from './shapes/course';

const STEP = 1.5;
const COLUMNS = 12;
const SHEET_LIFT = 0.07;
const SIGN_BEFORE = 38;
const PAINT_BEFORE = 4;
const PLUME = { rows: 6, height: 7.5, calmHeight: 2.2, lean: 2.6 };

const TIDE = `
uniform float raceTime;
attribute vec3 tide;
float since() {
  return mod(raceTime + tide.y * tide.x, tide.x);
}
float swell() {
  return clamp(1.0 - (tide.x - since()) / ${SWELL.notice.toFixed(1)}, 0.0, 1.0);
}`;

const SHEET_VERTEX = `
${TIDE}
attribute vec3 spread;
varying vec3 vSpread;
varying vec3 vWorld;
varying float vFront;
varying float vFlood;
void main() {
  vSpread = spread;
  vWorld = position;
  float after = since();
  float rush = smoothstep(0.0, 0.25, after) * step(after, tide.z + 0.6);
  vFront = max(swell() * 0.22, rush);
  vFlood = 1.0 - smoothstep(tide.z, tide.z + 0.6, after) * (1.0 - step(0.01, swell()));
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;

const SHEET_FRAGMENT = `
uniform sampler2D noiseMap;
uniform float time;
uniform float light;
uniform float still;
varying vec3 vSpread;
varying vec3 vWorld;
varying float vFront;
varying float vFlood;
void main() {
  float moving = time * (1.0 - still);
  vec4 broad = texture2D(noiseMap, vWorld.xz * 0.045 + vec2(moving * 0.03, 0.0));
  vec4 fine = texture2D(noiseMap, vWorld.xz * 0.19 + vec2(0.0, moving * 0.05));
  float border = min(min(vSpread.x, vSpread.z), (vFront - vSpread.y) * 9.0) + (broad.r - 0.5) * 1.6;
  float flooded = smoothstep(0.0, 0.12, border) * vFlood;
  float lace = 1.0 - smoothstep(0.03, 0.12, abs(broad.b + (fine.g - 0.5) * 0.3 - 0.5));
  float lip = 1.0 - smoothstep(0.35, 0.75, border);
  float foam = max(lace * 0.75, lip);
  float shade = 1.0 - smoothstep(0.0, 0.3, border);
  vec3 water = vec3(0.02, 0.1, 0.12) * (0.5 + broad.g);
  vec3 color = mix(water, vec3(0.86, 0.93, 0.9) * light, foam);
  color = mix(color, vec3(0.004, 0.01, 0.013), shade * 0.9);
  float edge = min(vSpread.x, vSpread.z) + (broad.r - 0.5) * 2.4;
  float stain = smoothstep(0.0, 1.4, edge) * (1.0 - smoothstep(0.86, 1.0, vSpread.y)) * 0.42;
  float opacity = max(flooded * (0.55 + foam * 0.4), stain * (1.0 - flooded));
  if (opacity < 0.01) discard;
  gl_FragColor = vec4(mix(vec3(0.008, 0.012, 0.016), color, flooded), opacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const PLUME_VERTEX = `
${TIDE}
attribute vec3 rise;
attribute vec2 inland;
uniform float still;
varying vec3 vRise;
varying float vPower;
void main() {
  float after = since();
  float burst = smoothstep(0.0, 0.3, after) * (1.0 - smoothstep(0.35, 1.7, after));
  float warning = swell() * 0.2;
  vPower = max(burst, warning);
  vRise = rise;
  float height = mix(${PLUME.height.toFixed(1)}, ${PLUME.calmHeight.toFixed(1)}, still) * vPower * rise.y;
  vec3 at = position + vec3(inland.x, 0.0, inland.y) * rise.y * vPower * ${PLUME.lean.toFixed(1)};
  at.y += height;
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
}`;

const PLUME_FRAGMENT = `
uniform sampler2D noiseMap;
uniform float time;
uniform float light;
varying vec3 vRise;
varying float vPower;
void main() {
  if (vPower < 0.02) discard;
  vec4 broad = texture2D(noiseMap, vec2(vRise.x * 0.05, vRise.y * 0.16 - time * 0.16));
  vec4 fine = texture2D(noiseMap, vec2(vRise.x * 0.21, vRise.y * 0.6 - time * 0.4));
  float body = broad.r * 0.6 + fine.g * 0.55 - vRise.y * 0.52;
  float ends = smoothstep(0.0, 3.0, vRise.z);
  float opacity = smoothstep(0.2, 0.42, body) * ends * (0.55 + 0.4 * vPower);
  if (opacity < 0.02) discard;
  gl_FragColor = vec4(vec3(0.84, 0.92, 0.9) * light * (0.75 + fine.b * 0.35), opacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

interface Tidal extends PatchDefinition {
  tide: Tide;
}

class Ribbon {
  private readonly attributes = new Map<string, { size: number; values: number[] }>();
  private readonly indices: number[] = [];
  private count = 0;

  point(values: Record<string, number[]>): void {
    for (const [name, value] of Object.entries(values)) {
      const attribute = this.attributes.get(name);
      if (attribute) attribute.values.push(...value);
      else this.attributes.set(name, { size: value.length, values: [...value] });
    }
    this.count += 1;
  }

  stitch(rings: number, columns: number): void {
    const first = this.count - rings * columns;
    for (let ring = 0; ring < rings - 1; ring++) {
      for (let column = 0; column < columns - 1; column++) {
        const a = first + ring * columns + column;
        this.indices.push(a, a + 1, a + columns, a + 1, a + columns + 1, a + columns);
      }
    }
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    for (const [name, { size, values }] of this.attributes) geometry.setAttribute(name, new Float32BufferAttribute(values, size));
    geometry.setIndex(this.indices);
    return geometry;
  }
}

function seaSide({ lateral }: PatchDefinition): number {
  return Math.sign(lateral) || -1;
}

function addSheet(ribbon: Ribbon, track: Track, patch: Tidal): void {
  const { from, to, lateral, width, tide } = patch;
  const rings = Math.ceil((to - from) / STEP) + 1;
  for (let ring = 0; ring < rings; ring++) {
    const along = ((to - from) * ring) / (rings - 1);
    for (let column = 0; column <= COLUMNS; column++) {
      const across = column / COLUMNS;
      const { x, y, z } = pointAt(roadOf(track, patch.road), from + along, lateral + seaSide(patch) * width * (0.5 - across));
      ribbon.point({
        position: [x, y + SHEET_LIFT, z],
        spread: [along, across, to - from - along],
        tide: [tide.period, tide.phase, tide.wet],
      });
    }
  }
  ribbon.stitch(rings, COLUMNS + 1);
}

function addPlume(ribbon: Ribbon, track: Track, patch: Tidal): void {
  const { from, to, tide } = patch;
  const road = roadOf(track, patch.road);
  const side = seaSide(patch);
  const rings = Math.ceil((to - from) / STEP) + 1;
  for (let ring = 0; ring < rings; ring++) {
    const along = ((to - from) * ring) / (rings - 1);
    const { halfWidth, tx, tz } = pointAt(road, from + along, 0);
    const { x, y, z } = pointAt(road, from + along, side * (halfWidth + road.verge + 1));
    for (let row = 0; row <= PLUME.rows; row++) {
      ribbon.point({
        position: [x, y - 0.6, z],
        rise: [from + along, row / PLUME.rows, Math.min(along, to - from - along)],
        inland: [tz * side, -tx * side],
        tide: [tide.period, tide.phase, tide.wet],
      });
    }
  }
  ribbon.stitch(rings, PLUME.rows + 1);
}

function addWarnings(group: Group, track: Track, patches: Tidal[], marks: Material): void {
  const spotAt = ({ road }: Tidal, distance: number, lateral: number): Spot => {
    const { x, y, z, tx, tz } = pointAt(roadOf(track, road), distance, lateral);
    return { x, y, z, turn: -Math.atan2(tz, tx) };
  };
  const signs = patches.flatMap((patch) => {
    const road = roadOf(track, patch.road);
    const before = patch.from - SIGN_BEFORE;
    const aside = pointAt(road, before, 0).halfWidth + road.verge + 2.6;
    return [-aside, aside].map((lateral) => spotAt(patch, before, lateral));
  });
  group.add(placeInstances(surgeSign(), marks, signs));
  for (const patch of patches) {
    group.add(placeInstances(surgePaint(patch.width), marks, [spotAt(patch, patch.from - PAINT_BEFORE, patch.lateral)], false));
  }
}

export interface Surges {
  group: Group;
  setLight(airlight: number): void;
  update(raceTime: number, time: number, calm: boolean): void;
}

export function createSurges(track: Track, noise: Texture, marks: Material): Surges {
  const group = new Group();
  const uniforms = {
    noiseMap: { value: noise },
    raceTime: { value: 0 },
    time: { value: 0 },
    light: { value: 1 },
    still: { value: 0 },
  };
  const tidal = track.definition.patches.filter((patch): patch is Tidal => patch.tide !== undefined);
  if (tidal.length > 0) {
    const sheets = new Ribbon();
    const plumes = new Ribbon();
    for (const patch of tidal) {
      addSheet(sheets, track, patch);
      addPlume(plumes, track, patch);
    }
    const look = { uniforms, transparent: true, depthWrite: false, side: DoubleSide };
    const sheet = new Mesh(sheets.build(), new ShaderMaterial({ ...look, vertexShader: SHEET_VERTEX, fragmentShader: SHEET_FRAGMENT }));
    const plume = new Mesh(plumes.build(), new ShaderMaterial({ ...look, vertexShader: PLUME_VERTEX, fragmentShader: PLUME_FRAGMENT }));
    sheet.renderOrder = 1.4;
    plume.renderOrder = 6;
    plume.frustumCulled = false;
    group.add(sheet, plume);
    addWarnings(group, track, tidal, marks);
  }
  return {
    group,
    setLight(airlight) {
      uniforms.light.value = 0.45 + airlight * 0.5;
    },
    update(raceTime, time, calm) {
      uniforms.raceTime.value = raceTime;
      uniforms.time.value = time;
      uniforms.still.value = calm ? 1 : 0;
    },
  };
}
