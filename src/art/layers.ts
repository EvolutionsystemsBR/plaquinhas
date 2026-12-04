import type { ImageLayer, Slot } from '../model/types';
import { majorityFilter, quantize, TRANSPARENT } from './quantize';
import { traceLabel } from './trace';

const luminance = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255);
};

/**
 * Imagem RGBA → camadas vetorizadas, uma por cor. Sugestão inicial de slots: sem transparência,
 * a cor mais clara é tratada como fundo ("Ignorar"); as demais vão para os slots 2, 3 e 4.
 */
export function buildImageLayers(rgba: Uint8ClampedArray, w: number, h: number, colorCount: number): ImageLayer[] {
  const { palette, labels } = quantize(rgba, w, h, colorCount);
  const clean = majorityFilter(labels, w, h);
  const hasTransparency = clean.includes(TRANSPARENT);
  let lightest = -1;
  if (!hasTransparency && palette.length > 1) {
    lightest = 0;
    palette.forEach((hex, i) => { if (luminance(hex) > luminance(palette[lightest])) lightest = i; });
  }
  let next = 0;
  return palette
    .map((hex, i) => {
      const slot: Slot | null = i === lightest ? null : ([2, 3, 4] as Slot[])[Math.min(next++, 2)];
      return { hex, slot, polygons: traceLabel(clean, w, h, i) };
    })
    .filter((l) => l.polygons.length);
}
