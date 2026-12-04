import { describe, it, expect } from 'vitest';
import { buildImageLayers } from '../src/art/layers';
import { area } from '../src/geometry/poly';

const img = (w: number, h: number, px: (x: number, y: number) => [number, number, number, number]) => {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.set(px(x, y), (y * w + x) * 4);
  return d;
};

describe('buildImageLayers', () => {
  it('ignores the lightest color when the image has no transparency', () => {
    const rgba = img(20, 20, (x, y) => (x >= 5 && x < 15 && y >= 5 && y < 15 ? [200, 0, 0, 255] : [250, 250, 250, 255]));
    const layers = buildImageLayers(rgba, 20, 20, 4);
    expect(layers).toHaveLength(2);
    const red = layers.find((l) => l.hex === '#C80000')!;
    const white = layers.find((l) => l.hex === '#FAFAFA')!;
    expect(white.slot).toBeNull();
    expect(red.slot).toBe(2);
    expect(area(red.polygons)).toBeCloseTo(100, 6);
  });
  it('keeps every color when the background is transparent', () => {
    const rgba = img(20, 10, (x) => (x < 5 ? [0, 0, 0, 0] : x < 12 ? [255, 255, 255, 255] : [0, 0, 255, 255]));
    const layers = buildImageLayers(rgba, 20, 10, 4);
    expect(layers.map((l) => l.slot)).toEqual([2, 3]);
  });
  it('caps extra colors at slot 4', () => {
    const cols: [number, number, number, number][] = [[255, 0, 0, 255], [0, 255, 0, 255], [0, 0, 255, 255], [255, 255, 0, 255]];
    const rgba = img(40, 10, (x) => (x < 4 ? [0, 0, 0, 0] : cols[Math.floor((x - 4) / 9)]));
    const slots = buildImageLayers(rgba, 40, 10, 4).map((l) => l.slot);
    expect(slots).toHaveLength(4);
    expect(slots.every((s) => s === 2 || s === 3 || s === 4)).toBe(true);
  });
});
