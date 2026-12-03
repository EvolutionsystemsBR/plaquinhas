import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { BUILTIN_FONTS, loadFontFile, getFont } from '../src/fonts';
import { textToPolygons } from '../src/geometry/text';
import { area } from '../src/geometry/poly';
import { parseFont } from '../src/fonts/parse';

const read = (f: string) => {
  const b = fs.readFileSync(new URL(`../src/fonts/${f}`, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};

describe('fonts', () => {
  it('ships 12 builtin OFL fonts with labels', () => {
    expect(BUILTIN_FONTS).toHaveLength(12);
    expect(BUILTIN_FONTS[0]).toMatchObject({ id: 'roboto-bold', label: 'Roboto Bold' });
    for (const f of BUILTIN_FONTS) expect(fs.existsSync(new URL(`../src/fonts/${f.file}`, import.meta.url))).toBe(true);
  });
  it('every builtin font renders pt-BR text', () => {
    for (const f of BUILTIN_FONTS) {
      const font = parseFont(read(f.file));
      const ps = textToPolygons(font, { id: 'x', kind: 'text', text: 'Ação Plaquinha', fontId: f.id, sizeMm: 8, xMm: 0, yMm: 0, slot: 2 });
      expect(area(ps), f.id).toBeGreaterThan(10);
    }
  });
  it('loadFontFile registers an uploaded font', () => {
    const { id, font } = loadFontFile(read('lobster-400.woff'), 'Minha.ttf');
    expect(id).toMatch(/^upload:/);
    expect(getFont(id)).toBe(font);
  });
});
