import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const FOLDER = join(import.meta.dirname, '../../src/sim');

it('keeps chance and drawing out of the simulation', () => {
  const files = readdirSync(FOLDER, { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith('.ts'));
  expect(files.length).toBeGreaterThan(15);
  files.forEach((name) => {
    const code = readFileSync(join(FOLDER, name), 'utf8');
    expect(code, name).not.toMatch(/Math\.random|Date\.now|performance\.|from 'three|\/render\//);
  });
});
