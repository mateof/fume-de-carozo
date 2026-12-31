import { buildRoutes } from '../../src/sim/ai/drivingLine';
import { buildTrack } from '../../src/sim/track/buildTrack';
import { TRACKS } from '../../src/sim/track/catalog';
import { VEHICLE_SPECS, VEHICLES, type VehicleId } from '../../src/sim/vehicles';
import { WEATHERS } from '../../src/sim/weather';
import { MOST_ON_ONE_TRACK, MOST_OVER_THE_SEASON, MOST_TRACKS_WON, mostWins, PILOTS, raceAlone, type VehicleShares } from './measure';

const SEEDS = (process.argv[2] ?? '1,2,3').split(',').map(Number);
const TIME_PER_TOP_SPEED = 1.1;

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function verdict(spread: number, most: number): string {
  const limit = `${(most * 100).toFixed(0)} %`;
  return spread < most * 100 ? `within ${limit}` : `OVER ${limit}`;
}

function percent(share: number): string {
  return `${share >= 0 ? '+' : ''}${(share * 100).toFixed(2)}`;
}

function spreadOf(shares: number[][]): number {
  const means = shares.map(mean);
  return (Math.max(...means) - Math.min(...means)) * 100;
}

interface PilotReport {
  table: Record<string, string | number>[];
  tracks: VehicleShares[];
}

function measurePilot(pilot: keyof typeof PILOTS): PilotReport {
  const tracks: VehicleShares[] = [];
  const relative = new Map<VehicleId, number[]>(VEHICLES.map((vehicle) => [vehicle, []]));
  const rows = new Map<VehicleId, Record<string, string | number>>(VEHICLES.map((vehicle) => [vehicle, {}]));
  const podiums = new Map<VehicleId, number>(VEHICLES.map((vehicle) => [vehicle, 0]));
  const falls = new Map<VehicleId, number>(VEHICLES.map((vehicle) => [vehicle, 0]));
  for (const definition of Object.values(TRACKS)) {
    const track = buildTrack(definition);
    const routes = buildRoutes(track);
    const raced = relative.get(VEHICLES[0])!.length;
    for (const weather of WEATHERS) {
      const times = VEHICLES.map((vehicle) => {
        const results = SEEDS.map((seed) => raceAlone(track, routes, vehicle, weather, PILOTS[pilot], seed));
        falls.set(vehicle, falls.get(vehicle)! + results.reduce((sum, result) => sum + result.falls, 0));
        return { vehicle, time: mean(results.map((result) => result.time)) };
      }).sort((a, b) => a.time - b.time);
      const average = mean(times.map(({ time }) => time));
      times.forEach(({ vehicle, time }, place) => {
        rows.get(vehicle)![`${definition.id} ${weather}`] = `${time.toFixed(2)} (${place + 1})`;
        relative.get(vehicle)!.push(time / average - 1);
        if (place < 3) podiums.set(vehicle, podiums.get(vehicle)! + 1);
      });
    }
    tracks.push(Object.fromEntries([...relative].map(([vehicle, shares]) => [vehicle, mean(shares.slice(raced))])) as VehicleShares);
    const spread = spreadOf([...relative.values()].map((shares) => shares.slice(raced)));
    console.log(`${pilot} driver on ${definition.id}, best to worst ${spread.toFixed(2)} %, ${verdict(spread, MOST_ON_ONE_TRACK)}`);
  }
  const table = VEHICLES.map((vehicle) => {
    const share = mean(relative.get(vehicle)!);
    const { topSpeed } = VEHICLE_SPECS[vehicle];
    return {
      vehicle,
      ...rows.get(vehicle)!,
      'mean %': percent(share),
      top3: podiums.get(vehicle)!,
      falls: falls.get(vehicle)!,
      topSpeed,
      'even topSpeed': (topSpeed * (1 + share / TIME_PER_TOP_SPEED)).toFixed(3),
    };
  }).sort((a, b) => Number(a['mean %']) - Number(b['mean %']));
  return { table, tracks };
}

for (const pilot of Object.keys(PILOTS) as (keyof typeof PILOTS)[]) {
  const { table, tracks } = measurePilot(pilot);
  const spread = Number(table[table.length - 1]['mean %']) - Number(table[0]['mean %']);
  console.log(`\n${pilot} driver, best to worst ${spread.toFixed(2)} % over the season, ${verdict(spread, MOST_OVER_THE_SEASON)}`);
  const { vehicle, wins } = mostWins(tracks);
  const fair = wins <= tracks.length * MOST_TRACKS_WON ? 'within half' : 'OVER half';
  console.log(`${pilot} driver, most tracks won: ${vehicle}, ${wins} of ${tracks.length}, ${fair}`);
  console.table(table);
}
