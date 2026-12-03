import { describe, it, expect } from 'vitest';
import { LAYER_BY_NOZZLE, defaultProject, A1_PROFILE } from '../src/model/defaults';

describe('defaults', () => {
  it('layer by nozzle follows the spec table', () => {
    expect(LAYER_BY_NOZZLE).toEqual({ 0.2: 0.1, 0.4: 0.2, 0.6: 0.3, 0.8: 0.4 });
  });
  it('default project uses spec defaults', () => {
    const p = defaultProject();
    expect(p.plate.thicknessMm).toBe(3);
    expect(p.plate.artDepthMm).toBe(0.6);
    expect(p.plate.reliefHeightMm).toBe(1);
    expect(p.profile.layerHeightMm).toBe(0.2);
    expect(A1_PROFILE).toEqual({ model: 'Bambu Lab A1', bedMm: 256 });
  });
});
