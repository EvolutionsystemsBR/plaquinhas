import type { ColorRegion, GeometryFix, Polygon, Project } from '../model/types';
import { area, difference, intersection, offset, union } from '../geometry/poly';
import { artRegions, limits, type Issue } from './detect';

/** Folga extra das correções, para ficar acima do mínimo com segurança (mm). */
const FIX_MARGIN_MM = 0.02;

const fmt = (n: number) => n.toFixed(2).replace('.', ',');

/** Correção de geometria sugerida para um problema (ainda não aplicada). */
export function proposeFix(issue: Issue, project: Project): GeometryFix | null {
  const { minLineMm, minGapMm } = limits(project.profile.nozzleMm);
  const id = `fix:${issue.id}`;
  if (issue.kind === 'thin' && issue.slot !== null) {
    const grow = Math.max(0, (minLineMm - (issue.widthMm ?? 0)) / 2) + FIX_MARGIN_MM;
    return {
      id, kind: 'add', slot: issue.slot, heightMm: issue.heightMm, polygons: offset(issue.polygons, grow),
      label: `Engrossar o traço do Slot ${issue.slot} para ${fmt(minLineMm)} mm`,
    };
  }
  if (issue.kind === 'island' && issue.slot !== null) {
    return {
      id, kind: 'remove', slot: issue.slot, heightMm: issue.heightMm, polygons: offset(issue.polygons, FIX_MARGIN_MM),
      label: `Remover a ilha do Slot ${issue.slot}`,
    };
  }
  if (issue.kind === 'gap') {
    const grow = Math.max(0, (minGapMm - (issue.widthMm ?? 0)) / 2) + FIX_MARGIN_MM;
    return { id, kind: 'remove', slot: null, polygons: offset(issue.polygons, grow), label: `Alargar o vão para ${fmt(minGapMm)} mm` };
  }
  return null;
}

const isBase = (r: ColorRegion, project: Project) =>
  r.slot === project.plate.baseSlot && (project.plate.mode === 'flush' || (r.heightMm ?? 0) === 0);

/**
 * Aplica as correções em ordem. add: a área passa para o slot alvo e sai das demais.
 * remove: a área sai do alvo (ou de todas as artes) e volta para a base. As regiões seguem ladrilhando o contorno.
 */
export function applyFixes(regions: ColorRegion[], fixes: GeometryFix[], project: Project): ColorRegion[] {
  let out = regions.map((r) => ({ ...r }));
  const relief = project.plate.mode === 'relief';
  const matches = (r: ColorRegion, fix: GeometryFix) => r.slot === fix.slot && (!relief || (r.heightMm ?? 0) === (fix.heightMm ?? 0));
  const baseRegion = () => {
    let b = out.find((r) => isBase(r, project));
    if (!b) {
      b = relief ? { slot: project.plate.baseSlot, polygons: [], heightMm: 0 } : { slot: project.plate.baseSlot, polygons: [] };
      out.push(b);
    }
    return b;
  };

  for (const fix of fixes) {
    const outline = union(out.flatMap((r) => r.polygons));
    const zone = intersection(fix.polygons, outline.length ? outline : fix.polygons);
    if (!zone.length) continue;
    if (fix.kind === 'add' && fix.slot !== null) {
      let target = out.find((r) => matches(r, fix));
      if (!target) {
        target = relief ? { slot: fix.slot, polygons: [], heightMm: fix.heightMm ?? project.plate.reliefHeightMm } : { slot: fix.slot, polygons: [] };
        out.push(target);
      }
      for (const r of out) r.polygons = r === target ? union([...r.polygons, ...zone]) : difference(r.polygons, zone);
    } else {
      const arts = new Set(artRegions(project, out));
      const targets = out.filter((r) => (fix.slot === null ? arts.has(r) : matches(r, fix)) && !isBase(r, project));
      const cut: Polygon[] = [];
      for (const r of targets) {
        cut.push(...intersection(r.polygons, zone));
        r.polygons = difference(r.polygons, zone);
      }
      const base = baseRegion();
      base.polygons = union([...base.polygons, ...cut]);
    }
    out = out.filter((r) => area(r.polygons) > 1e-6);
  }
  return out;
}
