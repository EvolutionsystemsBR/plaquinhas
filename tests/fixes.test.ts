import { describe, it, expect } from 'vitest';
import { detectIssues } from '../src/printability/detect';
import { applyFixes, proposeFix } from '../src/printability/fixes';
import { buildRegions } from '../src/geometry/regions';
import { plateOutline } from '../src/geometry/outline';
import { area, difference, intersection, union } from '../src/geometry/poly';
import { defaultProject } from '../src/model/defaults';
import type { ColorRegion, Polygon, Project, Slot } from '../src/model/types';

const rect = (x0: number, y0: number, x1: number, y1: number): Polygon => ({ outer: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], holes: [] });
const project = (): Project => defaultProject();
const regionsOf = (p: Project, art: { slot: Slot; polygons: Polygon[] }[]): ColorRegion[] => {
  const outline = [plateOutline(p.plate)];
  const base = difference(outline, union(art.flatMap((a) => a.polygons)));
  return [{ slot: 1, polygons: base }, ...art.map((a) => ({ slot: a.slot, polygons: union(a.polygons) }))];
};
const expectTiling = (p: Project, regions: ColorRegion[]) => {
  const total = regions.reduce((s, r) => s + area(r.polygons), 0);
  expect(Math.abs(total - area([plateOutline(p.plate)]))).toBeLessThan(0.05);
  for (let i = 0; i < regions.length; i++) for (let j = i + 1; j < regions.length; j++) {
    expect(area(intersection(regions[i].polygons, regions[j].polygons))).toBeLessThan(0.01);
  }
};
const fixFirst = (p: Project, regions: ColorRegion[], kind: string) => {
  const issue = detectIssues(p, regions).find((i) => i.kind === kind)!;
  const fix = proposeFix(issue, p)!;
  expect(fix).not.toBeNull();
  return applyFixes(regions, [fix], p);
};

describe('geometry fixes', () => {
  it('thickening removes the thin line', () => {
    const p = project();
    const fixed = fixFirst(p, regionsOf(p, [{ slot: 2, polygons: [rect(-10, 0, 10, 0.4)] }]), 'thin');
    expect(detectIssues(p, fixed)).toEqual([]);
    expectTiling(p, fixed);
  });
  it('removing an island sends its area to the base', () => {
    const p = project();
    const fixed = fixFirst(p, regionsOf(p, [{ slot: 3, polygons: [rect(0, 0, 0.5, 0.5)] }]), 'island');
    expect(fixed.map((r) => r.slot)).toEqual([1]);
    expectTiling(p, fixed);
  });
  it('widening removes the narrow gap', () => {
    const p = project();
    const regions = regionsOf(p, [{ slot: 2, polygons: [rect(-10, 0, 10, 3)] }, { slot: 3, polygons: [rect(-10, 3.2, 10, 6)] }]);
    const fixed = fixFirst(p, regions, 'gap');
    expect(detectIssues(p, fixed).filter((i) => i.kind === 'gap')).toEqual([]);
    expectTiling(p, fixed);
  });
  it('fixes keep regions tiling with overlapping neighbours', () => {
    const p = project();
    const regions = regionsOf(p, [{ slot: 2, polygons: [rect(-10, 0, 10, 0.4)] }, { slot: 3, polygons: [rect(-10, 0.4, 10, 5)] }]);
    const fixed = fixFirst(p, regions, 'thin');
    expectTiling(p, fixed);
  });
  it('fixes survive without elements', () => {
    const p = project();
    p.fixes = [{ id: 'f', kind: 'add', slot: 2, polygons: [rect(-5, -5, 5, 5)], label: 'x' }];
    const regions = buildRegions(p, new Map());
    expect(area(regions.find((r) => r.slot === 2)!.polygons)).toBeCloseTo(100, 3);
    expectTiling(p, regions);
  });
});
