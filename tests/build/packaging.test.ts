import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { describe, expect, it } from 'vitest';
import { toClassicScript } from '../../tools/build/classicScript';

const root = new URL('../../', import.meta.url);

function readJson(path: string): Record<string, unknown> {
  return JSON.parse(readFileSync(new URL(path, root), 'utf8')) as Record<string, unknown>;
}

const KNOWN_CARD_FIELDS = [
  'formatVersion',
  'name',
  'description',
  'version',
  'entry',
  'cover',
  'engine',
  'controls',
  'permissions',
  'webgpu',
  'unpacksFiles',
];

function pngSize(image: Buffer): [width: number, height: number] {
  expect(image.subarray(1, 4).toString('latin1')).toBe('PNG');
  return [image.readUInt32BE(16), image.readUInt32BE(20)];
}

describe('packaging', () => {
  it('loads as a classic script, which also works from an isolated origin', () => {
    const html = toClassicScript(
      '<script type="module" crossorigin src="./assets/a.js"></script><link rel="stylesheet" crossorigin href="./assets/a.css">',
    );
    expect(html).toBe('<script defer src="./assets/a.js"></script><link rel="stylesheet" href="./assets/a.css">');
  });

  it('describes the same version in the game card and the package', () => {
    const card = readJson('public/trebello-game.json');
    expect(card).toMatchObject({ formatVersion: 1, entry: 'index.html', cover: 'cover.png' });
    expect(card.version).toBe(readJson('package.json').version);
  });

  it('ships a cover of 600 by 800', () => {
    const cover = readFileSync(new URL('public/cover.png', root));
    expect(pngSize(cover)).toEqual([600, 800]);
  });

  it('writes in the game card only the fields that every version of the arcade understands', () => {
    const unknown = Object.keys(readJson('public/trebello-game.json')).filter((field) => !KNOWN_CARD_FIELDS.includes(field));
    expect(unknown).toEqual([]);
  });

  it('builds in less than 3 MB, with a square icon of 512 beside the page', { timeout: 60_000 }, async () => {
    const outDir = mkdtempSync(join(tmpdir(), 'fume-'));
    try {
      await build({ root: fileURLToPath(root), logLevel: 'silent', build: { outDir, emptyOutDir: true } });
      const icon = readFileSync(join(outDir, 'icon.png'));
      expect(pngSize(icon)).toEqual([512, 512]);
      const files = readdirSync(outDir, { recursive: true, encoding: 'utf8' }).map((name) => statSync(join(outDir, name)));
      const weight = files.filter((file) => file.isFile()).reduce((sum, { size }) => sum + size, 0);
      expect(weight).toBeLessThan(3_000_000);
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  });
});
