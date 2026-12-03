import { describe, it, expect } from 'vitest';
import { union, difference, intersection, area, mirrorX } from '../src/geometry/poly';
import { sq, poly, signedArea } from './helpers';

describe('poly', () => {
  it('difference subtracts a hole', () => {
    expect(area(difference([poly(sq(0, 0, 10))], [poly(sq(0, 0, 4))]))).toBeCloseTo(84, 2);
  });
  it('difference produces outer CCW and hole CW', () => {
    const [p] = difference([poly(sq(0, 0, 10))], [poly(sq(0, 0, 4))]);
    expect(signedArea(p.outer)).toBeGreaterThan(0);
    expect(p.holes).toHaveLength(1);
    expect(signedArea(p.holes[0])).toBeLessThan(0);
  });
  it('union of half-overlapping squares', () => {
    expect(area(union([poly(sq(0, 0, 10)), poly(sq(5, 0, 10))]))).toBeCloseTo(150, 2);
  });
  it('intersection', () => {
    expect(area(intersection([poly(sq(0, 0, 10))], [poly(sq(5, 0, 10))]))).toBeCloseTo(50, 2);
  });
  it('mirrorX keeps area and CCW outer', () => {
    const src = difference([poly(sq(3, 0, 10))], [poly(sq(3, 0, 4))]);
    const m = mirrorX(src);
    expect(area(m)).toBeCloseTo(84, 2);
    expect(signedArea(m[0].outer)).toBeGreaterThan(0);
    expect(signedArea(m[0].holes[0])).toBeLessThan(0);
    expect(m[0].outer.every(([x]) => x <= 2.0001)).toBe(true);
  });
});
