import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { toClassicScript } from '../../tools/build/classicScript';

const root = new URL('../../', import.meta.url);

function readJson(path: string): Record<string, unknown> {
  return JSON.parse(readFileSync(new URL(path, root), 'utf8')) as Record<string, unknown>;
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
    expect(cover.subarray(1, 4).toString('latin1')).toBe('PNG');
    expect([cover.readUInt32BE(16), cover.readUInt32BE(20)]).toEqual([600, 800]);
  });
});
