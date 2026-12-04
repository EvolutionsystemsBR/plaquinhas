import { describe, it, expect } from 'vitest';
import { detectIssues, limits } from '../src/printability/detect';
import { buildRegions } from '../src/geometry/regions';
import { plateOutline } from '../src/geometry/outline';
import { difference, union } from '../src/geometry/poly';
import { defaultProject } from '../src/model/defaults';
import type { ColorRegion, Nozzle, Polygon, Project, Slot } from '../src/model/types';
import { loadTestFont } from './fontFixture';

const fonts = new Map([['roboto-bold', loadTestFont()]]);
const rect = (x0: number, y0: number, x1: number, y1: number): Polygon => ({ outer: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], holes: [] });
const project = (nozzle: Nozzle = 0.4, mode: 'flush' | 'relief' = 'flush'): Project => {
  const p = defaultProject();
  p.plate.mode = mode;
  p.profile = { nozzleMm: nozzle, layerHeightMm: nozzle / 2 };
  return p;
};
/** Regiões de arte + base = resto do contorno. */
const regionsOf = (p: Project, art: { slot: Slot; polygons: Polygon[] }[]): ColorRegion[] => {
  const outline = [plateOutline(p.plate)];
  const base = difference(outline, union(art.flatMap((a) => a.polygons)));
  return [{ slot: 1, polygons: base }, ...art.map((a) => ({ slot: a.slot, polygons: union(a.polygons) }))];
};

describe('limits', () => {
  it('follows the spec', () => {
    const l = limits(0.4);
    expect(l.minLineMm).toBeCloseTo(0.6, 9);
    expect(l.minGapMm).toBeCloseTo(0.4, 9);
    expect(l.minIslandMm2).toBeCloseTo(0.64, 9);
  });
});

describe('detectIssues', () => {
  it('finds a thin line', () => {
    const p = project();
    const issues = detectIssues(p, regionsOf(p, [{ slot: 2, polygons: [rect(-10, 0, 10, 0.4)] }]));
    const thin = issues.filter((i) => i.kind === 'thin');
    expect(thin).toHaveLength(1);
    expect(thin[0].slot).toBe(2);
    expect(thin[0].widthMm).toBeCloseTo(0.4, 1);
  });
  it('accepts a wide enough line', () => {
    const p = project();
    expect(detectIssues(p, regionsOf(p, [{ slot: 2, polygons: [rect(-10, 0, 10, 1)] }]))).toEqual([]);
  });
  it('finds a tiny island', () => {
    const p = project();
    const issues = detectIssues(p, regionsOf(p, [{ slot: 3, polygons: [rect(0, 0, 0.5, 0.5)] }]));
    expect(issues.map((i) => i.kind)).toContain('island');
  });
  it('finds a narrow gap between two arts', () => {
    const p = project();
    const issues = detectIssues(p, regionsOf(p, [{ slot: 2, polygons: [rect(-10, 0, 10, 3)] }, { slot: 3, polygons: [rect(-10, 3.2, 10, 6)] }]));
    const gaps = issues.filter((i) => i.kind === 'gap');
    expect(gaps).toHaveLength(1);
    expect(gaps[0].slot).toBeNull();
    expect(gaps[0].widthMm).toBeCloseTo(0.2, 1);
  });
  it('touching colors are not a gap', () => {
    const p = project();
    expect(detectIssues(p, regionsOf(p, [{ slot: 2, polygons: [rect(-10, 0, 10, 3)] }, { slot: 3, polygons: [rect(-10, 3, 10, 6)] }]))).toEqual([]);
  });
  it('ignores rounding slivers', () => {
    const p = project();
    p.elements.push({ id: 't', kind: 'text', text: 'Plaquinha', fontId: 'roboto-bold', sizeMm: 10, xMm: 0, yMm: 0, slot: 2 });
    expect(detectIssues(p, buildRegions(p, fonts)).filter((i) => i.kind === 'thin')).toEqual([]);
  });
  it('small text with a big nozzle has thin strokes', () => {
    const p = project(0.8);
    p.elements.push({ id: 't', kind: 'text', text: 'Plaquinha', fontId: 'roboto-bold', sizeMm: 3, xMm: 0, yMm: 0, slot: 2 });
    expect(detectIssues(p, buildRegions(p, fonts)).some((i) => i.kind === 'thin')).toBe(true);
  });
  it('relief only checks raised regions', () => {
    const p = project(0.4, 'relief');
    const regions: ColorRegion[] = regionsOf(p, [{ slot: 2, polygons: [rect(-10, 0, 10, 0.4)] }]).map((r) => ({ ...r, heightMm: r.slot === 1 ? 0 : 1 }));
    expect(detectIssues(p, regions).map((i) => i.kind)).toEqual(['thin']);
  });
});
