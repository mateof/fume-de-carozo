import { Group, InstancedMesh, type Material, Mesh, Points, type Texture } from 'three';
import { HAS_DUNES } from '../../atmosphere/choices';
import type { HourId } from '../../atmosphere/hours';
import type { RaceConditions, RaceState } from '../../sim/types';
import type { Track } from '../../sim/track/types';
import type { Atmosphere } from '../atmosphere/looks';
import type { SurfaceUniforms } from '../atmosphere/surface';
import { createLighthouseBeam } from './beam';
import { CourseProps } from './courseProps';
import { Landscape } from './landscape';
import { placeLamps } from './lamps';
import { createLightSmears, type LightSmears } from './lightSmears';
import { createOilSlicks } from './oilSlicks';
import { createRails } from './rails';
import { createRoadMesh } from './road';
import { createRoadMaterial } from './roadMaterial';
import { addCourseMarks } from './scenery';
import { createSurges, type Surges } from './surges';
import { createTerrain } from './terrain';
import { createWater } from './water';
import { WeatherMarks } from './weatherMarks';
import type { Moving, WorldPlan } from './worldPlan';
import { WORLD_PLANS } from './worlds';

export interface SharedLooks {
  noise: Texture;
  solid: Material;
  marks: Material;
  lamp: Material;
  surface: SurfaceUniforms;
  hazeLimit: { value: number };
}

const BEAM_TURN = 0.55;
const HALFWAY_STEPS = 12;

export class World {
  readonly group = new Group();
  readonly landscape: Landscape;
  private readonly plan: WorldPlan;
  private readonly parts: {
    props: CourseProps;
    water: ReturnType<typeof createWater>;
    slicks: ReturnType<typeof createOilSlicks>;
    smears: LightSmears;
    marks: WeatherMarks;
    surges: Surges;
    beam: ReturnType<typeof createLighthouseBeam> | null;
    moving: Moving[];
  };

  private constructor(
    readonly track: Track,
    private readonly shared: SharedLooks,
    landscape: Landscape,
    parts: World['parts'],
  ) {
    this.plan = WORLD_PLANS[track.definition.id];
    this.landscape = landscape;
    this.parts = parts;
  }

  static build(track: Track, shared: SharedLooks): World {
    const steps = World.assemble(track, shared);
    for (;;) {
      const step = steps.next();
      if (step.done) return step.value;
    }
  }

  static *assemble(track: Track, shared: SharedLooks): Generator<number, World> {
    const plan = WORLD_PLANS[track.definition.id];
    const { noise, solid, marks, surface } = shared;
    const group = new Group();
    let assembled = false;
    try {
      const landscape = new Landscape(track, plan.relief);
      const lamps = placeLamps(track, landscape, plan.lamps);
      yield 0.05;
      for (const share of createTerrain(group, { track, landscape, plan, lamps, noise, surface })) yield 0.05 + share * 0.45;
      const road = createRoadMaterial({
        noise,
        loopLength: track.main.length,
        verge: track.main.verge,
        look: plan.road,
        surface,
        hazeLimit: shared.hazeLimit,
      });
      group.add(createRoadMesh(track, track.main, landscape, lamps, road));
      group.add(createRoadMesh(track, track.shortcut, landscape, lamps, road));
      yield 0.6;
      group.add(createRails(track, marks));
      yield 0.68;
      const moving = yield* spread(plan.decorate({ group, track, landscape, solid, marks }), 0.68, 0.84);
      yield 0.84;
      addCourseMarks(group, track, lamps, marks, shared.lamp);
      const props = new CourseProps(track, marks);
      group.add(props.group);
      yield 0.92;
      const water = createWater(noise, plan.water);
      const slicks = createOilSlicks(track, noise);
      const smears = createLightSmears(lamps, noise);
      const weather = new WeatherMarks(track, landscape, noise, marks);
      const surges = createSurges(track, noise, marks);
      group.add(water.mesh, slicks.mesh, smears.group, weather.group, surges.group);
      const beam = plan.beam ? createLighthouseBeam() : null;
      if (beam && plan.beam) {
        const { x, z, rise } = plan.beam;
        beam.position.set(x, landscape.height(x, z) + rise, z);
        group.add(beam);
      }
      const world = new World(track, shared, landscape, { props, water, slicks, smears, marks: weather, surges, beam, moving });
      world.group.add(group);
      assembled = true;
      return world;
    } finally {
      if (!assembled) release(group, shared);
    }
  }

  get props(): CourseProps {
    return this.parts.props;
  }

  adapt(atmosphere: Atmosphere, hour: HourId): Atmosphere {
    const own = this.plan.adapt?.(atmosphere, hour) ?? atmosphere;
    return HAS_DUNES[this.track.definition.id] ? own : { ...own, sand: 0 };
  }

  apply(look: Atmosphere, conditions: RaceConditions): void {
    const { water, slicks, beam, marks } = this.parts;
    const { uniforms } = water.material;
    uniforms.deepColor.value.copy(look.seaDeep);
    uniforms.crestColor.value.copy(look.seaCrest);
    uniforms.glintColor.value.copy(look.glint);
    uniforms.foam.value = look.foam;
    uniforms.moonDirection.value.set(...look.sunFrom).normalize();
    slicks.material.uniforms.edges.value = look.edges;
    if (beam) {
      beam.visible = look.beam > 0;
      beam.material.uniforms.power.value = look.beam;
    }
    this.parts.surges.setLight(look.airlight);
    marks.apply(look, conditions);
  }

  shine(lamps: number, look: Atmosphere): void {
    this.parts.smears.setPower(lamps, look.wet, 1 - Math.max(look.snow * 0.7, look.mist * 0.5));
  }

  update(state: RaceState, raceTime: number, time: number, dt: number, pixelScale: number, calm: boolean): void {
    const { props, water, slicks, smears, surges, beam, moving } = this.parts;
    water.material.uniforms.time.value = time;
    slicks.material.uniforms.time.value = time;
    props.update(state, raceTime, dt);
    smears.update(time, pixelScale);
    surges.update(raceTime, time, calm);
    if (beam) beam.rotation.y = time * BEAM_TURN;
    for (const item of moving) item.update(time);
  }

  updateWeather(...step: Parameters<WeatherMarks['update']>): void {
    this.parts.marks.update(...step);
  }

  dispose(): void {
    this.group.removeFromParent();
    release(this.group, this.shared);
  }
}

function* spread<T>(work: Generator<void, T>, from: number, to: number): Generator<number, T> {
  for (let steps = 1; ; steps++) {
    const step = work.next();
    if (step.done) return step.value;
    yield from + ((to - from) * steps) / (steps + HALFWAY_STEPS);
  }
}

function release(group: Group, { solid, marks, lamp }: SharedLooks): void {
  const kept = new Set<Material>([solid, marks, lamp]);
  group.traverse((item) => {
    if (!(item instanceof Mesh || item instanceof Points)) return;
    item.geometry.dispose();
    if (item instanceof InstancedMesh) item.dispose();
    const materials: Material[] = Array.isArray(item.material) ? item.material : [item.material];
    for (const material of materials) if (!kept.has(material)) material.dispose();
  });
}
