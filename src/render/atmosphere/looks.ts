import { Color } from 'three';
import type { HourId } from '../../atmosphere/hours';
import type { WeatherId } from '../../sim/weather';
import { linearColor, PALETTE } from '../core/palette';

export type Direction = [x: number, y: number, z: number];
export type FlakeKind = 'none' | 'dust' | 'splash' | 'snow' | 'sand' | 'foam' | 'leaves';

export interface Atmosphere {
  haze: Color;
  hazeDensity: number;
  hazeOnRoad: number;
  skyLight: Color;
  groundLight: Color;
  fill: number;
  ambient: number;
  sun: Color;
  sunPower: number;
  sunFrom: Direction;
  exposure: number;
  reflections: number;
  bloom: number;
  lampsAtStart: number;
  lampsLater: number;
  headlights: number;
  beam: number;
  signs: number;
  windows: number;
  edges: number;
  wet: number;
  snow: number;
  sand: number;
  seaDeep: Color;
  seaCrest: Color;
  glint: Color;
  foam: number;
  rain: { share: number; slant: number; speed: number; length: number; color: Color };
  flakes: FlakeKind;
  mist: number;
  airlight: number;
  spray: Color;
  sprayShare: number;
}

interface HourLook {
  haze: Color;
  overcast: Color;
  skyLight: Color;
  groundLight: Color;
  fill: number;
  ambient: number;
  sun: Color;
  sunPower: number;
  sunFrom: Direction;
  exposure: number;
  reflections: number;
  bloom: number;
  lamps: [atStart: number, later: number];
  headlights: number;
  beam: number;
  signs: number;
  windows: number;
  edges: number;
  seaDeep: Color;
  seaCrest: Color;
  glint: Color;
  drops: Color;
  airlight: number;
}

const HOUR_LOOKS: Record<HourId, HourLook> = {
  night: {
    haze: linearColor(PALETTE.fog, 0.8),
    overcast: linearColor(0x3b565c, 0.8),
    skyLight: new Color(0x8fc0cf),
    groundLight: new Color(0x22383a),
    fill: 1.7,
    ambient: 0.55,
    sun: new Color(0xa9d3e6),
    sunPower: 1.5,
    sunFrom: [-26, 44, -22],
    exposure: 1.2,
    reflections: 1.1,
    bloom: 0.36,
    lamps: [1, 1],
    headlights: 1,
    beam: 1,
    signs: 1,
    windows: 1,
    edges: 0.7,
    seaDeep: linearColor(PALETTE.sea, 0.75),
    seaCrest: linearColor(0x1c6066),
    glint: new Color().setRGB(0.42, 0.72, 0.74).multiplyScalar(0.75),
    drops: new Color().setRGB(0.5, 0.68, 0.7),
    airlight: 0.45,
  },
  dawn: {
    haze: linearColor(0xb48f9c, 0.8),
    overcast: linearColor(0x9a939f, 0.9),
    skyLight: new Color(0xa8b4dc),
    groundLight: new Color(0x5c4a5a),
    fill: 2.9,
    ambient: 0.6,
    sun: new Color(0xffb3a6),
    sunPower: 3.6,
    sunFrom: [-46, 23, -20],
    exposure: 1.15,
    reflections: 1.2,
    bloom: 0.24,
    lamps: [0.75, 0.15],
    headlights: 0.7,
    beam: 0.4,
    signs: 0.75,
    windows: 0.7,
    edges: 0.8,
    seaDeep: linearColor(0x3b4a66, 0.85),
    seaCrest: linearColor(0xb58a96),
    glint: linearColor(0xffc4b0, 0.8),
    drops: linearColor(0xd8d2e4, 1.6),
    airlight: 0.8,
  },
  day: {
    haze: linearColor(0xb4c3c8, 0.9),
    overcast: linearColor(0xb3bcbe, 0.9),
    skyLight: new Color(0xe2ebee),
    groundLight: new Color(0x9a9c90),
    fill: 4.4,
    ambient: 1.2,
    sun: new Color(0xfff0d2),
    sunPower: 5,
    sunFrom: [-34, 38, 18],
    exposure: 1,
    reflections: 1.2,
    bloom: 0.04,
    lamps: [0, 0],
    headlights: 0.2,
    beam: 0,
    signs: 0.4,
    windows: 0.12,
    edges: 1,
    seaDeep: linearColor(0x2e5a68),
    seaCrest: linearColor(0x8fb4bb),
    glint: linearColor(0xf4fbff, 0.9),
    drops: linearColor(0xeaf4f8, 2),
    airlight: 1,
  },
  dusk: {
    haze: linearColor(0xa8674f, 0.7),
    overcast: linearColor(0x7f6a76, 0.8),
    skyLight: new Color(0xa58cc4),
    groundLight: new Color(0x6a4a4a),
    fill: 2.7,
    ambient: 0.55,
    sun: new Color(0xff9a52),
    sunPower: 4,
    sunFrom: [44, 24, -14],
    exposure: 1.15,
    reflections: 1.2,
    bloom: 0.28,
    lamps: [0.15, 0.95],
    headlights: 0.8,
    beam: 0.6,
    signs: 0.8,
    windows: 0.85,
    edges: 0.75,
    seaDeep: linearColor(0x3a2f4e, 0.9),
    seaCrest: linearColor(0xb0644a),
    glint: linearColor(0xffa860, 1.1),
    drops: linearColor(0xe0c0b0, 1.5),
    airlight: 0.7,
  },
};

