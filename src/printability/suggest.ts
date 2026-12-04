import type { ColorRegion, Nozzle, Project } from '../model/types';
import { LAYER_BY_NOZZLE } from '../model/defaults';
import { validateLayout, validatePlate } from '../geometry/outline';
import { detectIssues } from './detect';

export interface Suggestion {
  id: 'nozzle' | 'scale';
  label: string;
  /** Problemas que sobram depois de aplicar. */
  remaining: number;
  apply: (p: Project) => void;
}

const NOZZLES: Nozzle[] = [0.2, 0.4, 0.6, 0.8];
const MAX_SCALE = 3;
const SCALE_STEP = 0.1;
const fmt = (n: number, d: number) => n.toFixed(d);

/** Escala a plaquinha inteira (medidas da placa e elementos); correções salvas deixam de valer. */
export function scaleProject(project: Project, factor: number): void {
  const p = project.plate;
  p.widthMm *= factor;
  p.heightMm *= factor;
  p.cornerRadiusMm *= factor;
  p.marginMm *= factor;
  for (const el of project.elements) {
    el.xMm *= factor;
    el.yMm *= factor;
    if (el.kind === 'image') el.widthMm *= factor;
    else el.sizeMm *= factor;
  }
  project.fixes = [];
}

const withNozzle = (project: Project, n: Nozzle): Project => ({ ...project, profile: { nozzleMm: n, layerHeightMm: LAYER_BY_NOZZLE[n] } });

/** Sugestões de 1 clique: bico menor e/ou plaquinha maior, só as que reduzem os problemas. */
export function suggestParameters(project: Project, build: (p: Project) => ColorRegion[]): Suggestion[] {
  const regions = build(project);
  const current = detectIssues(project, regions).length;
  if (!current) return [];
  const out: Suggestion[] = [];

  // Bico: as regiões não dependem do bico, só a detecção.
  let best: { n: Nozzle; remaining: number } | null = null;
  for (const n of NOZZLES.filter((x) => x < project.profile.nozzleMm).reverse()) {
    const remaining = detectIssues(withNozzle(project, n), regions).length;
    if (!best || remaining < best.remaining) best = { n, remaining };
    if (remaining === 0) break;
  }
  if (best && best.remaining < current) {
    const { n, remaining } = best;
    out.push({
      id: 'nozzle', remaining,
      label: `Trocar para bico ${n} mm (camada ${fmt(LAYER_BY_NOZZLE[n], 2)} mm)`,
      apply: (p) => { p.profile = { nozzleMm: n, layerHeightMm: LAYER_BY_NOZZLE[n] }; },
    });
  }

  // Tamanho: busca binária do menor fator (passo 0,1) que zera os problemas e cabe na mesa.
  const trial = (f: number) => {
    const p = structuredClone(project);
    scaleProject(p, f);
    if (validatePlate(p.plate).length) return { fits: false, remaining: Infinity };
    const r = build(p);
    if (validateLayout(r).length) return { fits: false, remaining: Infinity };
    return { fits: true, remaining: detectIssues(p, r).length };
  };
  let low = Math.round(1 / SCALE_STEP) + 1;
  let high = Math.round(MAX_SCALE / SCALE_STEP);
  let found: number | null = null;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const t = trial(mid * SCALE_STEP);
    if (t.fits && t.remaining === 0) { found = mid; high = mid - 1; } else low = mid + 1;
  }
  if (found !== null) {
    const f = found * SCALE_STEP;
    out.push({
      id: 'scale', remaining: 0,
      label: `Aumentar a plaquinha em ${Math.round((f - 1) * 100)}%`,
      apply: (p) => scaleProject(p, f),
    });
  }
  return out;
}
