import { describe, it, expect } from 'vitest';
import { buildRegions } from '../src/geometry/regions';
import { plateOutline } from '../src/geometry/outline';
import { area, intersection } from '../src/geometry/poly';
import { textToPolygons } from '../src/geometry/text';
import { defaultProject } from '../src/model/defaults';
import type { Project, TextElement } from '../src/model/types';
import { loadTestFont } from './fontFixture';
import { bbox } from './helpers';

const font = loadTestFont();
const fonts = new Map([['roboto-bold', font]]);
const text = (o: Partial<TextElement>): TextElement => ({
  id: Math.random().toString(), kind: 'text', text: 'PLACA', fontId: 'roboto-bold', sizeMm: 10, xMm: 0, yMm: 0, slot: 2, ...o,
});
const project = (elements: TextElement[]): Project => ({ ...defaultProject(), elements });

describe('buildRegions', () => {
  it('regions tile the outline', () => {
    const p = project([text({}), text({ text: 'X', yMm: 8, slot: 3 })]);
    const regions = buildRegions(p, fonts);
    const total = regions.reduce((s, r) => s + area(r.polygons), 0);
    expect(Math.abs(total - area([plateOutline(p.plate)]))).toBeLessThan(0.5);
  });
  it('later element wins overlap', () => {
    const a = text({ text: 'OOO', slot: 2 });
    const b = text({ text: 'III', slot: 3, xMm: 2 });
    const regions = buildRegions(project([a, b]), fonts);
    const r2 = regions.find((r) => r.slot === 2)!.polygons;
    const r3 = regions.find((r) => r.slot === 3)!.polygons;
    expect(area(intersection(r2, r3))).toBeLessThan(0.01);
    expect(Math.abs(area(r3) - area(textToPolygons(font, b)))).toBeLessThan(0.05);
  });
  it('clips art to outline', () => {
    const p = project([text({ xMm: 60, sizeMm: 12 })]);
    const r2 = buildRegions(p, fonts).find((r) => r.slot === 2)!;
    const b = bbox(r2.polygons);
    expect(b.maxX).toBeLessThanOrEqual(40.001);
    expect(b.minY).toBeGreaterThanOrEqual(-15.001);
  });
  it('no elements gives only the base region', () => {
    const regions = buildRegions(project([]), fonts);
    expect(regions).toHaveLength(1);
    expect(regions[0].slot).toBe(1);
  });
  it('element on base slot merges into base', () => {
    const regions = buildRegions(project([text({ slot: 1 })]), fonts);
    expect(regions).toHaveLength(1);
  });
  it('text with unknown font is skipped', () => {
    const regions = buildRegions(project([text({ fontId: 'nope' })]), fonts);
    expect(regions).toHaveLength(1);
  });
  it('relief keeps one region per slot and height', () => {
    const p: Project = { ...project([text({ heightMm: 1 }), text({ text: 'X', yMm: 9, heightMm: 2 }), text({ text: 'Y', yMm: -9, slot: 1 })]) };
    p.plate = { ...p.plate, mode: 'relief' };
    const regions = buildRegions(p, fonts);
    const key = regions.map((r) => `${r.slot}:${r.heightMm}`).sort();
    expect(key).toEqual(['1:0', '1:1', '2:1', '2:2']);
  });
});
