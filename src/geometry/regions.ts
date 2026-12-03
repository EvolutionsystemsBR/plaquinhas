import type { Font } from 'opentype.js';
import type { ColorRegion, Polygon, Project, Slot } from '../model/types';
import { elementHeight, plateOutline } from './outline';
import { area, difference, intersection, union } from './poly';
import { textToPolygons } from './text';

/** Área abaixo da qual uma região é tratada como vazia (mm²). */
const EMPTY_AREA_MM2 = 1e-6;

/**
 * Divide a placa em regiões de cor sem sobreposição: o elemento posterior vence,
 * a arte é recortada pelo contorno e o restante vira a base.
 */
export function buildRegions(project: Project, fonts: Map<string, Font>): ColorRegion[] {
  const outline = [plateOutline(project.plate)];
  const relief = project.plate.mode === 'relief';
  // No relevo, cada altura vira uma região própria; no nivelado, tudo fica na mesma profundidade.
  const groups = new Map<string, { slot: Slot; heightMm?: number; polys: Polygon[] }>();
  const add = (slot: Slot, heightMm: number | undefined, ps: Polygon[]) => {
    const key = relief ? `${slot}:${heightMm}` : String(slot);
    const g = groups.get(key) ?? { slot, heightMm: relief ? heightMm : undefined, polys: [] };
    g.polys.push(...ps);
    groups.set(key, g);
  };
  let occupied: Polygon[] = [];

  for (let i = project.elements.length - 1; i >= 0; i--) {
    const el = project.elements[i];
    const font = fonts.get(el.fontId);
    if (!font) continue;
    const polys = intersection(textToPolygons(font, el), outline);
    if (!polys.length) continue;
    add(el.slot, elementHeight(project, el), difference(polys, occupied));
    occupied = union([...occupied, ...polys]);
  }
  add(project.plate.baseSlot, 0, difference(outline, occupied));

  const regions: ColorRegion[] = [];
  const ordered = [...groups.values()].sort((a, b) => a.slot - b.slot || (a.heightMm ?? 0) - (b.heightMm ?? 0));
  for (const g of ordered) {
    const ps = union(g.polys);
    if (area(ps) > EMPTY_AREA_MM2) regions.push(g.heightMm === undefined ? { slot: g.slot, polygons: ps } : { slot: g.slot, polygons: ps, heightMm: g.heightMm });
  }
  return regions;
}
