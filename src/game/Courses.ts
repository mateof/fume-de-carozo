import { buildRoutes, type Routes } from '../sim/ai/drivingLine';
import { buildTrack } from '../sim/track/buildTrack';
import { TRACKS } from '../sim/track/catalog';
import type { Track, TrackId } from '../sim/track/types';

export class Courses {
  private readonly tracks = new Map<TrackId, Track>();
  private readonly routes = new Map<TrackId, Routes>();

  track(id: TrackId): Track {
    const track = this.tracks.get(id) ?? buildTrack(TRACKS[id]);
    this.tracks.set(id, track);
    return track;
  }

  routesOf(id: TrackId): Routes {
    const routes = this.routes.get(id) ?? buildRoutes(this.track(id));
    this.routes.set(id, routes);
    return routes;
  }
}
