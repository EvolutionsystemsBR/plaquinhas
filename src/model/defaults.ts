import type { Nozzle, Project } from './types';

export const A1_PROFILE = { model: 'Bambu Lab A1', bedMm: 256 } as const;

export const LAYER_BY_NOZZLE: Record<Nozzle, number> = { 0.2: 0.1, 0.4: 0.2, 0.6: 0.3, 0.8: 0.4 };

export const DEFAULT_FONT_ID = 'roboto-bold';

export function defaultProject(): Project {
  return {
    version: 1,
    plate: {
      shape: 'rect',
      widthMm: 80,
      heightMm: 30,
      cornerRadiusMm: 3,
      marginMm: 3,
      thicknessMm: 3,
      mode: 'flush',
      artDepthMm: 0.6,
      reliefHeightMm: 1,
      baseSlot: 1,
    },
    elements: [],
    slots: [
      { slot: 1, hex: '#FFFFFF' },
      { slot: 2, hex: '#000000' },
      { slot: 3, hex: '#E53935' },
      { slot: 4, hex: '#1E88E5' },
    ],
    profile: { nozzleMm: 0.4, layerHeightMm: LAYER_BY_NOZZLE[0.4] },
  };
}
