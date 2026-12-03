import { describe, it, expect } from 'vitest';
import { traceLabel, imageLayerToMm } from '../src/art/trace';
import { area } from '../src/geometry/poly';
import { bbox } from './helpers';

const grid = (w: number, h: number, f: (x: number, y: number) => number) => {
  const l = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) l[y * w + x] = f(x, y);
  return l;
};

describe('traceLabel', () => {
  it('square block', () => {
    const l = grid(20, 20, (x, y) => (x >= 5 && x < 15 && y >= 5 && y < 15 ? 1 : 0));
    const ps = traceLabel(l, 20, 20, 1);
    expect(ps).toHaveLength(1);
    expect(area(ps)).toBeCloseTo(100, 6);
    expect(ps[0].outer).toHaveLength(4);
  });
  it('donut keeps its hole', () => {
    const l = grid(20, 20, (x, y) => (x >= 2 && x < 18 && y >= 2 && y < 18 && !(x >= 7 && x < 13 && y >= 7 && y < 13) ? 1 : 0));
    const ps = traceLabel(l, 20, 20, 1);
    expect(ps).toHaveLength(1);
    expect(ps[0].holes).toHaveLength(1);
    expect(area(ps)).toBeCloseTo(256 - 36, 6);
  });
  it('two blobs', () => {
    const l = grid(20, 10, (x, y) => ((x < 5 || x >= 15) && y < 5 ? 1 : 0));
    expect(traceLabel(l, 20, 10, 1)).toHaveLength(2);
  });
  it('simplifies staircases of a disc', () => {
    const r = 20;
    const l = grid(50, 50, (x, y) => ((x + 0.5 - 25) ** 2 + (y + 0.5 - 25) ** 2 <= r * r ? 1 : 0));
    const ps = traceLabel(l, 50, 50, 1);
    expect(ps).toHaveLength(1);
    expect(ps[0].outer.length).toBeLessThan(80);
    expect(Math.abs(area(ps) - Math.PI * r * r) / (Math.PI * r * r)).toBeLessThan(0.03);
  });
  it('puts the first row at the top (y up)', () => {
    const l = grid(4, 4, (_x, y) => (y === 0 ? 1 : 0));
    const b = bbox(traceLabel(l, 4, 4, 1));
    expect(b.minY).toBe(3);
    expect(b.maxY).toBe(4);
  });
});

describe('imageLayerToMm', () => {
  it('keeps aspect ratio', () => {
    const l = grid(20, 10, () => 1);
    const ps = imageLayerToMm(traceLabel(l, 20, 10, 1), 20, 10, { widthMm: 40, xMm: 5, yMm: -2 });
    const b = bbox(ps);
    expect(b.maxX - b.minX).toBeCloseTo(40, 6);
    expect(b.maxY - b.minY).toBeCloseTo(20, 6);
    expect((b.minX + b.maxX) / 2).toBeCloseTo(5, 6);
    expect((b.minY + b.maxY) / 2).toBeCloseTo(-2, 6);
  });
});
