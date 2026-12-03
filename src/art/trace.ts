import type { Polygon, Ring } from '../model/types';
import { fromRings } from '../geometry/poly';

/** Tolerância da simplificação Douglas–Peucker, em pixels. */
export const SIMPLIFY_TOLERANCE_PX = 0.75;

/**
 * Contorna os pixels com o rótulo dado. As bordas de pixel são orientadas com o interior
 * à esquerda (y para cima), encadeadas em anéis, unidas com nonzero e simplificadas.
 */
export function traceLabel(labels: Uint8Array, w: number, h: number, label: number): Polygon[] {
  const inside = (x: number, row: number) => x >= 0 && row >= 0 && x < w && row < h && labels[row * w + x] === label;
  const W1 = w + 1;
  const id = (x: number, y: number) => y * W1 + x;
  const next = new Map<number, number[]>();
  const addEdge = (x0: number, y0: number, x1: number, y1: number) => {
    const k = id(x0, y0);
    const list = next.get(k);
    if (list) list.push(id(x1, y1));
    else next.set(k, [id(x1, y1)]);
  };
  for (let row = 0; row < h; row++) {
    const yb = h - row - 1;
    const yt = h - row;
    for (let x = 0; x < w; x++) {
      if (!inside(x, row)) continue;
      if (!inside(x, row + 1)) addEdge(x, yb, x + 1, yb);
      if (!inside(x + 1, row)) addEdge(x + 1, yb, x + 1, yt);
      if (!inside(x, row - 1)) addEdge(x + 1, yt, x, yt);
      if (!inside(x - 1, row)) addEdge(x, yt, x, yb);
    }
  }

  const rings: Ring[] = [];
  for (const [start] of next) {
    while (next.get(start)?.length) {
      const ring: number[] = [];
      let cur = start;
      do {
        ring.push(cur);
        const outs = next.get(cur)!;
        const nxt = outs.pop()!;
        if (!outs.length) next.delete(cur);
        cur = nxt;
      } while (cur !== start);
      const pts: Ring = ring.map((k) => [k % W1, Math.floor(k / W1)]);
      rings.push(simplifyRing(dropCollinear(pts), SIMPLIFY_TOLERANCE_PX));
    }
  }
  return fromRings(rings.filter((r) => r.length >= 3), 'nonzero');
}

function dropCollinear(r: Ring): Ring {
  const out: Ring = [];
  const n = r.length;
  for (let i = 0; i < n; i++) {
    const [ax, ay] = r[(i - 1 + n) % n];
    const [bx, by] = r[i];
    const [cx, cy] = r[(i + 1) % n];
    if ((bx - ax) * (cy - by) - (by - ay) * (cx - bx) !== 0) out.push(r[i]);
  }
  return out;
}

function segDist(p: [number, number], a: [number, number], b: [number, number]): number {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  if (!len2) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

function dp(pts: Ring, tol: number): Ring {
  if (pts.length < 3) return pts;
  let idx = 0, max = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = segDist(pts[i], pts[0], pts[pts.length - 1]);
    if (d > max) { max = d; idx = i; }
  }
  if (max <= tol) return [pts[0], pts[pts.length - 1]];
  const left = dp(pts.slice(0, idx + 1), tol);
  return [...left.slice(0, -1), ...dp(pts.slice(idx), tol)];
}

/** Douglas–Peucker em anel fechado: divide no ponto mais distante do primeiro. */
function simplifyRing(r: Ring, tol: number): Ring {
  if (r.length <= 4) return r;
  let far = 0, max = -1;
  r.forEach((p, i) => { const d = Math.hypot(p[0] - r[0][0], p[1] - r[0][1]); if (d > max) { max = d; far = i; } });
  const a = dp(r.slice(0, far + 1), tol);
  const b = dp([...r.slice(far), r[0]], tol);
  const out = [...a.slice(0, -1), ...b.slice(0, -1)];
  return out.length >= 3 ? out : r;
}

/** Polígonos em pixels (y para cima) → mm, com largura widthMm e centro da imagem em (xMm, yMm). */
export function imageLayerToMm(
  polys: Polygon[],
  pxW: number,
  pxH: number,
  el: { widthMm: number; xMm: number; yMm: number },
): Polygon[] {
  const s = el.widthMm / pxW;
  const m = (r: Ring): Ring => r.map(([x, y]) => [(x - pxW / 2) * s + el.xMm, (y - pxH / 2) * s + el.yMm]);
  return polys.map((p) => ({ outer: m(p.outer), holes: p.holes.map(m) }));
}
