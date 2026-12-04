import type { ColorRegion, Polygon, Project, Slot } from '../model/types';
import { area, difference, offset, union } from '../geometry/poly';

export type IssueKind = 'thin' | 'island' | 'gap';

export interface Issue {
  id: string;
  kind: IssueKind;
  /** Slot da arte com problema; null para vão (espaço entre artes). */
  slot: Slot | null;
  /** Relevo: altura da região com o problema. */
  heightMm?: number;
  center: [number, number];
  widthMm?: number;
  areaMm2: number;
  polygons: Polygon[];
}

/** Limites da spec: traço ≥ 1,5 × bico, vão ≥ 1 × bico, ilha ≥ (2 × bico)². */
export const limits = (nozzle: number) => ({ minLineMm: 1.5 * nozzle, minGapMm: nozzle, minIslandMm2: (2 * nozzle) ** 2 });

/**
 * Sobras da abertura menores que isto (× largura mínima²) não contam: cantos arredondados (≈ 0,054 × mín²)
 * e afinamentos onde um traço encontra outro. Na prática, um traço fino só conta se for mais comprido
 * que cerca de uma largura mínima.
 */
const SLIVER_FACTOR = 0.5;
const SPLIT_EPS_MM = 0.005;

function perimeter(p: Polygon): number {
  let s = 0;
  for (const r of [p.outer, ...p.holes]) for (let i = 0; i < r.length; i++) {
    const [a, b] = [r[i], r[(i + 1) % r.length]];
    s += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return s;
}

function center(p: Polygon): [number, number] {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of p.outer) {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  return [(minX + maxX) / 2, (minY + maxY) / 2];
}

/** Partes mais estreitas que minWidth: o que a abertura (encolher e engordar r = minWidth/2) remove. */
function narrowParts(polys: Polygon[], minWidth: number): { polygon: Polygon; area: number; width: number }[] {
  if (!polys.length) return [];
  const r = minWidth / 2;
  const opened = offset(offset(polys, -r), r);
  // Encolher e engordar 5 µm separa sobras que o Clipper deixa ligadas por arestas de largura zero.
  return offset(offset(difference(polys, opened), -SPLIT_EPS_MM), SPLIT_EPS_MM)
    .map((polygon) => {
      const a = area([polygon]);
      return { polygon, area: a, width: (2 * a) / perimeter(polygon) };
    })
    .filter((part) => part.area > SLIVER_FACTOR * minWidth * minWidth);
}

const issueId = (kind: IssueKind, slot: Slot | null, c: [number, number]) => `${kind}:${slot ?? '-'}:${c[0].toFixed(1)},${c[1].toFixed(1)}`;

/** Regiões que viram traço impresso: no nivelado, as que não são base; no relevo, as que sobem. */
export function artRegions(project: Project, regions: ColorRegion[]): ColorRegion[] {
  return project.plate.mode === 'relief'
    ? regions.filter((r) => (r.heightMm ?? 0) > 0)
    : regions.filter((r) => r.slot !== project.plate.baseSlot);
}

export function detectIssues(project: Project, regions: ColorRegion[]): Issue[] {
  const { minLineMm, minGapMm, minIslandMm2 } = limits(project.profile.nozzleMm);
  const issues: Issue[] = [];
  const art = artRegions(project, regions);

  for (const region of art) {
    const islands = region.polygons.filter((p) => area([p]) < minIslandMm2);
    for (const p of islands) {
      const c = center(p);
      issues.push({ id: issueId('island', region.slot, c), kind: 'island', slot: region.slot, heightMm: region.heightMm, center: c, areaMm2: area([p]), polygons: [p] });
    }
    const rest = region.polygons.filter((p) => !islands.includes(p));
    for (const part of narrowParts(rest, minLineMm)) {
      const c = center(part.polygon);
      issues.push({
        id: issueId('thin', region.slot, c), kind: 'thin', slot: region.slot, heightMm: region.heightMm, center: c,
        widthMm: part.width, areaMm2: part.area, polygons: [part.polygon],
      });
    }
  }

  const outline = union(regions.flatMap((r) => r.polygons));
  const gapSpace = difference(outline, union(art.flatMap((r) => r.polygons)));
  for (const part of narrowParts(gapSpace, minGapMm)) {
    const c = center(part.polygon);
    issues.push({ id: issueId('gap', null, c), kind: 'gap', slot: null, center: c, widthMm: part.width, areaMm2: part.area, polygons: [part.polygon] });
  }
  return issues;
}
