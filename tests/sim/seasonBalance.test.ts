import { Worker } from 'node:worker_threads';
import { describe, expect, it } from 'vitest';
import { TRACK_IDS, type TrackId } from '../../src/sim/track/types';
import {
  MOST_ON_ONE_TRACK,
  MOST_OVER_THE_SEASON,
  MOST_TRACKS_WON,
  mostWins,
  spreadOver,
  type TrackBalance,
} from '../../tools/balance/measure';

const LIMIT = { timeout: 120_000 };
const LEAST_GAINED = 2;

function measureApart(id: TrackId): Promise<TrackBalance> {
  return new Promise((resolve, reject) => {
    const worker = new Worker('./tools/balance/trackWorker.mjs', { workerData: { id, seed: 1 } });
    worker.once('message', resolve);
    worker.once('error', reject);
  });
}

describe('the balance of the season', () => {
  const measured = new Map(TRACK_IDS.map((id) => [id, measureApart(id)]));

  it.concurrent.each(TRACK_IDS)('keeps every vehicle within six percent on %s, with and without the shortcut', LIMIT, async (id) => {
    const { road, shortcut } = await measured.get(id)!;
    expect(spreadOver([road])).toBeLessThan(MOST_ON_ONE_TRACK);
    expect(spreadOver([shortcut])).toBeLessThan(MOST_ON_ONE_TRACK);
  });

  it.concurrent.each(TRACK_IDS)('makes a good jump on %s worth at least two seconds a race', LIMIT, async (id) => {
    const { gained } = await measured.get(id)!;
    expect(gained).toBeGreaterThan(LEAST_GAINED);
  });

  it.concurrent('keeps every vehicle within three percent over all the tracks, with and without the shortcut', LIMIT, async () => {
    const tracks = await Promise.all(measured.values());
    expect(spreadOver(tracks.map(({ road }) => road))).toBeLessThan(MOST_OVER_THE_SEASON);
    expect(spreadOver(tracks.map(({ shortcut }) => shortcut))).toBeLessThan(MOST_OVER_THE_SEASON);
  });

  it.concurrent('lets no vehicle be the best on more than half of the tracks, with and without the shortcut', LIMIT, async () => {
    const tracks = await Promise.all(measured.values());
    const most = tracks.length * MOST_TRACKS_WON;
    expect(mostWins(tracks.map(({ road }) => road)).wins).toBeLessThanOrEqual(most);
    expect(mostWins(tracks.map(({ shortcut }) => shortcut)).wins).toBeLessThanOrEqual(most);
  });
});
