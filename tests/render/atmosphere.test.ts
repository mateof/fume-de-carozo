import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { HOURS } from '../../src/atmosphere/hours';
import { atmosphereOf, HAZE_LIMIT, lampsAt } from '../../src/render/atmosphere/looks';
import { linearColor, PALETTE } from '../../src/render/core/palette';
import { WORLD_PLANS } from '../../src/render/world/worlds';
import { Landscape } from '../../src/render/world/landscape';
import { placeMist } from '../../src/render/world/mistBanks';
import { buildTrack } from '../../src/sim/track/buildTrack';
import { peiraoVello } from '../../src/sim/track/peiraoVello';
import { WEATHERS } from '../../src/sim/weather';

const every = HOURS.flatMap((hour) => WEATHERS.map((weather) => ({ hour, weather, look: atmosphereOf(hour, weather) })));

const expectColor = (color: Color, wanted: Color): void => {
  color.toArray().forEach((part, index) => expect(part).toBeCloseTo(wanted.toArray()[index], 10));
};

describe('atmosphere', () => {
  it('keeps the night with drizzle as the game was drawn before the weather, now with its edges marked', () => {
    const look = atmosphereOf('night', 'drizzle');
    expect(look).toMatchObject({
      hazeDensity: 0.0056,
      hazeOnRoad: 1,
      fill: 1.7,
      ambient: 0.55,
      sunPower: 1.5,
      sunFrom: [-26, 44, -22],
      exposure: 1.2,
      reflections: 1.1,
      bloom: 0.36,
      lampsAtStart: 1,
      lampsLater: 1,
      headlights: 1,
      beam: 1,
      signs: 1,
      windows: 1,
      edges: 0.7,
      wet: 1,
      snow: 0,
      sand: 0,
      foam: 0,
      flakes: 'none',
      mist: 0,
      sprayShare: 1,
    });
    expect(look.rain).toMatchObject({ share: 1, slant: 0, speed: 1, length: 1 });
    expectColor(look.haze, linearColor(PALETTE.fog, 0.8));
    expectColor(look.skyLight, new Color(0x8fc0cf));
    expectColor(look.sun, new Color(0xa9d3e6));
    expectColor(look.seaDeep, linearColor(PALETTE.sea, 0.75));
    expectColor(look.spray, linearColor(0x9fc3c4, 0.5));
  });

  it('never hides more than 35 % of the road behind thick haze', () => {
    for (const { weather, look } of every) {
      if (look.hazeDensity > 0.0056) expect(look.hazeOnRoad, weather).toBeLessThanOrEqual(HAZE_LIMIT);
    }
  });

  it('marks the edges of the road with a dark base at any hour and in any weather', () => {
    for (const { hour, weather, look } of every) {
      expect(look.edges, `${weather} ${hour}`).toBeGreaterThanOrEqual(0.7);
    }
  });

  it('casts long shadows at dawn and dusk from opposite sides', () => {
    const [night, dawn, dusk] = [atmosphereOf('night', 'clear'), atmosphereOf('dawn', 'clear'), atmosphereOf('dusk', 'clear')];
    expect(dawn.sunFrom[1]).toBeLessThan(night.sunFrom[1]);
    expect(dusk.sunFrom[1]).toBeLessThan(night.sunFrom[1]);
    expect(Math.sign(dawn.sunFrom[0])).toBe(-Math.sign(dusk.sunFrom[0]));
  });

  it('switches the street lamps off at dawn and on at dusk during the race', () => {
    const dawn = atmosphereOf('dawn', 'clear');
    const dusk = atmosphereOf('dusk', 'clear');
    expect(lampsAt(dawn, 0)).toBeGreaterThan(lampsAt(dawn, 60));
    expect(lampsAt(dusk, 0)).toBeLessThan(lampsAt(dusk, 60));
    expect(lampsAt(dusk, 500)).toBe(dusk.lampsLater);
    expect(lampsAt(atmosphereOf('day', 'storm'), 30)).toBe(0);
  });

  it('gives every weather its own particles or ground', () => {
    const traits = WEATHERS.map((weather) => {
      const { flakes, mist, snow, sand, rain } = atmosphereOf('day', weather);
      return [flakes, mist, snow, sand, rain.share].join();
    });
    expect(new Set(traits).size).toBe(WEATHERS.length);
  });

  it('keeps the banks of mist off the road, even when they drift', () => {
    const track = buildTrack(peiraoVello);
    const landscape = new Landscape(track, WORLD_PLANS['peirao-vello'].relief);
    const banks = placeMist(track, landscape);
    expect(banks.length).toBeGreaterThan(20);
    for (const { x, z, radius } of banks) {
      expect(landscape.proximity(x, z).clearance - radius).toBeGreaterThan(3);
    }
  });
});
