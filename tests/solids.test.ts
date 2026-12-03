import { describe, it, expect } from 'vitest';
import { extrude, buildSolids } from '../src/geometry/solids';
import { buildRegions } from '../src/geometry/regions';
import { plateOutline } from '../src/geometry/outline';
import { area, difference } from '../src/geometry/poly';
import { defaultProject } from '../src/model/defaults';
import type { Mesh, Project, TextElement } from '../src/model/types';
import { loadTestFont } from './fontFixture';
import { sq, poly } from './helpers';

const fonts = new Map([['roboto-bold', loadTestFont()]]);

const volume = (m: Mesh) => {
  let v = 0;
  const p = (i: number) => m.vertices.slice(i * 3, i * 3 + 3);
  for (let t = 0; t < m.triangles.length; t += 3) {
    const [a, b, c] = [p(m.triangles[t]), p(m.triangles[t + 1]), p(m.triangles[t + 2])];
    v += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  }
  return v / 6;
};
const isManifold = (m: Mesh) => {
  const edges = new Map<string, number>();
  for (let t = 0; t < m.triangles.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = m.triangles[t + k], b = m.triangles[t + ((k + 1) % 3)];
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  return [...edges.values()].every((n) => n === 2);
};
const centroidX = (m: Mesh) => {
  let s = 0;
  for (let i = 0; i < m.vertices.length; i += 3) s += m.vertices[i];
  return s / (m.vertices.length / 3);
};
const zRange = (m: Mesh) => {
  const zs = m.vertices.filter((_, i) => i % 3 === 2);
  return [Math.min(...zs), Math.max(...zs)];
};
const text = (o: Partial<TextElement>): TextElement => ({
  id: 't', kind: 'text', text: 'ABC', fontId: 'roboto-bold', sizeMm: 10, xMm: 0, yMm: 0, slot: 2, ...o,
});
const project = (mode: 'flush' | 'relief', elements: TextElement[]): Project => {
  const p = defaultProject();
  return { ...p, plate: { ...p.plate, mode }, elements };
};

describe('extrude', () => {
  it('square is manifold with outward normals', () => {
    const m = extrude([poly(sq(0, 0, 10))], 0, 2);
    expect(isManifold(m)).toBe(true);
    expect(volume(m)).toBeCloseTo(200, 3);
  });
  it('square with hole', () => {
    const m = extrude(difference([poly(sq(0, 0, 10))], [poly(sq(0, 0, 4))]), 0, 2);
    expect(isManifold(m)).toBe(true);
    expect(volume(m)).toBeCloseTo(168, 3);
  });
  it('text with counters stays manifold with positive volume', () => {
    const regions = buildRegions(project('relief', [text({ text: 'ABO8' })]), fonts);
    const art = regions.find((r) => r.slot === 2)!;
    const m = extrude(art.polygons, 0, 1);
    expect(isManifold(m)).toBe(true);
    expect(volume(m)).toBeCloseTo(area(art.polygons), 3);
  });
});

describe('buildSolids', () => {
  it('flush: total volume equals outline area x thickness', () => {
    {
      const p = project('flush', [text({})]);
      const solids = buildSolids(p, buildRegions(p, fonts));
      const total = solids.reduce((s, x) => s + volume(x.mesh), 0);
      const expected = area([plateOutline(p.plate)]) * p.plate.thicknessMm;
      expect(Math.abs(total - expected) / expected).toBeLessThan(0.01);
      expect(solids.map((s) => s.name).sort()).toEqual(['Cor 1', 'Cor 2']);
    }
  });
  it('relief: elements rise above the plate by their own height', () => {
    const a = text({ yMm: 6, heightMm: 1 });
    const b = text({ text: 'XYZ', yMm: -7, heightMm: 2.5 });
    const p = project('relief', [a, b]);
    const regions = buildRegions(p, fonts);
    const solids = buildSolids(p, regions);
    const total = solids.reduce((s, x) => s + volume(x.mesh), 0);
    const art = regions.filter((r) => r.slot === 2);
    const expected =
      area([plateOutline(p.plate)]) * p.plate.thicknessMm + art.reduce((s, r) => s + area(r.polygons) * r.heightMm!, 0);
    expect(Math.abs(total - expected) / expected).toBeLessThan(0.01);
    const ranges = solids.filter((s) => s.slot === 2).map((s) => zRange(s.mesh)).sort((x, y) => x[1] - y[1]);
    expect(ranges).toEqual([[3, 4], [3, 5.5]]);
  });
  it('mirrors art in flush mode', () => {
    const flush = project('flush', [text({ xMm: 20, text: 'A' })]);
    const relief = project('relief', [text({ xMm: 20, text: 'A' })]);
    const artF = buildSolids(flush, buildRegions(flush, fonts)).find((s) => s.slot === 2)!;
    const artR = buildSolids(relief, buildRegions(relief, fonts)).find((s) => s.slot === 2)!;
    expect(centroidX(artF.mesh)).toBeLessThan(0);
    expect(centroidX(artR.mesh)).toBeGreaterThan(0);
  });
  it('flush art spans z 0 to art depth; relief art sits on top', () => {
    const flush = project('flush', [text({})]);
    const artF = buildSolids(flush, buildRegions(flush, fonts)).find((s) => s.slot === 2)!;
    expect(zRange(artF.mesh)).toEqual([0, 0.6]);
    const relief = project('relief', [text({})]);
    const artR = buildSolids(relief, buildRegions(relief, fonts)).find((s) => s.slot === 2)!;
    expect(zRange(artR.mesh)).toEqual([3, 4]);
  });
  it('keeps the plate body when art covers the whole base', () => {
    const p = project('flush', []);
    const solids = buildSolids(p, [{ slot: 2, polygons: [plateOutline(p.plate)] }]);
    const total = solids.reduce((s, x) => s + volume(x.mesh), 0);
    const expected = area([plateOutline(p.plate)]) * p.plate.thicknessMm;
    expect(Math.abs(total - expected) / expected).toBeLessThan(0.01);
  });
});
