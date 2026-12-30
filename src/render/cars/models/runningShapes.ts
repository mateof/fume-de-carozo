import type { BufferGeometry } from 'three';
import { ShapeBuilder } from '../../core/ShapeBuilder';
import { TYRE, WOOD_DARK, WOOD_LIGHT } from './materials';

export const RUNNING_SHAPES = ['slick', 'tractor', 'small', 'cart', 'leg'] as const;
export type RunningShape = (typeof RUNNING_SHAPES)[number];

const ACROSS: [number, number, number] = [Math.PI / 2, 0, 0];

function slick(): BufferGeometry {
  return new ShapeBuilder()
    .cylinder(1, 1, 0.94, 16, TYRE, { turn: ACROSS })
    .cylinder(0.6, 0.6, 1, 8, 0x9fb0b3, { turn: ACROSS })
    .box([0.9, 0.24, 1.02], TYRE)
    .build();
}

function tractor(): BufferGeometry {
  const builder = new ShapeBuilder()
    .cylinder(0.88, 0.88, 0.94, 14, TYRE, { turn: ACROSS })
    .cylinder(0.52, 0.52, 1, 10, 0xf2e3b0, { turn: ACROSS });
  const lugs = 11;
  for (let i = 0; i < lugs; i++) {
    const angle = (i / lugs) * Math.PI * 2;
    builder.box([0.2, 0.2, 0.94], 0x59656a, {
      at: [Math.cos(angle) * 0.9, Math.sin(angle) * 0.9, 0],
      turn: [0, 0, angle],
    });
  }
  return builder.build();
}

function small(): BufferGeometry {
  return new ShapeBuilder()
    .cylinder(1, 1, 0.92, 12, TYRE, { turn: ACROSS })
    .cylinder(0.58, 0.58, 1, 6, 0xd9d4c0, { turn: ACROSS })
    .build();
}

function cart(): BufferGeometry {
  return new ShapeBuilder()
    .cylinder(1, 1, 0.8, 16, 0x8f9797, { turn: ACROSS })
    .cylinder(0.88, 0.88, 0.9, 14, WOOD_LIGHT, { turn: ACROSS })
    .cylinder(0.22, 0.22, 1, 8, WOOD_DARK, { turn: ACROSS })
    .box([1.6, 0.26, 0.94], WOOD_DARK)
    .build();
}

function leg(): BufferGeometry {
  return new ShapeBuilder()
    .cylinder(0.5, 0.38, 0.82, 7, 0xc58540, { at: [0, -0.41, 0] })
    .cylinder(0.4, 0.5, 0.2, 7, 0x3a2a20, { at: [0, -0.9, 0] })
    .build();
}

const BUILDERS: Record<RunningShape, () => BufferGeometry> = { slick, tractor, small, cart, leg };

export function createRunningShape(shape: RunningShape): BufferGeometry {
  return BUILDERS[shape]();
}
