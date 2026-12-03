import { describe, it, expect } from 'vitest';
import { textToPolygons } from '../src/geometry/text';
import { area } from '../src/geometry/poly';
import { loadTestFont } from './fontFixture';
import { bbox } from './helpers';
import type { TextElement } from '../src/model/types';

const font = loadTestFont();
const el = (o: Partial<TextElement>): TextElement => ({
  id: 't', kind: 'text', text: 'H', fontId: 'roboto-bold', sizeMm: 10, xMm: 0, yMm: 0, slot: 2, ...o,
});

describe('textToPolygons', () => {
  it('keeps counters', () => {
    const ps = textToPolygons(font, el({ text: 'O' }));
    expect(ps).toHaveLength(1);
    expect(ps[0].holes).toHaveLength(1);
    expect(area(ps)).toBeLessThan(area([{ outer: ps[0].outer, holes: [] }]));
  });
  it('cap height equals sizeMm', () => {
    const b = bbox(textToPolygons(font, el({ text: 'H', sizeMm: 10 })));
    expect(Math.abs(b.maxY - b.minY - 10)).toBeLessThan(0.2);
  });
  it('centers text on xMm, yMm', () => {
    const b = bbox(textToPolygons(font, el({ text: 'HH', xMm: 5, yMm: -3 })));
    expect(Math.abs((b.minX + b.maxX) / 2 - 5)).toBeLessThan(0.2);
    expect(Math.abs((b.minY + b.maxY) / 2 + 3)).toBeLessThan(0.2);
  });
  it('empty text gives no polygons', () => {
    expect(textToPolygons(font, el({ text: '' }))).toEqual([]);
    expect(textToPolygons(font, el({ text: '   ' }))).toEqual([]);
  });
  it('keeps accents of pt-BR text', () => {
    const ps = textToPolygons(font, el({ text: 'ã' }));
    expect(ps.length).toBeGreaterThanOrEqual(2);
  });
});

describe('multi-line text', () => {
  const lines = (ps: ReturnType<typeof textToPolygons>) => {
    const b = bbox(ps);
    const mid = (b.minY + b.maxY) / 2;
    const top = ps.filter((p) => p.outer.every(([, y]) => y > mid));
    const bottom = ps.filter((p) => p.outer.every(([, y]) => y < mid));
    return { top: bbox(top), bottom: bbox(bottom) };
  };

  it('stacks two lines with 1.4x line spacing', () => {
    const b = bbox(textToPolygons(font, el({ text: 'H\nH', sizeMm: 10 })));
    expect(Math.abs(b.maxY - b.minY - 24)).toBeLessThan(0.3);
  });
  it('centers the whole block on xMm, yMm', () => {
    const b = bbox(textToPolygons(font, el({ text: 'HHHH\nH', xMm: 4, yMm: 2 })));
    expect(Math.abs((b.minX + b.maxX) / 2 - 4)).toBeLessThan(0.2);
    expect(Math.abs((b.minY + b.maxY) / 2 - 2)).toBeLessThan(0.2);
  });
  it('aligns lines to the left', () => {
    const { top, bottom } = lines(textToPolygons(font, el({ text: 'HHHH\nH', align: 'left' })));
    expect(Math.abs(top.minX - bottom.minX)).toBeLessThan(0.05);
  });
  it('aligns lines to the right', () => {
    const { top, bottom } = lines(textToPolygons(font, el({ text: 'HHHH\nH', align: 'right' })));
    expect(Math.abs(top.maxX - bottom.maxX)).toBeLessThan(0.05);
  });
  it('centers lines by default', () => {
    const { top, bottom } = lines(textToPolygons(font, el({ text: 'HHHH\nH' })));
    expect(Math.abs((top.minX + top.maxX) / 2 - (bottom.minX + bottom.maxX) / 2)).toBeLessThan(0.05);
  });
});
