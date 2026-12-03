import { describe, it, expect } from 'vitest';
import { plateOutline, validatePlate, validateProject } from '../src/geometry/outline';
import { area } from '../src/geometry/poly';
import { defaultProject } from '../src/model/defaults';
import type { PlateSpec } from '../src/model/types';

const plate = (o: Partial<PlateSpec>): PlateSpec => ({ ...defaultProject().plate, ...o });

describe('plateOutline', () => {
  it('rect 80x30 sharp', () => {
    expect(area([plateOutline(plate({ cornerRadiusMm: 0 }))])).toBeCloseTo(2400, 2);
  });
  it('rect with radius 3', () => {
    expect(Math.abs(area([plateOutline(plate({ cornerRadiusMm: 3 }))]) - (2400 - (4 - Math.PI) * 9))).toBeLessThan(0.5);
  });
  it('circle d50', () => {
    const a = area([plateOutline(plate({ shape: 'circle', widthMm: 50 }))]);
    expect(Math.abs(a - Math.PI * 625) / (Math.PI * 625)).toBeLessThan(0.01);
  });
});

describe('validatePlate', () => {
  it('too wide', () => {
    expect(validatePlate(plate({ widthMm: 300 })).join(' ')).toContain('256 mm');
  });
  it('flush thickness <= art depth', () => {
    expect(validatePlate(plate({ thicknessMm: 0.5, artDepthMm: 0.6 })).join(' ')).toContain('espessura');
  });
  it('relief plate thickness is independent of element height', () => {
    expect(validatePlate(plate({ mode: 'relief', thicknessMm: 1, reliefHeightMm: 1 }))).toEqual([]);
  });
  it('non-positive sizes', () => {
    expect(validatePlate(plate({ heightMm: 0 })).join(' ')).toContain('maiores que zero');
  });
  it('art depth or relief height must be positive', () => {
    expect(validatePlate(plate({ artDepthMm: 0 })).join(' ')).toContain('maiores que zero');
  });
  it('defaults are valid', () => {
    expect(validatePlate(defaultProject().plate)).toEqual([]);
  });
});

describe('validateProject', () => {
  it('element height must be positive in relief', () => {
    const p = defaultProject();
    p.plate.mode = 'relief';
    p.elements.push({ id: 'a', kind: 'text', text: 'A', fontId: 'roboto-bold', sizeMm: 10, xMm: 0, yMm: 0, slot: 2, heightMm: 0 });
    expect(validateProject(p).join(' ')).toContain('Altura sobre a placa');
    p.plate.mode = 'flush';
    expect(validateProject(p)).toEqual([]);
  });
});