interface WeatherLook {
  sunShare: number;
  fillShare: number;
  overcast: number;
  density: number;
  hazeOnRoad: number;
  wet: number;
  snow: number;
  sand: number;
  foam: number;
  edges: number;
  rain: Omit<Atmosphere['rain'], 'color'>;
  flakes: FlakeKind;
  mist: number;
  sprayShare: number;
}

const NO_RAIN = { share: 0, slant: 0, speed: 1, length: 1 };
const DRIZZLE: WeatherLook = {
  sunShare: 1,
  fillShare: 1,
  overcast: 0,
  density: 0.0056,
  hazeOnRoad: 1,
  wet: 1,
  snow: 0,
  sand: 0,
  foam: 0,
  edges: 0,
  rain: { share: 1, slant: 0, speed: 1, length: 1 },
  flakes: 'none',
  mist: 0,
  sprayShare: 1,
};

export const HAZE_LIMIT = 0.35;

const WEATHER_LOOKS: Record<WeatherId, WeatherLook> = {
  clear: { ...DRIZZLE, edges: 0.7, sunShare: 1.3, density: 0.0034, wet: 0.12, rain: NO_RAIN, flakes: 'dust', sprayShare: 0 },
  drizzle: DRIZZLE,
  storm: {
    ...DRIZZLE,
    sunShare: 0.55,
    fillShare: 0.85,
    overcast: 0.55,
    density: 0.0068,
    hazeOnRoad: HAZE_LIMIT,
    wet: 1.7,
    foam: 0.35,
    edges: 1,
    rain: { share: 2.2, slant: 11, speed: 1.35, length: 1.6 },
    flakes: 'splash',
    sprayShare: 1.8,
  },
  fog: {
    ...DRIZZLE,
    sunShare: 0.45,
    fillShare: 1.05,
    overcast: 1,
    density: 0.0165,
    hazeOnRoad: 0.16,
    edges: 1,
    wet: 0.6,
    rain: NO_RAIN,
    mist: 1,
    sprayShare: 0.5,
  },
  snow: {
    ...DRIZZLE,
    sunShare: 0.5,
    fillShare: 0.8,
    overcast: 0.8,
    density: 0.0066,
    hazeOnRoad: 0.25,
    wet: 0.35,
    snow: 1,
    edges: 1,
    rain: NO_RAIN,
    flakes: 'snow',
    sprayShare: 1.3,
  },
  wind: {
    ...DRIZZLE,
    sunShare: 0.95,
    overcast: 0.25,
    density: 0.005,
    hazeOnRoad: 0.25,
    wet: 0.05,
    sand: 1,
    edges: 1,
    foam: 1,
    rain: NO_RAIN,
    flakes: 'sand',
    sprayShare: 0.8,
  },
};

const WATER_SPRAY = linearColor(0x9fc3c4, 0.5);
const SNOW_SPRAY = linearColor(0xf2f8fa, 0.85);
const SAND_SPRAY = linearColor(0xc7ac74, 0.6);

export function atmosphereOf(hour: HourId, weather: WeatherId): Atmosphere {
  const light = HOUR_LOOKS[hour];
  const sky = WEATHER_LOOKS[weather];
  const greyed = (color: Color, share: number): Color => color.clone().lerp(light.overcast, sky.overcast * share);
  return {
    haze: greyed(light.haze, 1),
    hazeDensity: sky.density,
    hazeOnRoad: sky.hazeOnRoad,
    skyLight: light.skyLight,
    groundLight: light.groundLight,
    fill: light.fill * sky.fillShare,
    ambient: light.ambient,
    sun: light.sun,
    sunPower: light.sunPower * sky.sunShare,
    sunFrom: light.sunFrom,
    exposure: light.exposure,
    reflections: light.reflections,
    bloom: light.bloom,
    lampsAtStart: light.lamps[0],
    lampsLater: light.lamps[1],
    headlights: light.headlights,
    beam: light.beam,
    signs: light.signs,
    windows: light.windows,
    edges: Math.max(light.edges, sky.edges),
    wet: sky.wet,
    snow: sky.snow,
    sand: sky.sand,
    seaDeep: greyed(light.seaDeep, 0.3),
    seaCrest: greyed(light.seaCrest, 0.6),
    glint: light.glint.clone().multiplyScalar(Math.min(sky.sunShare, 1)),
    foam: sky.foam,
    rain: { ...sky.rain, color: light.drops },
    flakes: sky.flakes,
    mist: sky.mist,
    airlight: light.airlight,
    spray: sky.snow > 0 ? SNOW_SPRAY : sky.sand > 0 ? SAND_SPRAY : WATER_SPRAY,
    sprayShare: sky.sprayShare,
  };
}

const LAMPS_CHANGE_OVER = 70;

export function lampsAt({ lampsAtStart, lampsLater }: Atmosphere, raceSeconds: number): number {
  const share = Math.min(Math.max(raceSeconds / LAMPS_CHANGE_OVER, 0), 1);
  return lampsAtStart + (lampsLater - lampsAtStart) * share;
}
