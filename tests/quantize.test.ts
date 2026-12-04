import { describe, it, expect } from 'vitest';
import { quantize, majorityFilter, TRANSPARENT } from '../src/art/quantize';

const image = (w: number, h: number, px: (x: number, y: number) => [number, number, number, number]) => {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.set(px(x, y), (y * w + x) * 4);
  return d;
};

describe('quantize', () => {
  it('finds two flat colors even when asked for four', () => {
    const img = image(10, 10, (x) => (x < 5 ? [255, 0, 0, 255] : [0, 0, 255, 255]));
    const { palette, labels } = quantize(img, 10, 10, 4);
    expect([...palette].sort()).toEqual(['#0000FF', '#FF0000']);
    expect(palette[labels[0]]).toBe('#FF0000');
    expect(palette[labels[9]]).toBe('#0000FF');
  });
  it('marks transparent pixels', () => {
    const img = image(4, 1, (x) => (x < 2 ? [0, 0, 0, 0] : [10, 200, 10, 255]));
    const { palette, labels } = quantize(img, 4, 1, 4);
    expect(labels[0]).toBe(TRANSPARENT);
    expect(palette).toEqual(['#0AC80A']);
  });
  it('groups similar shades', () => {
    const shades: [number, number, number, number][] = [[250, 0, 0, 255], [240, 10, 5, 255], [230, 5, 10, 255], [0, 0, 250, 255]];
    const img = image(4, 10, (x) => shades[x]);
    const { palette, labels } = quantize(img, 4, 10, 2);
    expect(palette).toHaveLength(2);
    expect(labels[0]).toBe(labels[1]);
    expect(labels[1]).toBe(labels[2]);
    expect(labels[3]).not.toBe(labels[0]);
  });
});

describe('majorityFilter', () => {
  it('majority filter removes isolated pixels', () => {
    const w = 5, h = 5;
    const labels = new Uint8Array(w * h).fill(0);
    labels[12] = 1;
    const out = majorityFilter(labels, w, h);
    expect(out[12]).toBe(0);
  });
  it('removes one-pixel-wide fringes between two colors', () => {
    const w = 10, h = 10;
    // Coluna 4 é uma franja de 1 px (rótulo 2) entre as cores 0 e 1.
    const labels = new Uint8Array(w * h).map((_, i) => ((i % w) < 4 ? 0 : (i % w) === 4 ? 2 : 1));
    const out = majorityFilter(labels, w, h);
    expect([...out].filter((l) => l === 2)).toHaveLength(0);
  });
  it('keeps the corners of small squares', () => {
    const w = 8, h = 8;
    const labels = new Uint8Array(w * h).map((_, i) => ((i % w) >= 2 && (i % w) < 5 && Math.floor(i / w) >= 2 && Math.floor(i / w) < 5 ? 1 : 0));
    expect([...majorityFilter(labels, w, h)]).toEqual([...labels]);
  });
  it('keeps solid shapes', () => {
    const w = 6, h = 6;
    const labels = new Uint8Array(w * h).map((_, i) => ((i % w) < 3 ? 0 : 1));
    expect([...majorityFilter(labels, w, h)]).toEqual([...labels]);
  });
});
