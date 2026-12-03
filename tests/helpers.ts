import type { Polygon, Ring } from '../src/model/types';
export const sq = (cx: number, cy: number, s: number): Ring => [
  [cx - s / 2, cy - s / 2], [cx + s / 2, cy - s / 2], [cx + s / 2, cy + s / 2], [cx - s / 2, cy + s / 2],
];
export const poly = (outer: Ring, holes: Ring[] = []): Polygon => ({ outer, holes });
export const signedArea = (r: Ring) => {
  let a = 0;
  for (let i = 0; i < r.length; i++) { const [x1, y1] = r[i]; const [x2, y2] = r[(i + 1) % r.length]; a += x1 * y2 - x2 * y1; }
  return a / 2;
};
export const bbox = (ps: Polygon[]) => {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of ps) for (const [x, y] of p.outer) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  return { minX, minY, maxX, maxY };
};
