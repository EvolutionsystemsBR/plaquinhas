import { describe, it, expect } from 'vitest';
import { suggestParameters, scaleProject } from '../src/printability/suggest';
import { detectIssues } from '../src/printability/detect';
import { buildRegions } from '../src/geometry/regions';
import { defaultProject } from '../src/model/defaults';
import type { Nozzle, Project } from '../src/model/types';
import { loadTestFont } from './fontFixture';

const fonts = new Map([['roboto-bold', loadTestFont()]]);
const build = (p: Project) => buildRegions(p, fonts);
const smallText = (nozzle: Nozzle, sizeMm = 3, widthMm = 80): Project => {
  const p = defaultProject();
  p.plate.widthMm = widthMm;
  p.profile = { nozzleMm: nozzle, layerHeightMm: nozzle / 2 };
  p.elements.push({ id: 't', kind: 'text', text: 'Plaquinha', fontId: 'roboto-bold', sizeMm, xMm: 0, yMm: 0, slot: 2 });
  return p;
};

describe('suggestParameters', () => {
  it('suggests a smaller nozzle that solves everything', () => {
    const p = smallText(0.8);
    const nozzle = suggestParameters(p, build).find((s) => s.id === 'nozzle')!;
    expect(nozzle.remaining).toBe(0);
    nozzle.apply(p);
    expect(p.profile.nozzleMm).toBeLessThan(0.8);
    expect(p.profile.layerHeightMm).toBe({ 0.2: 0.1, 0.4: 0.2, 0.6: 0.3 }[p.profile.nozzleMm as 0.2 | 0.4 | 0.6]);
    expect(detectIssues(p, build(p))).toEqual([]);
  });
  it('suggests a scale that solves everything', () => {
    const p = smallText(0.4);
    const scale = suggestParameters(p, build).find((s) => s.id === 'scale')!;
    expect(scale.remaining).toBe(0);
    expect(scale.label).toMatch(/^Aumentar a plaquinha em \d+%$/);
    scale.apply(p);
    expect(detectIssues(p, build(p))).toEqual([]);
  });
  it('scale suggestion respects the bed', () => {
    const p = smallText(0.4, 3, 250);
    expect(suggestParameters(p, build).find((s) => s.id === 'scale')).toBeUndefined();
  });
  it('nothing to suggest when everything prints', () => {
    expect(suggestParameters(smallText(0.4, 10), build)).toEqual([]);
  });
});

describe('scaleProject', () => {
  it('scales plate and elements and drops saved fixes', () => {
    const p = smallText(0.4);
    p.elements[0].xMm = 10;
    p.fixes = [{ id: 'f', kind: 'remove', slot: 2, polygons: [], label: '' }];
    scaleProject(p, 1.5);
    expect(p.plate.widthMm).toBe(120);
    expect(p.plate.heightMm).toBe(45);
    expect(p.elements[0].xMm).toBe(15);
    expect((p.elements[0] as { sizeMm: number }).sizeMm).toBe(4.5);
    expect(p.fixes).toEqual([]);
    expect(p.plate.thicknessMm).toBe(3);
  });
});
