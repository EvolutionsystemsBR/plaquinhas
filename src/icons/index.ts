import data from './icons.json';
import type { Polygon, Ring } from '../model/types';
import { fromRings } from '../geometry/poly';
import { pathToRings } from '../geometry/text';

/** Unidades da fonte de ícones (1024 por em): 0,5 ≈ 0,05 mm num ícone de 100 mm. */
const ICON_FLATTEN_TOLERANCE = 0.5;

type Cmd = [string, ...number[]];
interface IconData { id: string; label: string; commands: Cmd[] }

const icons = data as unknown as IconData[];

/** Ícones embutidos (Phosphor Icons, peso fill, MIT — licença em src/icons/licenses). */
export const ICONS: { id: string; label: string }[] = icons.map(({ id, label }) => ({ id, label }));

const byId = new Map(icons.map((i) => [i.id, i]));
const cache = new Map<string, Polygon[]>();

function toCommands(cmds: Cmd[]) {
  return cmds.map(([type, ...v]) => {
    if (type === 'Q') return { type, x1: v[0], y1: v[1], x: v[2], y: v[3] };
    if (type === 'C') return { type, x1: v[0], y1: v[1], x2: v[2], y2: v[3], x: v[4], y: v[5] };
    if (type === 'Z') return { type };
    return { type, x: v[0], y: v[1] };
  });
}

/** Polígonos do ícone em unidades da fonte, calculados uma vez. */
function unitPolygons(id: string): Polygon[] {
  const hit = cache.get(id);
  if (hit) return hit;
  const icon = byId.get(id);
  const polys = icon ? fromRings(pathToRings(toCommands(icon.commands), ICON_FLATTEN_TOLERANCE), 'nonzero') : [];
  cache.set(id, polys);
  return polys;
}

/** Ícone → polígonos em mm, com o maior lado = sizeMm e centro em (xMm, yMm). */
export function iconToPolygons(iconId: string, el: { sizeMm: number; xMm: number; yMm: number }): Polygon[] {
  const polys = unitPolygons(iconId);
  if (!polys.length || !(el.sizeMm > 0)) return [];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of polys) for (const [x, y] of p.outer) {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  const s = el.sizeMm / Math.max(maxX - minX, maxY - minY);
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const m = (r: Ring): Ring => r.map(([x, y]) => [(x - cx) * s + el.xMm, (y - cy) * s + el.yMm]);
  return polys.map((p) => ({ outer: m(p.outer), holes: p.holes.map(m) }));
}
