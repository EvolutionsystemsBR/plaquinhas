import { describe, it, expect } from 'vitest';
import { ICONS, iconToPolygons } from '../src/icons';
import { area } from '../src/geometry/poly';
import { bbox } from './helpers';

describe('icons', () => {
  it('ships at least 60 unique icons with pt-BR labels', () => {
    expect(ICONS.length).toBeGreaterThanOrEqual(60);
    expect(new Set(ICONS.map((i) => i.id)).size).toBe(ICONS.length);
    expect(ICONS.find((i) => i.id === 'heart')?.label).toBe('Coração');
  });
  it('scales the largest side to sizeMm and centers it', () => {
    const ps = iconToPolygons('heart', { sizeMm: 20, xMm: 3, yMm: -4 });
    const b = bbox(ps);
    expect(Math.max(b.maxX - b.minX, b.maxY - b.minY)).toBeCloseTo(20, 1);
    expect((b.minX + b.maxX) / 2).toBeCloseTo(3, 1);
    expect((b.minY + b.maxY) / 2).toBeCloseTo(-4, 1);
    expect(area(ps)).toBeGreaterThan(100);
  });
  it('every icon produces geometry', () => {
    for (const i of ICONS) expect(area(iconToPolygons(i.id, { sizeMm: 10, xMm: 0, yMm: 0 })), i.id).toBeGreaterThan(5);
  });
  it('unknown icon gives nothing', () => {
    expect(iconToPolygons('nope', { sizeMm: 10, xMm: 0, yMm: 0 })).toEqual([]);
  });
});
