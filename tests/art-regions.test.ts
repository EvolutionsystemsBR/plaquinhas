import { describe, it, expect } from 'vitest';
import { buildRegions, elementShapes } from '../src/geometry/regions';
import { buildSolids } from '../src/geometry/solids';
import { contourPieces, validateLayout, validatePlate } from '../src/geometry/outline';
import { area, union } from '../src/geometry/poly';
import { defaultProject } from '../src/model/defaults';
import type { IconElement, ImageElement, PlateElement, Polygon, Project, Slot, TextElement } from '../src/model/types';
import { loadTestFont } from './fontFixture';
import { bbox, poly } from './helpers';

const fonts = new Map([['roboto-bold', loadTestFont()]]);
// Imagem 20×10 px: metade esquerda cor A, metade direita cor B (coordenadas em px, y para cima).
const pxSquare = (x0: number, x1: number): Polygon => poly([[x0, 0], [x1, 0], [x1, 10], [x0, 10]]);
const image = (slots: (Slot | null)[], o: Partial<ImageElement> = {}): ImageElement => ({
  id: 'img', kind: 'image', name: 'logo.png', pxWidth: 20, pxHeight: 10, colorCount: 2, sourceDataUrl: '',
  layers: [
    { hex: '#FF0000', slot: slots[0], polygons: [pxSquare(0, 10)] },
    { hex: '#0000FF', slot: slots[1], polygons: [pxSquare(10, 20)] },
  ],
  widthMm: 40, xMm: 0, yMm: 0, ...o,
});
const icon = (o: Partial<IconElement> = {}): IconElement => ({ id: 'i', kind: 'icon', iconId: 'heart', sizeMm: 15, xMm: 0, yMm: 0, slot: 4, ...o });
const text = (o: Partial<TextElement> = {}): TextElement => ({
  id: 't', kind: 'text', text: 'O', fontId: 'roboto-bold', sizeMm: 10, xMm: 0, yMm: 0, slot: 2, ...o,
});
const project = (elements: PlateElement[], plate: Partial<Project['plate']> = {}): Project => {
  const p = defaultProject();
  return { ...p, plate: { ...p.plate, ...plate }, elements };
};
const regionArea = (regions: ReturnType<typeof buildRegions>, slot: Slot) =>
  area(regions.filter((r) => r.slot === slot).flatMap((r) => r.polygons));

describe('image and icon elements', () => {
  it('maps image layers to their slots', () => {
    const regions = buildRegions(project([image([2, 3])]), fonts);
    expect(regionArea(regions, 2)).toBeCloseTo(400, 3);
    expect(regionArea(regions, 3)).toBeCloseTo(400, 3);
  });
  it('ignored layer is not printed', () => {
    const regions = buildRegions(project([image([null, 3])]), fonts);
    expect(regions.map((r) => r.slot).sort()).toEqual([1, 3]);
    expect(regionArea(regions, 3)).toBeCloseTo(400, 3);
  });
  it('two layers on the same slot merge', () => {
    const shapes = elementShapes(image([2, 2]), fonts);
    expect(area(union(shapes.flatMap((s) => s.polygons)))).toBeCloseTo(800, 3);
  });
  it('icon becomes a region on its slot', () => {
    const regions = buildRegions(project([icon()]), fonts);
    expect(regionArea(regions, 4)).toBeGreaterThan(50);
  });
});

describe('contour shape', () => {
  it('contour wraps art with margin and no holes', () => {
    const p = project([text({ text: 'O', sizeMm: 20 })], { shape: 'contour', marginMm: 3 });
    const regions = buildRegions(p, fonts);
    const outline = union(regions.flatMap((r) => r.polygons));
    expect(outline).toHaveLength(1);
    expect(outline[0].holes).toHaveLength(0);
    const art = bbox(regions.filter((r) => r.slot === 2).flatMap((r) => r.polygons));
    const o = bbox(outline);
    expect(o.minX).toBeCloseTo(art.minX - 3, 1);
    expect(o.maxX).toBeCloseTo(art.maxX + 3, 1);
    expect(o.maxY).toBeCloseTo(art.maxY + 3, 1);
  });
  it('flush contour solids have area x thickness volume', () => {
    const p = project([image([2, 3]), icon({ xMm: 30 })], { shape: 'contour', marginMm: 3 });
    const regions = buildRegions(p, fonts);
    const solids = buildSolids(p, regions);
    let vol = 0;
    for (const s of solids) {
      const v = s.mesh.vertices, t = s.mesh.triangles;
      for (let i = 0; i < t.length; i += 3) {
        const [a, b, c] = [t[i] * 3, t[i + 1] * 3, t[i + 2] * 3];
        vol += (v[a] * (v[b + 1] * v[c + 2] - v[b + 2] * v[c + 1]) - v[a + 1] * (v[b] * v[c + 2] - v[b + 2] * v[c]) + v[a + 2] * (v[b] * v[c + 1] - v[b + 1] * v[c])) / 6;
      }
    }
    const expected = area(union(regions.flatMap((r) => r.polygons))) * p.plate.thicknessMm;
    expect(Math.abs(vol - expected) / expected).toBeLessThan(0.01);
  });
});

describe('validation', () => {
  it('contour needs a positive margin', () => {
    expect(validatePlate({ ...defaultProject().plate, shape: 'contour', marginMm: 0 }).join(' ')).toContain('maiores que zero');
  });
  it('validateLayout: empty contour', () => {
    expect(validateLayout(buildRegions(project([], { shape: 'contour' }), fonts)).join(' ')).toContain('pelo menos um elemento');
  });
  it('validateLayout: contour larger than the bed', () => {
    const big = project([image([2, 3], { widthMm: 300 })], { shape: 'contour' });
    expect(validateLayout(buildRegions(big, fonts)).join(' ')).toContain('256 mm');
  });
  it('validateLayout: normal plate is fine', () => {
    expect(validateLayout(buildRegions(project([text()]), fonts))).toEqual([]);
  });
});

describe('contourPieces', () => {
  it('counts separate pieces of the contour', () => {
    const far = project([icon({ xMm: -40 }), icon({ xMm: 40 })], { shape: 'contour', marginMm: 3 });
    expect(contourPieces(buildRegions(far, fonts))).toBe(2);
    const near = project([icon({ xMm: -5 }), icon({ xMm: 5 })], { shape: 'contour', marginMm: 3 });
    expect(contourPieces(buildRegions(near, fonts))).toBe(1);
  });
});
